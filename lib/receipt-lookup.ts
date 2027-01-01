// Parse what a person pastes into "Check your own payment": their own
// ArriveSafe receipt link (burn or mint), a raw Base reference (0x…), or a
// raw Stellar mint reference (64 hex, no 0x — burns always carry 0x here).
export type ReceiptLookup =
  | { kind: "burn"; hash: string }
  | { kind: "mint"; hash: string };

const BURN = /^0x[0-9a-fA-F]{64}$/;
const MINT = /^[0-9a-fA-F]{64}$/;

export function parseReceiptLookup(raw: string): ReceiptLookup | null {
  const value = raw.trim();
  if (!value) return null;
  if (BURN.test(value)) return { kind: "burn", hash: value };
  if (MINT.test(value)) return { kind: "mint", hash: value.toLowerCase() };
  let params: URLSearchParams | null = null;
  try { params = new URL(value).searchParams; } catch {
    const q = value.indexOf("?");
    if (q >= 0) params = new URLSearchParams(value.slice(q + 1));
  }
  if (!params) return null;
  const burn = params.get("burn") || "";
  if (BURN.test(burn)) return { kind: "burn", hash: burn };
  const mint = params.get("mint") || "";
  if (MINT.test(mint)) return { kind: "mint", hash: mint.toLowerCase() };
  return null;
}
