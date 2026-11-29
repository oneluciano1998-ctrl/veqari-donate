import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  NO_STORE_HEADERS,
  PUBLIC_CREATOR_FILTER,
  isValidUsername,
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

async function findEligibleCreator(username: string) {
  return prisma.user.findFirst({
    where: {
      AND: [
        PUBLIC_CREATOR_FILTER,
        { username: { equals: username, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });
}

function isDuplicateFollow(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }

  const target = error.meta?.target;
  const fields = Array.isArray(target) ? target.join(" ") : String(target);
  return fields.includes("followerId") && fields.includes("creatorId");
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { username } = await context.params;

    if (!isValidUsername(username)) {
      return jsonError("Username ไม่ถูกต้อง", 400);
    }

    const creator = await findEligibleCreator(username);
    if (!creator) return jsonError("ไม่พบครีเอเตอร์", 404);

    const [followersCount, followingCount, session] = await Promise.all([
      prisma.follow.count({
        where: {
          creatorId: creator.id,
          followerId: { not: creator.id },
          follower: {
            accountStatus: "ACTIVE",
            emailVerified: true,
          },
        },
      }),
      prisma.follow.count({
        where: {
          followerId: creator.id,
          creatorId: { not: creator.id },
          creator: PUBLIC_CREATOR_FILTER,
        },
      }),
      auth.api.getSession({ headers: await headers() }),
    ]);

    const responseData: {
      followersCount: number;
      followingCount: number;
      isFollowing?: boolean;
    } = { followersCount, followingCount };

    if (session?.user?.id) {
      responseData.isFollowing = Boolean(
        await prisma.follow.findUnique({
          where: {
            followerId_creatorId: {
              followerId: session.user.id,
              creatorId: creator.id,
            },
          },
          select: { id: true },
        }),
      );
    }

    return NextResponse.json(
      { success: true, data: responseData },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("GET /api/creators/[username]/follow failed:", error);
    return jsonError("ไม่สามารถโหลดสถานะการติดตามได้", 500);
  }
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const followerId = session?.user?.id;

    if (!followerId) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนติดตามครีเอเตอร์", 401);
    }

    const { username } = await context.params;
    if (!isValidUsername(username)) {
      return jsonError("Username ไม่ถูกต้อง", 400);
    }

    const creator = await findEligibleCreator(username);
    if (!creator) return jsonError("ไม่พบครีเอเตอร์", 404);
    if (followerId === creator.id) {
      return jsonError("ไม่สามารถติดตามบัญชีของตัวเองได้", 400);
    }

    try {
      await prisma.follow.create({
        data: { followerId, creatorId: creator.id },
        select: { id: true },
      });

      return NextResponse.json(
        { success: true, data: { following: true, created: true } },
        { status: 201, headers: NO_STORE_HEADERS },
      );
    } catch (error) {
      if (isDuplicateFollow(error)) {
        return NextResponse.json(
          { success: true, data: { following: true, created: false } },
          { headers: NO_STORE_HEADERS },
        );
      }

      throw error;
    }
  } catch (error) {
    console.error("POST /api/creators/[username]/follow failed:", error);
    return jsonError("ไม่สามารถติดตามครีเอเตอร์ได้", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const followerId = session?.user?.id;

    if (!followerId) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนยกเลิกการติดตาม", 401);
    }

    const { username } = await context.params;
    if (!isValidUsername(username)) {
      return jsonError("Username ไม่ถูกต้อง", 400);
    }

    const creator = await prisma.user.findFirst({
      where: {
        username: { equals: username, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (!creator) return jsonError("ไม่พบครีเอเตอร์", 404);

    const result = await prisma.follow.deleteMany({
      where: {
        followerId,
        creatorId: creator.id,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: { following: false, removed: result.count > 0 },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("DELETE /api/creators/[username]/follow failed:", error);
    return jsonError("ไม่สามารถยกเลิกการติดตามได้", 500);
  }
}
