// Receipt auto-completion decision, kept pure so it is unit-testable.
//
// The gap this closes: delivery was only finished by the payer's Pay page
// polling. If the payer closed that page, an attested payment sat unlanded
// until someone happened to reopen it. The receipt is the page both sides
// actually open, so opening it must finish delivery on its own.
//
// "finish" is always safe to repeat: the mint endpoint re-verifies the burn
// server-side, returns the existing mint if it already landed, and the
// attestation nonce can only be consumed once on-chain, so a second trigger
// can never double-pay.

export type ReceiptAction = "received" | "finish" | "wait" | "blocked";

export interface ReceiptState {
  /** Circle attestation status, e.g. "complete" or "pending_confirmations". */
  status: string;
  /** Burn parameters verified completable (destination, caller, recipient). */
  paramsOk: boolean;
  /** A mint carrying this burn's message was found on Stellar. */
  landed: boolean;
}

export function receiptAction(state: ReceiptState): ReceiptAction {
  if (state.landed) return "received";
  // A burn with wrong parameters can never be completed by anyone; do not
  // keep submitting attempts against it.
  if (!state.paramsOk) return "blocked";
  if (state.status === "complete") return "finish";
  return "wait";
}
