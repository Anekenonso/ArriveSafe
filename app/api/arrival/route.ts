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
    let readiness = null;
    let simulation = null;
    if (arrival.decoded?.forwardRecipient?.startsWith("G")) {
      readiness = await checkReadiness(arrival.decoded.forwardRecipient, parseFloat(arrival.decoded.amountUsdc));
    }
    // Already landed? Look for the actual mint_and_forward transaction
    // carrying this burn's exact message bytes. A lookup failure must never
    // be reported as "not landed" — it is reported as unknown.
    let landed = null;
    let activation = null;
    let landedLookup: "found" | "not_found" | "unknown" = "not_found";
    if (arrival.decoded?.paramsOk && arrival.message) {
      try {
        const proofs = await findArrivalProofs(arrival);
        landed = proofs.landed;
        activation = proofs.activation;
        landedLookup = landed ? "found" : "not_found";
      } catch (e) {
        console.error("landed lookup failed", e);
        landedLookup = "unknown";
      }
    }
    // Simulation needs an account to build against; it submits nothing.
    // Before readiness it should fail (trustline missing); after landing it
    // fails because the nonce is consumed. The UI labels each case honestly.
    if (arrival.message && arrival.attestation && arrival.decoded?.paramsOk && simulationSource()) {
      try { simulation = await simulateMint(arrival.message, arrival.attestation); }
      catch (e) {
        console.error("mint simulation failed", e);
        simulation = { ok: false, error: "Simulation could not run just now. Nothing was submitted." };
      }
    }
    return NextResponse.json({
      ...arrival,
      readiness,
      simulation,
      landed,
      activation,
      landedLookup,
      sponsorConfigured: sponsorConfigured(),
    });
  } catch (e) {
    console.error("arrival lookup failed", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
