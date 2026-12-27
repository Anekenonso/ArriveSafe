import { NextRequest, NextResponse } from "next/server";
import { buildFallbackCreate, buildRecipientChangeTrust, checkCaps, recordSponsorship, submitEnvelope } from "@/lib/server";
import { Transaction, Networks } from "@stellar/stellar-sdk";
import { USDC_CODE, USDC_ISSUER } from "@/lib/constants";
import { friendlyError } from "@/lib/errors";
export const dynamic = "force-dynamic";
// step=create: sponsor funds 1.6 XLM. step=buildTrust: unsigned changeTrust for
// recipient. step=submitTrust: submit recipient-signed changeTrust only.
export async function POST(req: NextRequest) {
  try {
    const { step, address, signedXdr } = await req.json();
    if (step === "create") {
      const cap = checkCaps(address);
      if (cap) throw new Error(cap);
      const { hash } = await buildFallbackCreate(address);
      recordSponsorship(address);
      return NextResponse.json({ hash });
    }
    if (step === "buildTrust") return NextResponse.json(await buildRecipientChangeTrust(address));
    if (step === "submitTrust") {
      const tx = new Transaction(signedXdr, Networks.PUBLIC);
      if (tx.source !== address || tx.operations.length !== 1 || tx.operations[0].type !== "changeTrust")
        throw new Error("Envelope must be a single changeTrust sourced by the recipient.");
      const line = (tx.operations[0] as unknown as { line: { code: string; issuer: string } }).line;
      if (line.code !== USDC_CODE || line.issuer !== USDC_ISSUER) throw new Error("changeTrust is not for Circle USDC.");
      return NextResponse.json(await submitEnvelope(signedXdr));
    }
    throw new Error("Unknown step");
  } catch (e) {
    console.error("sponsor fallback failed", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
