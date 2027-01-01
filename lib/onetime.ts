// One-time payment links, no database.
//
// Every new link carries a unique request id. When the sender pays, that id
// travels on-chain inside the CCTP hook's trailing integrator payload
// (Circle's hook format reserves bytes after the forwardRecipient strkey
// for exactly this). Before anyone pays, ArriveSafe scans Base
// DepositForBurn logs since the link was created for a burn carrying this
// exact id + recipient + amount. Found = already paid, Pay is disabled.
//
// Honest limits: this stops a second payer who opens the link after the
// first payment confirms on Base, and the Pay page re-checks immediately
// before submitting the burn. Two payers confirming in the same few
// seconds can still both pass the check — only a database lock could
// close that race, and there is no database. The id is not a secret and
// not signed: a payer who deliberately edits the link can always send
// money anyway; one-time here means accidental double payment is blocked.

export const REQUEST_ID_RE = /^[a-z0-9]{6,10}-[a-f0-9]{16}$/;

// Marker inside the hook trailing payload, directly after the strkey.
export const REQUEST_MARKER = "|AS1:";

export function validRequestId(id: string | undefined | null): id is string {
  return Boolean(id && REQUEST_ID_RE.test(id));
}

/** Fresh id: creation time (base36 seconds) + 64 random bits. */
export function newRequestId(nowMs = Date.now()): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  const rand = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${Math.floor(nowMs / 1000).toString(36)}-${rand}`;
}

/** When the link was created, from its id. Null for a malformed id. */
export function requestIssuedAtMs(id: string): number | null {
  if (!validRequestId(id)) return null;
  const secs = parseInt(id.split("-")[0], 36);
  return Number.isFinite(secs) ? secs * 1000 : null;
}

export function hookTrailingPayload(requestId: string): string {
  return REQUEST_MARKER + requestId;
}

export function requestIdFromTrailing(trailing: string): string | null {
  if (!trailing.startsWith(REQUEST_MARKER)) return null;
  const id = trailing.slice(REQUEST_MARKER.length);
  return validRequestId(id) ? id : null;
}

// ---- Base DepositForBurn log matching ----
// TokenMessengerV2 DepositForBurn event (topic verified against the live
// 1 Jan 2027 payment receipt on Base): indexed burnToken, depositor,
// minFinalityThreshold. Data words: amount, mintRecipient,
// destinationDomain, destinationTokenMessenger, destinationCaller, maxFee,
// hookData offset, hookData length, hookData bytes.
export const DEPOSIT_FOR_BURN_TOPIC =
  "0x0c8c1cbdc5190613ebd485511d4e2812cfa45eecb79d845893331fedad5130a5";

export interface BaseLog {
  transactionHash: string;
  blockNumber: string;
  data: string;
  topics: string[];
}

const utf8Hex = (s: string) =>
  [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Does this burn log pay this exact one-time link? All of: exact amount,
 * mintRecipient is the CctpForwarder, destination is Stellar (27), and the
 * hook carries this recipient immediately followed by this request id.
 */
export function matchBurnLog(
  log: BaseLog,
  want: { id: string; address: string; amountSubunits: bigint; forwarderRawHex: string }
): boolean {
  if (log.topics?.[0]?.toLowerCase() !== DEPOSIT_FOR_BURN_TOPIC) return false;
  const data = log.data.replace(/^0x/, "").toLowerCase();
  if (data.length < 64 * 8) return false;
  const word = (i: number) => data.slice(i * 64, i * 64 + 64);
  if (BigInt("0x" + word(0)) !== want.amountSubunits) return false;
  if (word(1) !== want.forwarderRawHex.replace(/^0x/, "").toLowerCase()) return false;
  if (BigInt("0x" + word(2)) !== 27n) return false;
  const needle = utf8Hex(want.address + hookTrailingPayload(want.id));
  return data.includes(needle);
}

// Base makes a block about every 2 seconds. Scan from a little before the
// link was created; cap the window so an ancient link cannot make the
// check unbounded (older than the cap, a landed payment is still caught
// by the Stellar-side proof/receipt, and the UI says the check window).
export const BASE_BLOCK_SECONDS = 2;
export const MAX_SCAN_DAYS = 45;
export const SCAN_CHUNK_BLOCKS = 50000;

export function scanRange(
  issuedAtMs: number,
  latestBlock: number,
  nowMs = Date.now()
): { fromBlock: number; toBlock: number; capped: boolean } {
  const ageBlocks = Math.ceil(Math.max(0, nowMs - issuedAtMs) / 1000 / BASE_BLOCK_SECONDS);
  const maxBlocks = (MAX_SCAN_DAYS * 24 * 3600) / BASE_BLOCK_SECONDS;
  const span = Math.min(ageBlocks + 900, maxBlocks); // +900 blocks buffer
  return {
    fromBlock: Math.max(0, latestBlock - span),
    toBlock: latestBlock,
    capped: ageBlocks + 900 > maxBlocks,
  };
}

export function scanChunks(fromBlock: number, toBlock: number): [number, number][] {
  const out: [number, number][] = [];
  for (let start = fromBlock; start <= toBlock; start += SCAN_CHUNK_BLOCKS)
    out.push([start, Math.min(toBlock, start + SCAN_CHUNK_BLOCKS - 1)]);
  return out;
}
