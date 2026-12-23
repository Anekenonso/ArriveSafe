import { NextRequest, NextResponse } from "next/server";
import { fetchArrival, simulateMint, sponsorConfigured } from "@/lib/server";
import { checkReadiness } from "@/lib/readiness";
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
    // Simulation needs a relayer account to build against; only when configured.
    // It submits nothing. Before readiness it should fail (trustline missing);
    // that archived failure + same-nonce success after is the honest receipt.
    if (arrival.message && arrival.attestation && arrival.decoded?.paramsOk && sponsorConfigured()) {
      try { simulation = await simulateMint(arrival.message, arrival.attestation); }
      catch (e) { simulation = { ok: false, error: (e as Error).message }; }
    }
    return NextResponse.json({ ...arrival, readiness, simulation, sponsorConfigured: sponsorConfigured() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
