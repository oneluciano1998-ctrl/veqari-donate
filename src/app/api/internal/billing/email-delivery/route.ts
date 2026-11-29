import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processBillingEmailOutbox, queueDueBillingSummaries } from "@/lib/billing-email-delivery";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function isAuthorized(request: Request): boolean {
  const secret = process.env.BILLING_EMAIL_CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || !authorization.startsWith("Bearer ")) return false;
  const supplied = authorization.slice(7);
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}
export async function POST(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    let queued: { receipts: number; daily: number; monthly: number } | null = null;
    let queueError: string | null = null;
    try { queued = await queueDueBillingSummaries(); } catch (error) { queueError = error instanceof Error ? error.message : "Summary queue failed."; }
    const processed = await processBillingEmailOutbox();
    return NextResponse.json({ success: queueError === null, queued, queueError, processed }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Billing email delivery cron failed:", error);
    return NextResponse.json({ success: false, error: "Billing email delivery could not be completed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
