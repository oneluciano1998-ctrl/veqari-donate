import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBangkokMonthBounds } from "@/lib/quota";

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

    const now = new Date();
    const subscription = await prisma.subscription.findFirst({
      where: {
        userId: session.user.id,
        status: "ACTIVE",
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
      orderBy: { endsAt: "desc" },
      select: {
        id: true,
        status: true,
        startsAt: true,
        endsAt: true,
        plan: {
          select: {
            id: true,
            code: true,
            name: true,
            monthlyQuota: true,
            durationMonths: true,
          },
        },
      },
    });

    if (subscription) {
      return NextResponse.json(
        {
          success: true,
          data: {
            isFree: false,
            subscription,
            nextQuotaResetAt: getBangkokMonthBounds(now).endsAt,
          },
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const freePlan = await prisma.plan.findFirst({
      where: {
        code: "FREE",
        isActive: true,
        productType: "SUBSCRIPTION",
      },
      select: {
        id: true,
        code: true,
        name: true,
        monthlyQuota: true,
        durationMonths: true,
      },
    });

    if (!freePlan) {
      return NextResponse.json(
        { success: false, error: "ยังไม่ได้ตั้งค่าแพ็กเกจ FREE" },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          isFree: true,
          subscription: null,
          plan: freePlan,
          nextQuotaResetAt: getBangkokMonthBounds(now).endsAt,
        },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve current subscription:", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถโหลดข้อมูลสมาชิกได้ในขณะนี้" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
