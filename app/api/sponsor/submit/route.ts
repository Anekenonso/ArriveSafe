import { NextRequest, NextResponse } from "next/server";
import { checkCaps, recordSponsorship, submitEnvelope, verifySponsoredEnvelope } from "@/lib/server";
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
    const err = e as Error & { response?: { data?: unknown } };
    const detail = err.response?.data ? JSON.stringify(err.response.data).slice(0, 600) : "";
    return NextResponse.json({ error: err.message + (detail ? ` ${detail}` : "") }, { status: 400 });
  }
}
