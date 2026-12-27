import { NextRequest, NextResponse } from "next/server";
import { buildSponsoredReadiness, checkCaps, fetchArrival, minArrivalUsdc } from "@/lib/server";
import { friendlyError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    const { address, burnTxHash } = await req.json();
    if (!address) throw new Error("address is required");
    let nonce: string | undefined;
    if (burnTxHash) {
      // Bind the subsidy to a verified pending burn naming this recipient.
      const arrival = await fetchArrival(burnTxHash);
      if (!arrival.decoded?.paramsOk) throw new Error("That burn cannot be completed, so it cannot claim sponsorship: " + (arrival.decoded?.paramProblems.join(" ") || "undecodable"));
      if (arrival.decoded.forwardRecipient !== address) throw new Error("That burn names a different recipient. Sponsorship is bound to the burn's recipient.");
      if (parseFloat(arrival.decoded.amountUsdc) < minArrivalUsdc()) throw new Error(`Arrival is below the ${minArrivalUsdc()} USDC minimum for sponsored readiness.`);
      nonce = arrival.decoded.nonce;
    }
    const cap = checkCaps(address, nonce);
    if (cap) throw new Error(cap);
    const built = await buildSponsoredReadiness(address);
    return NextResponse.json({ ...built, nonce: nonce || null, boundToBurn: Boolean(burnTxHash) });
  } catch (e) {
    console.error("sponsor build failed", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
