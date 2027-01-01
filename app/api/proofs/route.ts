import { NextResponse } from "next/server";
import { recentCompletedPayments } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return NextResponse.json({ payments: await recentCompletedPayments() });
  } catch (e) {
    console.error("proof list failed", e);
    return NextResponse.json({ payments: [], error: "unavailable" }, { status: 502 });
  }
}
