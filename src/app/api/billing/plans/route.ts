
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const plans = await prisma.plan.findMany({
      where: {
        isActive: true,
        productType: "SUBSCRIPTION",
      },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        price: true,
        currency: true,
        interval: true,
        features: true,
        productType: true,
        monthlyQuota: true,
        durationMonths: true,
      },
      orderBy: [
        {
          price: "asc",
        },
        {
          name: "asc",
        },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        data: plans,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Failed to retrieve billing plans:", error);

    return NextResponse.json(
      {
        success: false,
        message: "ไม่สามารถโหลดข้อมูลแพ็กเกจได้ในขณะนี้",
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
