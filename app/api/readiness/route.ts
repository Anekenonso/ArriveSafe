import { NextRequest, NextResponse } from "next/server";
import { checkReadiness } from "@/lib/readiness";
import { friendlyError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") || "";
  const incoming = req.nextUrl.searchParams.get("incoming");
  try {
    return NextResponse.json(await checkReadiness(address, incoming ? parseFloat(incoming) : undefined));
  } catch (e) {
    console.error("readiness check failed", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 502 });
  }
}
