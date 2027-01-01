import {
  Asset,
  Contract,
  Horizon,
  Keypair,
  Networks,
  Operation,
  rpc,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import {
  BASE_DOMAIN,
  CCTP_FORWARDER,
  HORIZON_URL,
  IRIS_URL,
  SOROBAN_RPC_URL,
  USDC_CODE,
  USDC_ISSUER,
} from "./constants";
import { decodeCctpMessage, forwarderBytes32Hex, type DecodedBurn } from "./cctp";
import { checkReadiness } from "./readiness";
import { completedPayments, mintReceipt, type CompletedPayment } from "./proofs";
import {
  DEPOSIT_FOR_BURN_TOPIC,
  matchBurnLog,
  requestIssuedAtMs,
  scanChunks,
  scanRange,
  validRequestId,
  type BaseLog,
} from "./onetime";
import { parseAmountUsdc } from "./payment";
import { BASE_TOKEN_MESSENGER_V2, BASE_USDC } from "./constants";
import {
  findLandedMint,
  findSponsoredActivation,
  type HorizonOperation,
  type LandedMint,
  type SponsoredActivation,
} from "./landed";

// Sponsor/relayer key lives ONLY in the SPONSOR_SECRET_KEY env var (Vercel
// project settings). It is never in the repo, never sent to the browser.
// Use a dedicated low-balance account: its float is the hard loss ceiling.
export function sponsorKeypair(): Keypair {
  const secret = process.env.SPONSOR_SECRET_KEY;
  if (!secret) throw new Error("SPONSOR_SECRET_KEY is not set on the server. Sponsorship and mint relay are disabled until the operator sets it in the deployment environment.");
  return Keypair.fromSecret(secret.trim());
}
export function sponsorConfigured(): boolean {
  return Boolean(process.env.SPONSOR_SECRET_KEY);
}
// Simulation submits nothing and needs no signature — only an existing
// account to build against. SPONSOR_PUBLIC_KEY lets a read-only deployment
// (no secret) still simulate honestly.
export function simulationSource(): string | null {
  if (process.env.SPONSOR_SECRET_KEY) return sponsorKeypair().publicKey();
  return process.env.SPONSOR_PUBLIC_KEY?.trim() || null;
}

const horizon = () => new Horizon.Server(HORIZON_URL);
const soroban = () => new rpc.Server(SOROBAN_RPC_URL);
const usdcAsset = () => new Asset(USDC_CODE, USDC_ISSUER);

// ---- Anti-drain caps ----
// In-memory, per server instance. On serverless this resets on cold start, so
// it is a speed bump, not the vault door. The real controls, in order:
// 1) isolated sponsor float (fund only what you can afford locked),
// 2) sponsorship bound to a verified pending burn where the flow has one,
// 3) once per address + daily cap below, 4) minimum arrival size.
// Documented honestly in README; persistent store is roadmap.
const sponsoredAddresses = new Set<string>();
const sponsoredNonces = new Set<string>();
let dayKey = "";
let dayCount = 0;
export function dailyCap(): number {
  return parseInt(process.env.SPONSOR_DAILY_CAP || "20", 10);
}
export function minArrivalUsdc(): number {
  return parseFloat(process.env.SPONSOR_MIN_ARRIVAL_USDC || "1");
}
export function checkCaps(address: string, nonce?: string): string | null {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dayKey) { dayKey = today; dayCount = 0; }
  if (sponsoredAddresses.has(address)) return "This address has already been sponsored once. ArriveSafe sponsors each address a single time.";
  if (nonce && sponsoredNonces.has(nonce)) return "This burn has already been used to claim sponsorship once.";
  if (dayCount >= dailyCap()) return `Daily sponsorship cap (${dailyCap()}) reached. Try again tomorrow.`;
  return null;
}
export function recordSponsorship(address: string, nonce?: string) {
  sponsoredAddresses.add(address);
  if (nonce) sponsoredNonces.add(nonce);
  dayCount += 1;
}

// ---- Iris attestation ----
export interface Arrival {
  status: string;
  message: string | null;
  attestation: string | null;
  decoded: DecodedBurn | null;
  sourceTxHash: string;
}
export async function fetchArrival(burnTxHash: string): Promise<Arrival> {
  const hash = burnTxHash.trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) throw new Error("Paste the full Base burn transaction hash (0x + 64 hex characters).");
  const url = `${IRIS_URL}/v2/messages/${BASE_DOMAIN}?transactionHash=${hash}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) }).catch(() => {
    throw new Error("Circle's Iris API did not answer in time. Nothing moved — try again in a moment.");
  });
  if (res.status === 404)
    throw new Error("Circle's Iris API has no CCTP message for that hash on Base. Either the burn is not a CCTP burn, or it has not been seen yet. A MetaMask in-app swap may route through a solver instead of CCTP — then there is no attestation to complete.");
  if (!res.ok) throw new Error(`Iris API returned ${res.status}. Try again in a moment.`);
  const data = await res.json();
  const msg = data?.messages?.[0];
  if (!msg) throw new Error("Iris returned no message for that hash yet. Standard attestations from Base take roughly 15–19 minutes.");
  const decoded = msg.message ? decodeCctpMessage(msg.message) : null;
  return {
    status: msg.status || "unknown",
    message: msg.message || null,
    attestation: msg.attestation && msg.attestation !== "PENDING" ? msg.attestation : null,
    decoded,
    sourceTxHash: hash,
  };
}

// ---- Already-landed detection ----
// Search the recipient's recent Horizon operations for the mint_and_forward
// call carrying this burn's exact message bytes. Bounded search (4 pages x
// 50 operations, newest first): if the mint is older than that window we say
// "not found in recent history", never "not landed" as a certainty and never
// a fabricated hash. Simulation failure alone is NEVER treated as landed.
export interface ArrivalProofs {
  landed: LandedMint | null;
  activation: SponsoredActivation | null;
  searchedOperations: number;
}
export async function findArrivalProofs(arrival: Arrival): Promise<ArrivalProofs> {
  const d = arrival.decoded;
  const empty: ArrivalProofs = { landed: null, activation: null, searchedOperations: 0 };
  if (!d?.forwardRecipient?.startsWith("G") || !arrival.message) return empty;
  const ops: HorizonOperation[] = [];
  let url: string | null =
    `${HORIZON_URL}/accounts/${d.forwardRecipient}/operations?order=desc&limit=50`;
  for (let page = 0; page < 10 && url; page++) {
    const res: Response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (res.status === 404) return empty; // account not activated: nothing landed
    if (!res.ok) throw new Error(`Horizon returned ${res.status} searching for the mint.`);
    const data = await res.json();
    ops.push(...((data?._embedded?.records || []) as HorizonOperation[]));
    url = data?._links?.next?.href || null;
    // Stop early once the mint is in hand; activation sits before it in time
    // but after it in newest-first order, so keep paging only if missing.
    const landed = findLandedMint(ops, {
      messageHex: arrival.message,
      recipient: d.forwardRecipient,
      amountUsdc: d.amountUsdc,
      forwarderRawHex: forwarderBytes32Hex(),
      usdcIssuer: USDC_ISSUER,
    });
    const activation = findSponsoredActivation(ops, d.forwardRecipient, USDC_ISSUER);
    if (landed && activation)
      return { landed, activation, searchedOperations: ops.length };
    if (page === 3 || !url)
      return { landed, activation, searchedOperations: ops.length };
  }
  return { ...empty, searchedOperations: ops.length };
}

// ---- Sponsored readiness transaction (CAP-33 sandwich) ----
export async function buildSponsoredReadiness(recipient: string): Promise<{ xdr: string; mode: string }> {
  const sponsor = sponsorKeypair();
  const readiness = await checkReadiness(recipient);
  if (readiness.ready) throw new Error("This address is already ready — no sponsorship needed.");
  if (readiness.state === "unauthorized" || readiness.state === "limit_too_low")
    throw new Error(readiness.detail);
  const sponsorAccount = await horizon().loadAccount(sponsor.publicKey());
  const builder = new TransactionBuilder(sponsorAccount, {
    fee: "1000",
    networkPassphrase: Networks.PUBLIC,
  }).addOperation(Operation.beginSponsoringFutureReserves({ sponsoredId: recipient }));
  let mode = "trustline-only";
  if (readiness.state === "not_activated") {
    builder.addOperation(Operation.createAccount({ destination: recipient, startingBalance: "0" }));
    mode = "activate+trustline";
  }
  builder
    .addOperation(Operation.changeTrust({ asset: usdcAsset(), source: recipient }))
    .addOperation(Operation.endSponsoringFutureReserves({ source: recipient }))
    .setTimeout(300);
  const tx = builder.build();
  tx.sign(sponsor);
  return { xdr: tx.toXDR(), mode };
}

// Fallback if MetaMask balks at the sandwich: sponsor creates/funds the
// account with 1.6 XLM (no recipient signature), then the recipient signs a
// plain changeTrust on an existing account. XLM here is given, not locked.
export async function buildFallbackCreate(recipient: string): Promise<{ hash: string }> {
  const sponsor = sponsorKeypair();
  const readiness = await checkReadiness(recipient);
  if (readiness.state !== "not_activated")
    throw new Error("Fallback create only applies to an address that is not activated yet.");
  const sponsorAccount = await horizon().loadAccount(sponsor.publicKey());
  const tx = new TransactionBuilder(sponsorAccount, { fee: "1000", networkPassphrase: Networks.PUBLIC })
    .addOperation(Operation.createAccount({ destination: recipient, startingBalance: "1.6" }))
    .setTimeout(300)
    .build();
  tx.sign(sponsor);
  const result = await horizon().submitTransaction(tx);
  return { hash: result.hash };
}
export async function buildRecipientChangeTrust(recipient: string): Promise<{ xdr: string }> {
  const account = await horizon().loadAccount(recipient);
  const tx = new TransactionBuilder(account, { fee: "1000", networkPassphrase: Networks.PUBLIC })
    .addOperation(Operation.changeTrust({ asset: usdcAsset() }))
    .setTimeout(300)
    .build();
  return { xdr: tx.toXDR() };
}

// Verify a recipient-signed envelope contains ONLY the operations we expect,
// so a tampered envelope cannot spend sponsor funds on anything else.
export function verifySponsoredEnvelope(signedXdr: string, recipient: string): void {
  const sponsor = sponsorKeypair();
  const tx = new Transaction(signedXdr, Networks.PUBLIC);
  if (tx.source !== sponsor.publicKey()) throw new Error("Envelope source is not the sponsor account. Refusing to submit.");
  const types = tx.operations.map((o) => o.type);
  const allowed = [
    ["beginSponsoringFutureReserves", "createAccount", "changeTrust", "endSponsoringFutureReserves"],
    ["beginSponsoringFutureReserves", "changeTrust", "endSponsoringFutureReserves"],
  ];
  if (!allowed.some((a) => a.length === types.length && a.every((t, i) => t === types[i])))
    throw new Error(`Unexpected operations (${types.join(", ")}). Refusing to submit.`);
  for (const op of tx.operations as unknown as Record<string, unknown>[]) {
    if (op.type === "beginSponsoringFutureReserves" && op.sponsoredId !== recipient)
      throw new Error("Sponsored account in envelope does not match the requested recipient.");
    if (op.type === "createAccount") {
      if (op.destination !== recipient) throw new Error("createAccount destination mismatch.");
      if (parseFloat(String(op.startingBalance)) !== 0) throw new Error("Sandwich createAccount must start at 0 XLM (reserve is sponsored).");
    }
    if (op.type === "changeTrust") {
      const line = op.line as { code?: string; issuer?: string } | undefined;
      if (line?.code !== USDC_CODE || line?.issuer !== USDC_ISSUER)
        throw new Error("changeTrust is not for Circle USDC. Refusing to submit.");
      if (op.source !== recipient) throw new Error("changeTrust must be sourced by the recipient.");
    }
    if (op.type === "endSponsoringFutureReserves" && op.source !== recipient)
      throw new Error("endSponsoringFutureReserves must be sourced by the recipient.");
  }
  if (tx.signatures.length < 2) throw new Error("Envelope needs both sponsor and recipient signatures.");
}

export async function submitEnvelope(signedXdr: string): Promise<{ hash: string }> {
  const tx = new Transaction(signedXdr, Networks.PUBLIC);
  const result = await horizon().submitTransaction(tx);
  return { hash: result.hash };
}

// ---- mint_and_forward: simulate, then relay ----
async function buildMintTx(messageHex: string, attestationHex: string, source?: string) {
  const account = await soroban().getAccount(source || sponsorKeypair().publicKey());
  const contract = new Contract(CCTP_FORWARDER);
  const clean = (h: string) => Buffer.from(h.startsWith("0x") ? h.slice(2) : h, "hex");
  return new TransactionBuilder(account, { fee: "100000", networkPassphrase: Networks.PUBLIC })
    .addOperation(
      contract.call(
        "mint_and_forward",
        nativeToScVal(clean(messageHex), { type: "bytes" }),
        nativeToScVal(clean(attestationHex), { type: "bytes" })
      )
    )
    .setTimeout(300)
    .build();
}

export async function simulateMint(messageHex: string, attestationHex: string) {
  const source = simulationSource();
  if (!source) throw new Error("Simulation unavailable: no sponsor account configured on the server.");
  const tx = await buildMintTx(messageHex, attestationHex, source);
  const sim = await soroban().simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim))
    return { ok: false as const, error: sim.error, latestLedger: sim.latestLedger };
  return { ok: true as const, latestLedger: sim.latestLedger };
}

// Concurrent triggers for the same burn (payer's Pay page + receiver's
// receipt, or two receipt viewers) share one in-flight relay per server
// instance instead of racing two submissions. Cross-instance races are
// still safe: the attestation nonce is consumed once on-chain, and the
// loser re-checks and returns the landed mint instead of an error.
const mintInFlight = new Map<string, Promise<{ hash: string; decoded: DecodedBurn; alreadyLanded?: boolean }>>();

export function relayMint(
  burnTxHash: string
): Promise<{ hash: string; decoded: DecodedBurn; alreadyLanded?: boolean }> {
  const key = burnTxHash.trim().toLowerCase();
  const existing = mintInFlight.get(key);
  if (existing) return existing;
  const run = relayMintOnce(burnTxHash).finally(() => mintInFlight.delete(key));
  mintInFlight.set(key, run);
  return run;
}

async function relayMintOnce(
  burnTxHash: string
): Promise<{ hash: string; decoded: DecodedBurn; alreadyLanded?: boolean }> {
  // Re-fetch and re-verify server-side; never trust client-supplied bytes.
  const arrival = await fetchArrival(burnTxHash);
  if (!arrival.decoded || !arrival.message || !arrival.attestation)
    throw new Error(`Attestation is not complete yet (status: ${arrival.status}). Standard from Base takes roughly 15–19 minutes.`);
  const d = arrival.decoded;
  if (!d.paramsOk) throw new Error("This burn cannot be completed: " + d.paramProblems.join(" "));
  // Already landed? Say so warmly with the real mint hash instead of letting
  // simulation fail with a raw contract error. Minting is idempotent, so
  // this is a success state, not an error.
  const proofs = await findArrivalProofs(arrival).catch(() => null);
  if (proofs?.landed) return { hash: proofs.landed.hash, decoded: d, alreadyLanded: true };
  const readiness = await checkReadiness(d.forwardRecipient!, parseFloat(d.amountUsdc));
  if (!readiness.ready)
    throw new Error(`Recipient is not ready (${readiness.headline}) Ready the address first, then complete the mint. The USDC is delayed, not lost.`);
  const sim = await simulateMint(arrival.message, arrival.attestation);
  if (!sim.ok) {
    // A simulation failure after a concurrent trigger landed the mint means
    // the nonce is already consumed — that is success, not an error.
    const after = await findArrivalProofs(arrival).catch(() => null);
    if (after?.landed) return { hash: after.landed.hash, decoded: d, alreadyLanded: true };
    console.error("mint simulation failed", sim.error);
    throw new Error(
      "Simulation says the mint would fail against current mainnet state, so nothing was submitted. The attestation stays usable — ready the recipient, then complete again. Delayed, not lost."
    );
  }
  const relayer = sponsorKeypair();
  const tx = await buildMintTx(arrival.message, arrival.attestation);
  const prepared = await soroban().prepareTransaction(tx);
  prepared.sign(relayer);
  const sent = await soroban().sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("Stellar RPC rejected the mint transaction. Nothing minted; retry is safe.");
  const final = await soroban().pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== "SUCCESS") {
    // Another trigger may have landed it first (nonce consumed). Report the
    // real landed mint warmly instead of an error screen for a success.
    const after = await findArrivalProofs(arrival).catch(() => null);
    if (after?.landed) return { hash: after.landed.hash, decoded: d, alreadyLanded: true };
    throw new Error(`Mint transaction ${sent.hash} ended with status ${final.status}. Check the hash on an explorer before retrying — minting is idempotent, a retry cannot double-mint.`);
  }
  return { hash: sent.hash, decoded: d };
}

export { xdr };

// ---- Automatic proof list ----
// The relayer submits every mint, so its Horizon operations index every
// completed payment. No database, no hardcoded hashes: new completions
// appear on their own. Bounded scan (4 pages x 50, newest first).
export async function recentCompletedPayments(limit = 20): Promise<CompletedPayment[]> {
  const relayer = simulationSource();
  if (!relayer) return [];
  const ops: HorizonOperation[] = [];
  let url: string | null = `${HORIZON_URL}/accounts/${relayer}/operations?order=desc&limit=50`;
  for (let page = 0; page < 10 && url; page++) {
    const res: Response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Horizon returned ${res.status} reading completed payments.`);
    const data = await res.json();
    ops.push(...((data?._embedded?.records || []) as HorizonOperation[]));
    if (completedPayments(ops, limit).length >= limit) break;
    url = data?._links?.next?.href || null;
  }
  return completedPayments(ops, limit);
}

// ---- One-time payment link status (no database) ----
// A link is paid when a Base DepositForBurn log carries its request id.
// Scan Base logs since the link was created (id encodes creation time),
// chunked to the RPC's 50k-block limit. Any RPC failure is "unknown",
// never "unpaid" — the Pay page fails closed on unknown.

export interface PaymentLinkStatus {
  state: "unpaid" | "paid" | "unknown";
  burnTxHash: string | null;
  checkedFromBlock: number | null;
  capped: boolean;
}

async function baseRpc<T>(method: string, params: unknown[]): Promise<T> {
  const urls = [
    process.env.BASE_RPC_URL,
    "https://base-rpc.publicnode.com",
    "https://mainnet.base.org",
  ].filter(Boolean) as string[];
  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`Base RPC ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(`Base RPC error: ${data.error.message || data.error.code}`);
      return data.result as T;
    } catch (e) {
      lastError = e as Error;
    }
  }
  throw lastError || new Error("Base RPC unavailable");
}

export async function paymentLinkStatus(input: {
  id: string;
  address: string;
  amount: string;
}): Promise<PaymentLinkStatus> {
  const unknown: PaymentLinkStatus = {
    state: "unknown",
    burnTxHash: null,
    checkedFromBlock: null,
    capped: false,
  };
  const issuedAt = requestIssuedAtMs(input.id);
  const amountSubunits = parseAmountUsdc(input.amount);
  if (!validRequestId(input.id) || issuedAt === null || amountSubunits === null) return unknown;
  try {
    const latest = parseInt(await baseRpc<string>("eth_blockNumber", []), 16);
    const range = scanRange(issuedAt, latest);
    const chunks = scanChunks(range.fromBlock, range.toBlock);
    const usdcTopic = "0x" + BASE_USDC.slice(2).toLowerCase().padStart(64, "0");
    // Newest first: a just-paid link is found in the first chunk.
    for (const [from, to] of [...chunks].reverse()) {
      const logs = await baseRpc<BaseLog[]>("eth_getLogs", [
        {
          address: BASE_TOKEN_MESSENGER_V2,
          topics: [DEPOSIT_FOR_BURN_TOPIC, usdcTopic],
          fromBlock: "0x" + from.toString(16),
          toBlock: "0x" + to.toString(16),
        },
      ]);
      const hit = logs.find((log) =>
        matchBurnLog(log, {
          id: input.id,
          address: input.address,
          amountSubunits,
          forwarderRawHex: forwarderBytes32Hex(),
        })
      );
      if (hit)
        return {
          state: "paid",
          burnTxHash: hit.transactionHash,
          checkedFromBlock: range.fromBlock,
          capped: range.capped,
        };
    }
    return {
      state: "unpaid",
      burnTxHash: null,
      checkedFromBlock: range.fromBlock,
      capped: range.capped,
    };
  } catch (e) {
    console.error("payment link status check failed", e);
    return unknown;
  }
}

// Verify one mint receipt directly from its Horizon transaction operations,
// so it works even outside the bounded proof-list window. No sponsor env.
export async function mintReceiptByHash(hash: string): Promise<CompletedPayment | null> {
  const res = await fetch(`${HORIZON_URL}/transactions/${hash}/operations?limit=50`, {
    headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Horizon returned ${res.status} reading that receipt.`);
  const data = await res.json();
  return mintReceipt((data?._embedded?.records || []) as HorizonOperation[], hash);
}
