// Automatic public proof: completed payments are read from the chain, never
// hardcoded. ArriveSafe's relayer submits every mint_and_forward, so the
// relayer account's Horizon operations are the index: a successful
// mint_and_forward call that credited Circle USDC to a G… wallet, whose
// embedded CCTP message names that same wallet, is a completed payment.
// Privacy: only date + shortened wallet + transaction link are exposed.
// Amounts and names are never shown.
import { xdr } from "@stellar/stellar-sdk";
import { decodeCctpMessage, forwarderBytes32Hex } from "./cctp";
import { USDC_ISSUER } from "./constants";
import { stellarAmount, type HorizonOperation } from "./landed";

export interface CompletedPayment {
  hash: string;
  receivedAt: string | null;
  walletShort: string;
  wallet: string;
}

const short = (g: string) => `${g.slice(0, 6)}…${g.slice(-6)}`;

export function completedPayments(
  ops: HorizonOperation[],
  limit = 5
): CompletedPayment[] {
  const seen = new Set<string>();
  const out: CompletedPayment[] = [];
  for (const op of ops) {
    if (out.length >= limit) break;
    if (op.type !== "invoke_host_function" || op.transaction_successful === false) continue;
    if (seen.has(op.transaction_hash)) continue;
    const params = op.parameters || [];
    if (params.length < 3) continue;
    let messageHex: string;
    try {
      const addr = Buffer.from(params[0].value, "base64").toString("hex");
      if (!addr.includes(forwarderBytes32Hex().slice(2))) continue;
      const sym = Buffer.from(params[1].value, "base64").toString("latin1");
      if (!sym.includes("mint_and_forward")) continue;
      messageHex = Buffer.from(
        xdr.ScVal.fromXDR(params[2].value, "base64").bytes()
      ).toString("hex");
    } catch {
      continue;
    }
    let decoded;
    try {
      decoded = decodeCctpMessage(messageHex);
    } catch {
      continue;
    }
    if (!decoded.paramsOk || !decoded.forwardRecipient?.startsWith("G")) continue;
    const credited = (op.asset_balance_changes || []).some(
      (c) =>
        c.to === decoded.forwardRecipient &&
        c.asset_code === "USDC" &&
        c.asset_issuer === USDC_ISSUER &&
        c.amount === stellarAmount(decoded.amountUsdc)
    );
    if (!credited) continue;
    seen.add(op.transaction_hash);
    out.push({
      hash: op.transaction_hash,
      receivedAt: op.created_at || null,
      walletShort: short(decoded.forwardRecipient),
      wallet: decoded.forwardRecipient,
    });
  }
  return out;
}

// One mint, verified the same strict way as the proof list: successful
// mint_and_forward, correct parameters, exact USDC credit to the wallet the
// message names. A URL alone never proves Received.
export function mintReceipt(
  ops: HorizonOperation[],
  hash: string
): CompletedPayment | null {
  const want = hash.toLowerCase();
  return completedPayments(ops.filter((o) => o.transaction_hash?.toLowerCase() === want), 1)[0] || null;
}
