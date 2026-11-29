import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  FOLLOWER_PUBLIC_SELECT,
  NO_STORE_HEADERS,
  PUBLIC_CREATOR_FILTER,
  isValidUsername,
  makePagination,
  parseFollowPagination,
} from "@/lib/follow";

type RouteContext = {
  params: Promise<{ username: string }>;
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user?.id) {
      return jsonError("กรุณาเข้าสู่ระบบเพื่อดูรายชื่อผู้ติดตาม", 401);
    }

    const { username } = await context.params;
    if (!isValidUsername(username)) {
      return jsonError("Username ไม่ถูกต้อง", 400);
    }

    const pagination = parseFollowPagination(
      new URL(request.url).searchParams,
    );
    if (!pagination) {
      return jsonError("พารามิเตอร์การแบ่งหน้าไม่ถูกต้อง", 400);
    }

    const creator = await prisma.user.findFirst({
      where: {
        AND: [
          PUBLIC_CREATOR_FILTER,
          { username: { equals: username, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (!creator) return jsonError("ไม่พบครีเอเตอร์", 404);

    const where = {
      creatorId: creator.id,
      followerId: { not: creator.id },
      follower: {
        accountStatus: "ACTIVE" as const,
        emailVerified: true,
      },
    };

    const [total, follows] = await Promise.all([
      prisma.follow.count({ where }),
      prisma.follow.findMany({
        where,
        select: {
          follower: { select: FOLLOWER_PUBLIC_SELECT },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: pagination.skip,
        take: pagination.pageSize,
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: follows.map(({ follower }) => ({
          id: follower.id,
          name: follower.name,
          username: follower.username,
          displayUsername: follower.displayUsername,
          image: follower.image,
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
    console.error("GET /api/creators/[username]/followers failed:", error);
    return jsonError("ไม่สามารถโหลดรายชื่อผู้ติดตามได้", 500);
  }
}
