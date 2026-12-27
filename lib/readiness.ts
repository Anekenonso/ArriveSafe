import { StrKey } from "@stellar/stellar-sdk";
import { HORIZON_URL, USDC_CODE, USDC_ISSUER } from "./constants";

export type ReadinessState =
  | "invalid_address"
  | "unsupported_type"
  | "not_activated"
  | "no_trustline"
  | "wrong_issuer_only"
  | "limit_too_low"
  | "unauthorized"
  | "ready";

export interface Readiness {
  address: string;
  state: ReadinessState;
  ready: boolean;
  headline: string;
  detail: string;
  usdcBalance?: string;
  trustlineLimit?: string;
  xlmBalance?: string;
  checkedAt: string;
}

export function classifyAddress(address: string): "G" | "M" | "C" | "invalid" {
  const a = address.trim();
  if (StrKey.isValidEd25519PublicKey(a)) return "G";
  if (a.startsWith("M") && a.length === 69) return "M";
  if (StrKey.isValidContract(a)) return "C";
  return "invalid";
}

interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
  limit?: string;
  is_authorized?: boolean;
}

export async function checkReadiness(
  addressRaw: string,
  incomingUsdc?: number
): Promise<Readiness> {
  const address = addressRaw.trim();
  const checkedAt = new Date().toISOString();
  const kind = classifyAddress(address);
  if (kind === "invalid")
    return {
      address, state: "invalid_address", ready: false, checkedAt,
      headline: "That is not a valid Stellar address.",
      detail: "Paste the full G… address from MetaMask. Check for missing characters.",
    };
  if (kind !== "G")
    return {
      address, state: "unsupported_type", ready: false, checkedAt,
      headline: kind === "C" ? "Contract addresses do not need ArriveSafe." : "Muxed addresses are out of scope for v1.",
      detail:
        kind === "C"
          ? "A C… contract recipient holds USDC without a classic trustline. ArriveSafe readies classic G… accounts — the kind MetaMask gives every user."
          : "An M… muxed address rides on an underlying G… account. Paste that G… account instead; v1 refuses muxed recipients rather than guessing.",
    };

  const res = await fetch(`${HORIZON_URL}/accounts/${address}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new Error("Stellar mainnet (Horizon) did not answer in time. Try again in a moment.");
  });
  if (res.status === 404)
    return {
      address, state: "not_activated", ready: false, checkedAt,
      headline: "This address exists in MetaMask, but not on Stellar yet.",
      detail:
        "The account has never been activated, so it cannot receive USDC. ArriveSafe can sponsor the activation and the USDC trustline — the recipient signs once in MetaMask and needs no XLM. Any correctly-addressed bridged USDC waiting on this address is delayed, not lost.",
    };
  if (!res.ok) throw new Error(`Horizon returned ${res.status} checking this address. Try again in a moment.`);
  const acct = (await res.json()) as { balances: HorizonBalance[] };
  const xlm = acct.balances.find((b) => b.asset_type === "native");
  const usdcLines = acct.balances.filter((b) => b.asset_code === USDC_CODE);
  const circle = usdcLines.find((b) => b.asset_issuer === USDC_ISSUER);
  const base = { address, checkedAt, xlmBalance: xlm?.balance };

  if (!circle && usdcLines.length > 0)
    return {
      ...base, state: "wrong_issuer_only", ready: false,
      headline: "There is a USDC trustline here — but not Circle's USDC.",
      detail: `The trustline points at issuer ${usdcLines[0].asset_issuer}, not Circle's ${USDC_ISSUER}. Bridged USDC will still not land. ArriveSafe can add the correct trustline with one signature.`,
    };
  if (!circle)
    return {
      ...base, state: "no_trustline", ready: false,
      headline: "Account is live, but it cannot hold USDC yet.",
      detail:
        "No trustline for Circle USDC. ArriveSafe can sponsor that trustline — one signature in MetaMask, no XLM needed from the recipient. Bridged USDC addressed here is delayed, not lost.",
    };
  if (circle.is_authorized === false)
    return {
      ...base, state: "unauthorized", ready: false,
      headline: "The USDC trustline exists but is not authorized.",
      detail: "The issuer has not authorized this trustline, so a mint would fail. ArriveSafe cannot fix issuer authorization — that is between the account and Circle.",
      usdcBalance: circle.balance, trustlineLimit: circle.limit,
    };
  const limit = parseFloat(circle.limit || "0");
  const balance = parseFloat(circle.balance || "0");
  if (incomingUsdc !== undefined && balance + incomingUsdc > limit)
    return {
      ...base, state: "limit_too_low", ready: false,
      headline: "Trustline limit is too low for this arrival.",
      detail: `Balance ${circle.balance} + incoming ${incomingUsdc} exceeds the trustline limit ${circle.limit}. Raise the limit (recipient signs a changeTrust) before completing the mint.`,
      usdcBalance: circle.balance, trustlineLimit: circle.limit,
    };
  return {
    ...base, state: "ready", ready: true,
    headline: "Ready. USDC can land in this address.",
    detail: `Circle USDC trustline is open. Current USDC balance: ${circle.balance}.`,
    usdcBalance: circle.balance, trustlineLimit: circle.limit,
  };
}
