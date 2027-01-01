import { burnParameters } from "./cctp";
import { validRequestId } from "./onetime";
import { BASE_TOKEN_MESSENGER_V2, BASE_USDC } from "./constants";

// Plain payment-link helpers. The link carries only what the sender must see
// and confirm: receiver name, Stellar address, amount. Nothing in the link
// is trusted by the server; the sender confirms the exact amount in
// MetaMask, and delivery is verified from Circle's message before relay.

export interface PaymentRequest {
  name: string;
  address: string;
  amount: string; // USDC, decimal string
  id?: string; // one-time request id (new links always carry one)
}

export const MIN_PAYMENT_USDC = 1;
export const MAX_PAYMENT_USDC = 10000;

export function parseAmountUsdc(value: string): bigint | null {
  const v = value.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(v)) return null;
  const [whole, frac = ""] = v.split(".");
  const subunits = BigInt(whole) * 1_000_000n + BigInt((frac + "000000").slice(0, 6));
  if (subunits < BigInt(MIN_PAYMENT_USDC) * 1_000_000n) return null;
  if (subunits > BigInt(MAX_PAYMENT_USDC) * 1_000_000n) return null;
  return subunits;
}

export function cleanName(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 40);
}

export function validPaymentRequest(p: Partial<PaymentRequest>): p is PaymentRequest {
  return Boolean(
    p.name && cleanName(p.name) &&
    p.address && /^G[A-Z2-7]{55}$/.test(p.address.trim()) &&
    p.amount && parseAmountUsdc(p.amount) !== null &&
    (p.id === undefined || p.id === "" || validRequestId(p.id))
  );
}

export function paymentLink(origin: string, p: PaymentRequest): string {
  const q = new URLSearchParams({
    to: p.address.trim(),
    name: cleanName(p.name),
    amount: p.amount.trim(),
    ...(p.id ? { id: p.id } : {}),
  });
  return `${origin.replace(/\/$/, "")}/pay?${q.toString()}`;
}

const word = (v: bigint | number) => BigInt(v).toString(16).padStart(64, "0");
const addrWord = (a: string) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
const bytes32Word = (h: string) => h.toLowerCase().replace(/^0x/, "").padStart(64, "0");

// ERC-20 calls (exact-amount approval only — never unlimited).
export function erc20BalanceOf(owner: string): string {
  return "0x70a08231" + addrWord(owner);
}
export function erc20Allowance(owner: string): string {
  return "0xdd62ed3e" + addrWord(owner) + addrWord(BASE_TOKEN_MESSENGER_V2);
}
export function erc20ApproveExact(amountSubunits: bigint): string {
  return "0x095ea7b3" + addrWord(BASE_TOKEN_MESSENGER_V2) + word(amountSubunits);
}

// depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes)
// selector 0x779b432d (keccak256 of the signature, verified 1 Jan 2027).
// Arguments come from burnParameters(), the same verified parameter set the
// proof payment used — this only ABI-encodes them for MetaMask to sign.
// ArriveSafe never receives the USDC: Circle's contract takes it directly.
export function paymentCalldata(p: PaymentRequest): { to: string; data: string; amountSubunits: bigint } {
  const amountSubunits = parseAmountUsdc(p.amount);
  if (amountSubunits === null) throw new Error("Amount must be between 1 and 10,000 USDC.");
  const params = burnParameters(p.address.trim(), p.amount.trim(), p.id || undefined);
  const a = params.call.args;
  const hook = String(a.hookData).replace(/^0x/, "");
  const hookBytes = hook.length / 2;
  const hookPadded = hook.padEnd(Math.ceil(hookBytes / 32) * 64, "0");
  const head =
    word(amountSubunits) +
    word(Number(a.destinationDomain)) +
    bytes32Word(String(a.mintRecipient)) +
    addrWord(BASE_USDC) +
    bytes32Word(String(a.destinationCaller)) +
    word(BigInt(String(a.maxFee))) +
    word(Number(a.minFinalityThreshold)) +
    word(8 * 32); // offset to hookData
  const tail = word(hookBytes) + hookPadded;
  return { to: BASE_TOKEN_MESSENGER_V2, data: "0x779b432d" + head + tail, amountSubunits };
}
