import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { getAuthorizationPrincipal } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return NextResponse.json(
        { success: false, error: "กรุณาเข้าสู่ระบบ" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const entries = await prisma.quotaLedger.findMany({
      where: { userId: principal.userId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        type: true,
        amount: true,
        balanceAfter: true,
        referenceType: true,
        referenceId: true,
        createdAt: true,
        bucket: {
          select: {
            type: true,
            periodKey: true,
          },
        },
        operation: {
          select: { type: true },
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: entries.map((entry) => ({
          id: entry.id,
          type: entry.type,
          operationType: entry.operation.type,
          bucketType: entry.bucket.type,
          periodKey: entry.bucket.periodKey,
          amount: entry.amount,
          balanceAfter: entry.balanceAfter,
          referenceType: entry.referenceType,
          referenceId: entry.referenceId,
          createdAt: entry.createdAt,
        })),
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve quota history:", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถโหลดประวัติโควตาได้ในขณะนี้" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
