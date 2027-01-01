import { NextResponse } from "next/server";
import { mintReceiptByHash } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint") || "";
  if (!/^[0-9a-fA-F]{64}$/.test(mint))
    return NextResponse.json({ error: "That does not look like a receipt reference. Check it and try again — nothing has moved." }, { status: 400 });
  try {
    const payment = await mintReceiptByHash(mint.toLowerCase());
    if (!payment)
      return NextResponse.json({ error: "We could not find a completed ArriveSafe payment with that reference. Check the link and try again — nothing has moved." }, { status: 404 });
    return NextResponse.json({ payment });
  } catch (e) {
    console.error("mint receipt lookup failed", e);
    return NextResponse.json({ error: "We could not check that receipt just now. Try again in a moment — nothing has moved." }, { status: 502 });
  }
}
