import { NextRequest, NextResponse } from "next/server";
import {
  fetchArrival,
  findArrivalProofs,
  simulateMint,
  simulationSource,
  sponsorConfigured,
} from "@/lib/server";
import { checkReadiness } from "@/lib/readiness";
import { friendlyError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("burnTxHash") || "";
  try {
    const arrival = await fetchArrival(hash);
    const recipient = arrival.decoded?.forwardRecipient;

    // Readiness, landed lookup, and simulation are independent mainnet
    // reads — run them together so a slow RPC never stalls the verdict.
    const readinessP =
      recipient?.startsWith("G") && arrival.decoded
        ? checkReadiness(recipient, parseFloat(arrival.decoded.amountUsdc))
        : Promise.resolve(null);

    // Already landed? Look for the actual mint_and_forward transaction
    // carrying this burn's exact message bytes. A lookup failure must never
    // be reported as "not landed" — it is reported as unknown.
    const proofsP =
      arrival.decoded?.paramsOk && arrival.message
        ? findArrivalProofs(arrival).then(
            (proofs) => ({ proofs, lookup: proofs.landed ? "found" : "not_found" }),
            (e) => {
              console.error("landed lookup failed", e);
              return { proofs: null, lookup: "unknown" };
            }
          )
        : Promise.resolve({ proofs: null, lookup: "not_found" });

    // Simulation needs an account to build against; it submits nothing.
    // Before readiness it should fail (trustline missing); after landing it
    // fails because the nonce is consumed. The UI labels each case honestly.
    // Bounded: a hanging RPC degrades to "could not run", never a stall.
    const simulationP =
      arrival.message && arrival.attestation && arrival.decoded?.paramsOk && simulationSource()
        ? Promise.race([
            simulateMint(arrival.message, arrival.attestation),
            new Promise<{ ok: false; error: string }>((resolve) =>
              setTimeout(
                () => resolve({ ok: false, error: "Simulation could not run just now. Nothing was submitted." }),
                10000
              )
            ),
          ]).catch((e) => {
            console.error("mint simulation failed", e);
            return { ok: false as const, error: "Simulation could not run just now. Nothing was submitted." };
          })
        : Promise.resolve(null);

    const [readiness, { proofs, lookup }, simulation] = await Promise.all([
      readinessP,
      proofsP,
      simulationP,
    ]);

    return NextResponse.json({
      ...arrival,
      readiness,
      simulation,
      landed: proofs?.landed || null,
      activation: proofs?.activation || null,
      landedLookup: lookup,
      sponsorConfigured: sponsorConfigured(),
    });
  } catch (e) {
    console.error("arrival lookup failed", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
