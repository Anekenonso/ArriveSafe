import { NextRequest, NextResponse } from "next/server";
import { relayMint } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    const { burnTxHash } = await req.json();
    if (!burnTxHash) throw new Error("burnTxHash is required");
    const { hash, decoded, alreadyLanded } = await relayMint(burnTxHash);
    return NextResponse.json({ hash, alreadyLanded: Boolean(alreadyLanded), recipient: decoded.forwardRecipient, amountUsdc: decoded.amountUsdc, nonce: decoded.nonce });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
