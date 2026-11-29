import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { getAuthorizationPrincipal } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import {
  claimFreeQuota,
  FreeClaimUnavailableError,
  getBangkokCycleBounds,
  recordFreeEntitlementActivity,
} from "@/lib/quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const SUBSCRIPTION_GRACE_MS = 3 * 24 * 60 * 60 * 1000;
const FREE_INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000;

export async function GET() {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return NextResponse.json(
        { success: false, error: "กรุณาเข้าสู่ระบบ" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const now = new Date();
    const graceCutoff = new Date(now.getTime() - SUBSCRIPTION_GRACE_MS);
    const subscription = await prisma.subscription.findFirst({
      where: {
        userId: principal.userId,
        status: "ACTIVE",
        startsAt: { lte: now },
        endsAt: { gt: graceCutoff },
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
      const cycleEnd = getBangkokCycleBounds(
        subscription.startsAt,
        now < subscription.endsAt ? now : subscription.endsAt,
      ).endsAt;
      const graceUntil = new Date(
        subscription.endsAt.getTime() + SUBSCRIPTION_GRACE_MS,
      );
      return NextResponse.json(
        {
          success: true,
          data: {
            isFree: false,
            freeClaimRequired: false,
            subscription: {
              ...subscription,
              graceUntil,
            },
            nextQuotaResetAt:
              subscription.endsAt <= now
                ? graceUntil
                : new Date(
                    Math.min(cycleEnd.getTime(), subscription.endsAt.getTime()),
                  ),
          },
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const freeEntitlement = await recordFreeEntitlementActivity(
      principal.userId,
      now,
    );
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

    const freeCycle = freeEntitlement
      ? getBangkokCycleBounds(freeEntitlement.startedAt, now)
      : null;
    const freeInactivityUntil = freeEntitlement
      ? new Date(now.getTime() + FREE_INACTIVITY_MS)
      : null;
    const nextFreeQuotaAt =
      freeCycle && freeInactivityUntil
        ? new Date(
            Math.min(freeCycle.endsAt.getTime(), freeInactivityUntil.getTime()),
          )
        : null;

    return NextResponse.json(
      {
        success: true,
        data: {
          isFree: Boolean(freeEntitlement),
          freeClaimRequired: !freeEntitlement,
          subscription: null,
          plan: freePlan,
          freeEntitlement: freeEntitlement
            ? {
                startsAt: freeEntitlement.startedAt,
                lastActivityAt: freeEntitlement.lastActivityAt,
              }
            : null,
          nextQuotaResetAt: nextFreeQuotaAt,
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

export async function POST() {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return NextResponse.json(
        { success: false, error: "กรุณาเข้าสู่ระบบ" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const now = new Date();
    const entitlement = await claimFreeQuota(principal.userId, now);
    const entitlementStartedAt =
      "startedAt" in entitlement ? entitlement.startedAt : entitlement.startsAt;
    const cycle = getBangkokCycleBounds(entitlementStartedAt, now);
    const inactivityUntil = new Date(now.getTime() + FREE_INACTIVITY_MS);
    const nextQuotaResetAt = new Date(
      Math.min(cycle.endsAt.getTime(), inactivityUntil.getTime()),
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          id: entitlement.id,
          startsAt: entitlementStartedAt,
          nextQuotaResetAt,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    if (error instanceof FreeClaimUnavailableError) {
      return NextResponse.json(
        {
          success: false,
          error: error.message,
          availableAt: error.availableAt,
        },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    console.error("Failed to claim FREE quota:", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถรับสิทธิ์ FREE ได้ในขณะนี้" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
