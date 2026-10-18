import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { getQuotaSummary, QuotaConfigurationError } from "@/lib/quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "กรุณาเข้าสู่ระบบ" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const data = await getQuotaSummary(session.user.id);
    return NextResponse.json(
      { success: true, data },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof QuotaConfigurationError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    console.error("Failed to retrieve quota summary:", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถโหลดข้อมูลโควตาได้ในขณะนี้" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
