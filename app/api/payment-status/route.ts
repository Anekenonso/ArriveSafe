import { NextRequest, NextResponse } from "next/server";
import { paymentLinkStatus } from "@/lib/server";
export const dynamic = "force-dynamic";
// One-time link check: has this exact payment link already been paid?
// state is paid | unpaid | unknown — unknown is never shown as unpaid.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const status = await paymentLinkStatus({
    id: q.get("id") || "",
    address: q.get("to") || "",
    amount: q.get("amount") || "",
  });
  return NextResponse.json(status);
}
