import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const plans = await prisma.plan.findMany({
      where: {
        isActive: true,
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
      },
      orderBy: [
        { price: "asc" },
        { name: "asc" },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        data: plans,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve billing plans:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve billing plans.",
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