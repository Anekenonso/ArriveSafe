import { NextRequest, NextResponse } from "next/server";
import { checkReadiness } from "@/lib/readiness";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") || "";
  const incoming = req.nextUrl.searchParams.get("incoming");
  try {
    return NextResponse.json(await checkReadiness(address, incoming ? parseFloat(incoming) : undefined));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
