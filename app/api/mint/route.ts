import { NextRequest, NextResponse } from "next/server";
import { relayMint } from "@/lib/server";
import { friendlyError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    const { burnTxHash } = await req.json();
    if (!burnTxHash) throw new Error("burnTxHash is required");
    const { hash, decoded, alreadyLanded } = await relayMint(burnTxHash);
    return NextResponse.json({ hash, alreadyLanded: Boolean(alreadyLanded), recipient: decoded.forwardRecipient, amountUsdc: decoded.amountUsdc, nonce: decoded.nonce });
  } catch (e) {
    console.error("mint relay failed", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
