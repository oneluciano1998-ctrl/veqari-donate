
import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

export async function GET(
  _request: Request,
  { params }: RouteContext,
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          error: "กรุณาเข้าสู่ระบบ",
        },
        {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const { orderId } = await params;

    if (
      typeof orderId !== "string" ||
      orderId.trim().length === 0 ||
      orderId.length > 100
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "รหัสคำสั่งซื้อไม่ถูกต้อง",
        },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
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
            receiverName: true,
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
    });

    if (!order) {
      return NextResponse.json(
        {
          success: false,
          error: "ไม่พบคำสั่งซื้อ",
        },
        {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const now = new Date();

    return NextResponse.json(
      {
        success: true,
        data: {
          id: order.id,
          orderNumber: order.orderNumber,
          planName: order.planName,
          amount: order.amount,
          currency: order.currency,
          status: order.status,
          expiresAt: order.expiresAt,
          paidAt: order.paidAt,
          createdAt: order.createdAt,
          isExpired:
            order.status === "PENDING" &&
            order.expiresAt <= now,
          payment: order.payments[0] ?? null,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve billing order status:", error);

    return NextResponse.json(
      {
        success: false,
        error: "ไม่สามารถตรวจสอบสถานะคำสั่งซื้อได้",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
