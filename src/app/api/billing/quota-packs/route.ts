import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const packs = await prisma.plan.findMany({
      where: {
        isActive: true,
        productType: "QUOTA_PACK",
      },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        price: true,
        currency: true,
        quotaAmount: true,
        features: true,
      },
      orderBy: [{ quotaAmount: "asc" }, { price: "asc" }],
    });

    return NextResponse.json(
      { success: true, data: packs },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve quota packs:", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถโหลดแพ็กเกจโควตาได้ในขณะนี้" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
