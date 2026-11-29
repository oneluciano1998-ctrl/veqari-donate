import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { getBillingReceiptAssetDirectory } from "@/lib/billing-receipt-assets";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" };
export async function GET(_request: Request, context: { params: Promise<{ filename: string }> }) {
  const principal = await getBillingDocumentAdminPrincipal(await headers(), "company.billing.read");
  if (!principal) return NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ดูไฟล์บริษัท" }, { status: 403, headers: NO_STORE_HEADERS });
  const { filename } = await context.params;
  if (!/^[a-f0-9-]{36}\.(png|jpg)$/.test(filename)) return NextResponse.json({ success: false, error: "ไม่พบไฟล์ภาพ" }, { status: 404, headers: NO_STORE_HEADERS });
  try {
    const buffer = await readFile(join(getBillingReceiptAssetDirectory(), filename));
    return new NextResponse(new Uint8Array(buffer), { headers: { ...NO_STORE_HEADERS, "Content-Type": filename.endsWith(".png") ? "image/png" : "image/jpeg", "Content-Length": String(buffer.length), "Content-Disposition": "inline" } });
  } catch {
    return NextResponse.json({ success: false, error: "ไม่พบไฟล์ภาพ" }, { status: 404, headers: NO_STORE_HEADERS });
  }
}
