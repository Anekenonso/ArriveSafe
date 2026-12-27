// Already-landed detection.
//
// A CCTP mint is idempotent by nonce: once mint_and_forward has consumed a
// message, re-running the same burn hash can never mint again. The honest
// way to detect that is not "simulation failed" (a genuinely failing mint
// also fails simulation) — it is finding the actual mint transaction on
// Stellar and matching it to this exact burn.
//
// Horizon lists invoke_host_function operations on the recipient account
// (the account is credited by the call). Each such operation carries its
// contract-call parameters as base64 XDR:
//   [0] Address  — the contract invoked (CctpForwarder)
//   [1] Sym      — "mint_and_forward"
//   [2] Bytes    — the full CCTP message, byte for byte
//   [3] Bytes    — the attestation
// A match requires ALL of: successful invoke, forwarder contract id inside
// the address parameter, mint_and_forward symbol, the exact message bytes
// of this burn inside the bytes parameter, and an asset balance change
// crediting the recipient the exact USDC amount. That cannot confuse a
// landed arrival with a failing one, and it never fabricates a hash: no
// match in the searched history means "not found", stated as such.

export interface HorizonOperation {
  type: string;
  transaction_hash: string;
  transaction_successful?: boolean;
  created_at?: string;
  source_account?: string;
  parameters?: { value: string; type: string }[];
  asset_balance_changes?: {
    asset_code?: string;
    asset_issuer?: string;
    type?: string;
    from?: string;
    to?: string;
    amount?: string;
  }[];
  // change_trust fields
  asset_code?: string;
  asset_issuer?: string;
  trustor?: string;
}

export interface LandedMint {
  hash: string;
  createdAt: string | null;
  relayer: string | null;
  amountUsdc: string;
}

export interface SponsoredActivation {
  hash: string;
  createdAt: string | null;
}

const b64 = (v: string) => Buffer.from(v, "base64");
const strip0x = (h: string) => (h.startsWith("0x") ? h.slice(2) : h).toLowerCase();

/** Stellar classic amounts are 7-decimal strings: "4" -> "4.0000000". */
export function stellarAmount(usdc: string): string {
  const [whole, frac = ""] = usdc.split(".");
  return `${whole}.${(frac + "0000000").slice(0, 7)}`;
}

export function matchMintOperation(
  op: HorizonOperation,
  opts: {
    messageHex: string;
    recipient: string;
    amountUsdc: string;
    forwarderRawHex: string;
    usdcIssuer: string;
  }
): LandedMint | null {
  if (op.type !== "invoke_host_function" || op.transaction_successful === false) return null;
  const params = op.parameters || [];
  if (params.length < 3) return null;
  try {
    // [0] must name the CctpForwarder contract (raw 32-byte id in the XDR).
    if (!b64(params[0].value).toString("hex").includes(strip0x(opts.forwarderRawHex))) return null;
    // [1] must be the mint_and_forward symbol.
    if (!b64(params[1].value).toString("latin1").includes("mint_and_forward")) return null;
    // [2] must carry this burn's exact CCTP message bytes (same nonce).
    if (!b64(params[2].value).toString("hex").includes(strip0x(opts.messageHex))) return null;
  } catch {
    return null;
  }
  // The recipient must actually have been credited the exact amount.
  const credited = (op.asset_balance_changes || []).some(
    (c) =>
      c.to === opts.recipient &&
      c.asset_code === "USDC" &&
      c.asset_issuer === opts.usdcIssuer &&
      c.amount === stellarAmount(opts.amountUsdc)
  );
  if (!credited) return null;
  return {
    hash: op.transaction_hash,
    createdAt: op.created_at || null,
    relayer: op.source_account || null,
    amountUsdc: opts.amountUsdc,
  };
}

export function findLandedMint(
  ops: HorizonOperation[],
  opts: Parameters<typeof matchMintOperation>[1]
): LandedMint | null {
  for (const op of ops) {
    const hit = matchMintOperation(op, opts);
    if (hit) return hit;
  }
  return null;
}

/**
 * Find the sponsored activation transaction for a recipient: one transaction
 * containing begin_sponsoring_future_reserves plus a Circle USDC change_trust
 * by the recipient. Returns the earliest such transaction in the list.
 */
export function findSponsoredActivation(
  ops: HorizonOperation[],
  recipient: string,
  usdcIssuer: string
): SponsoredActivation | null {
  const byTx = new Map<string, HorizonOperation[]>();
  for (const op of ops) {
    if (op.transaction_successful === false) continue;
    const list = byTx.get(op.transaction_hash) || [];
    list.push(op);
    byTx.set(op.transaction_hash, list);
  }
  let best: SponsoredActivation | null = null;
  for (const [hash, list] of byTx) {
    const sponsored = list.some((o) => o.type === "begin_sponsoring_future_reserves");
    const trust = list.some(
      (o) =>
        o.type === "change_trust" &&
        o.asset_code === "USDC" &&
        o.asset_issuer === usdcIssuer &&
        (o.trustor === recipient || o.source_account === recipient)
    );
    if (!sponsored || !trust) continue;
    const createdAt = list[0].created_at || null;
    if (!best || (createdAt && best.createdAt && createdAt < best.createdAt))
      best = { hash, createdAt };
  }
  return best;
}
