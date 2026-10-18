
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

const ORDER_EXPIRY_MINUTES = 15;

type CreateOrderBody = {
  planCode?: unknown;
};

function createOrderNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomPart = randomUUID()
    .replace(/-/g, "")
    .slice(0, 8)
    .toUpperCase();

  return `VQ-${timestamp}-${randomPart}`;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

// GET: Retrieve the current user's order history.
export async function GET() {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return jsonError("กรุณาเข้าสู่ระบบ", 401);
    }

    const orders = await prisma.order.findMany({
      where: {
        userId: session.user.id,
      },
      select: {
        id: true,
        orderNumber: true,
        planName: true,
        amount: true,
        currency: true,
        status: true,
        expiresAt: true,
        paidAt: true,
        createdAt: true,
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
            currency: true,
            expiresAt: true,
            paidAt: true,
            verifiedAt: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });

    return NextResponse.json(
      {
        success: true,
        data: orders.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          planName: order.planName,
          amount: order.amount,
          currency: order.currency,
          status: order.status,
          expiresAt: order.expiresAt,
          paidAt: order.paidAt,
          createdAt: order.createdAt,
          payment: order.payments[0] ?? null,
        })),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve billing orders:", error);
    return jsonError("ไม่สามารถดึงประวัติคำสั่งซื้อได้", 500);
  }
}

// POST: Create an order using the server-side plan price.
export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนสร้างคำสั่งซื้อ", 401);
    }

    let body: CreateOrderBody;

    try {
      body = (await request.json()) as CreateOrderBody;
    } catch {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    if (
      typeof body.planCode !== "string" ||
      body.planCode.trim().length === 0 ||
      body.planCode.length > 50
    ) {
      return jsonError("กรุณาระบุแพ็กเกจที่ต้องการซื้อ", 400);
    }

    const plan = await prisma.plan.findFirst({
      where: {
        code: body.planCode.trim(),
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        price: true,
        currency: true,
        productType: true,
        monthlyQuota: true,
        quotaAmount: true,
        durationMonths: true,
      },
    });

    if (!plan) {
      return jsonError("ไม่พบแพ็กเกจหรือแพ็กเกจไม่พร้อมให้บริการ", 404);
    }

    if (
      !Number.isSafeInteger(plan.price) ||
      plan.price <= 0 ||
      plan.currency !== "THB" ||
      (plan.productType === "SUBSCRIPTION" &&
        (!Number.isSafeInteger(plan.monthlyQuota) ||
          plan.monthlyQuota < 0 ||
          !Number.isSafeInteger(plan.durationMonths) ||
          plan.durationMonths < 1 ||
          plan.durationMonths > 24)) ||
      (plan.productType === "QUOTA_PACK" &&
        (!Number.isSafeInteger(plan.quotaAmount) || plan.quotaAmount <= 0))
    ) {
      return jsonError("ข้อมูลราคาแพ็กเกจหรือโควตาไม่ถูกต้อง", 400);
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + ORDER_EXPIRY_MINUTES * 60 * 1000,
    );

    const order = await prisma.order.create({
      data: {
        orderNumber: createOrderNumber(),
        userId: session.user.id,
        planId: plan.id,
        planName: plan.name,
        amount: plan.price,
        currency: plan.currency,
        status: "PENDING",
        expiresAt,
        productType: plan.productType,
        monthlyQuotaSnapshot: plan.monthlyQuota,
        quotaAmountSnapshot: plan.quotaAmount,
        durationMonthsSnapshot: plan.durationMonths,
      },
      select: {
        id: true,
        orderNumber: true,
        planId: true,
        planName: true,
        amount: true,
        currency: true,
        status: true,
        expiresAt: true,
        productType: true,
        monthlyQuotaSnapshot: true,
        quotaAmountSnapshot: true,
        durationMonthsSnapshot: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: order,
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to create billing order:", error);
    return jsonError("ไม่สามารถสร้างคำสั่งซื้อได้ในขณะนี้", 500);
  }
}
