import { NextRequest, NextResponse } from "next/server";
import { checkCaps, recordSponsorship, submitEnvelope, verifySponsoredEnvelope } from "@/lib/server";
import { friendlyError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    const { signedXdr, address, nonce } = await req.json();
    if (!signedXdr || !address) throw new Error("signedXdr and address are required");
    const cap = checkCaps(address, nonce || undefined);
    if (cap) throw new Error(cap);
    verifySponsoredEnvelope(signedXdr, address);
    const { hash } = await submitEnvelope(signedXdr);
    recordSponsorship(address, nonce || undefined);
    return NextResponse.json({ hash });
  } catch (e) {
    // Full detail (Horizon result codes, envelope) goes to server logs only.
    // The user gets plain language and retry guidance — never a JSON dump.
    console.error("sponsor submit failed", e);
    return NextResponse.json(
      {
        error: friendlyError(
          e,
          "That did not go through and nothing moved. It is safe to try again — a fresh transaction is built each time."
        ),
      },
      { status: 400 }
    );
  }
}
