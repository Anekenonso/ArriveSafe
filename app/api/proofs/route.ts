import { NextResponse } from "next/server";
import { recentCompletedPayments } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const asked = Number(new URL(req.url).searchParams.get("limit") || 20);
  const limit = Number.isFinite(asked) ? Math.min(20, Math.max(1, Math.floor(asked))) : 20;
  try {
    return NextResponse.json({ payments: await recentCompletedPayments(limit) });
  } catch (e) {
    console.error("proof list failed", e);
    return NextResponse.json({ payments: [], error: "unavailable" }, { status: 502 });
  }
}
