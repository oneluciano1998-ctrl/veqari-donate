
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function POST(request: Request) {
  try {
    // 1. ตรวจสอบ Session ฝั่งเซิร์ฟเวอร์
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          error: "กรุณาเข้าสู่ระบบก่อนสร้างคำสั่งซื้อ",
        },
        { status: 401 },
      );
    }

    // 2. ตรวจสอบข้อมูลที่ส่งมา
    let body: CreateOrderBody;

    try {
      body = (await request.json()) as CreateOrderBody;
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "รูปแบบข้อมูลไม่ถูกต้อง",
        },
        { status: 400 },
      );
    }

    if (
      typeof body.planCode !== "string" ||
      body.planCode.trim().length === 0 ||
      body.planCode.length > 50
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "กรุณาระบุแพ็กเกจที่ต้องการซื้อ",
        },
        { status: 400 },
      );
    }

    const planCode = body.planCode.trim();

    // 3. ดึงแพ็กเกจและราคาจากฐานข้อมูลเท่านั้น
    const plan = await prisma.plan.findFirst({
      where: {
        code: planCode,
        isActive: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        price: true,
        currency: true,
      },
    });

    if (!plan) {
      return NextResponse.json(
        {
          success: false,
          error: "ไม่พบแพ็กเกจหรือแพ็กเกจนี้ไม่พร้อมให้บริการ",
        },
        { status: 404 },
      );
    }

    if (!Number.isSafeInteger(plan.price) || plan.price <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "แพ็กเกจนี้ไม่สามารถสร้างคำสั่งซื้อได้",
        },
        { status: 400 },
      );
    }

    // 4. สร้างคำสั่งซื้อ โดยไม่รับราคาจาก Client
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
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: order,
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error: unknown) {
    console.error("Failed to create billing order:", error);

    return NextResponse.json(
      {
        success: false,
        error: "ไม่สามารถสร้างคำสั่งซื้อได้ในขณะนี้",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
