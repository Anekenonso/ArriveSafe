// Plain-language errors for users. Raw Horizon JSON, envelope XDR, and
// contract stack traces belong in server logs, never on screen — the first
// live activation attempt showed a user a 400 JSON dump. Every API route
// funnels errors through here; detail is logged server-side by the caller.

interface HorizonErrorShape {
  message?: string;
  response?: {
    data?: {
      extras?: {
        result_codes?: { transaction?: string; operations?: string[] };
      };
    };
  };
}

const TX_CODES: Record<string, string> = {
  tx_too_late:
    "That took a little too long and the prepared transaction expired before it landed. Nothing moved. Try again — a fresh one is built each time.",
  tx_too_early:
    "The transaction was submitted before its start time. Nothing moved. Try again in a moment.",
  tx_bad_seq:
    "The account sequence moved under us, so Stellar rejected the transaction. Nothing moved. Try again.",
  tx_insufficient_fee:
    "The network fee was too low for current conditions. Nothing moved. Try again.",
  tx_bad_auth:
    "A signature did not check out, so Stellar rejected the transaction. Nothing moved. Sign again in MetaMask and retry.",
  tx_insufficient_balance:
    "The sponsor account cannot cover this right now. Nothing moved. Try again later.",
  tx_no_source_account:
    "The source account does not exist on Stellar yet. Nothing moved.",
  tx_failed:
    "Stellar rejected the transaction and nothing moved. This is usually safe to retry — if it keeps happening, the address state may have changed; check readiness again first.",
};

const OP_CODES: Record<string, string> = {
  op_no_trust:
    "The recipient has no USDC trustline yet, so the mint cannot land. Ready the address first — the USDC is delayed, not lost.",
  op_no_destination:
    "The recipient account does not exist on Stellar yet. Ready the address first — the USDC is delayed, not lost.",
  op_already_exists:
    "That account already exists on Stellar, so it cannot be created again. Check readiness — it may only need the trustline.",
  op_low_reserve:
    "There is not enough XLM reserve to hold this. ArriveSafe sponsorship covers the reserve; retry, and tell us if it persists.",
  op_bad_auth:
    "A required signature was missing or wrong. Nothing moved. Sign again in MetaMask and retry.",
  op_line_full:
    "The recipient trustline limit is too low for this amount. Raise the limit, then complete the mint.",
};

/** True when a message is safe to show a user as-is. */
function isPlain(message: string): boolean {
  if (!message || message.length > 400) return false;
  if (/[{}[\]]/.test(message)) return false; // JSON dump
  if (/AAAA[A-Za-z0-9+/=]{40,}/.test(message)) return false; // XDR/base64 blob
  if (/0x[0-9a-fA-F]{80,}/.test(message)) return false; // raw bytes
  if (/Contract, #\d+|Error\(/.test(message)) return false; // raw contract error
  return true;
}

export function friendlyError(
  e: unknown,
  fallback = "Something did not go through and nothing moved. It is safe to try again."
): string {
  const err = (e || {}) as HorizonErrorShape;
  const codes = err.response?.data?.extras?.result_codes;
  if (codes) {
    for (const op of codes.operations || []) {
      if (OP_CODES[op]) return OP_CODES[op];
    }
    if (codes.transaction && TX_CODES[codes.transaction]) return TX_CODES[codes.transaction];
    return TX_CODES.tx_failed;
  }
  const message = typeof err.message === "string" ? err.message : "";
  if (/tx_too_late|too late|expired/i.test(message)) return TX_CODES.tx_too_late;
  if (/simulation/i.test(message) && /fail/i.test(message))
    return "Simulation says this would fail against current mainnet state, so nothing was submitted. If the recipient is not ready yet, ready the address first — the USDC is delayed, not lost.";
  if (isPlain(message)) return message;
  return fallback;
}
