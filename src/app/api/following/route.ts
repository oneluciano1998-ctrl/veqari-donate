import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  CREATOR_PUBLIC_SELECT,
  NO_STORE_HEADERS,
  PUBLIC_CREATOR_FILTER,
  makePagination,
  parseFollowPagination,
} from "@/lib/follow";

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user?.id) {
      return jsonError("กรุณาเข้าสู่ระบบเพื่อดูรายชื่อที่กำลังติดตาม", 401);
    }

    const pagination = parseFollowPagination(
      new URL(request.url).searchParams,
    );
    if (!pagination) {
      return jsonError("พารามิเตอร์การแบ่งหน้าไม่ถูกต้อง", 400);
    }

    const where = {
      followerId: session.user.id,
      creatorId: { not: session.user.id },
      creator: PUBLIC_CREATOR_FILTER,
    };

    const [total, follows] = await Promise.all([
      prisma.follow.count({ where }),
      prisma.follow.findMany({
        where,
        select: {
          creator: { select: CREATOR_PUBLIC_SELECT },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: pagination.skip,
        take: pagination.pageSize,
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: follows.map(({ creator }) => ({
          id: creator.id,
          name: creator.name,
          username: creator.username,
          displayUsername: creator.displayUsername,
          image: creator.image,
          donationPage: creator.donationPageSetting,
        })),
        pagination: makePagination(
          pagination.page,
          pagination.pageSize,
          total,
        ),
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("GET /api/following failed:", error);
    return jsonError("ไม่สามารถโหลดรายชื่อที่กำลังติดตามได้", 500);
  }
}
