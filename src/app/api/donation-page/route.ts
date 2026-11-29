
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_WELCOME =
  "ขอบคุณที่สนับสนุนและเป็นส่วนหนึ่งของการเดินทางครั้งนี้ 💙";

const ALLOWED_PRESETS = new Set(["neon", "cyber", "violet"]);

const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "dashboard",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify-email",
  "pricing",
  "about",
  "contact",
  "terms",
  "privacy",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function getAuthenticatedUserId(): Promise<string | null> {
  const principal = await getAuthorizationPrincipal(await headers());
  return principal?.userId ?? null;
}

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();

    if (!userId) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนใช้งาน", 401);
    }

    const settings = await prisma.donationPageSetting.findUnique({
      where: { userId },
      select: {
        slug: true,
        displayName: true,
        welcomeMessage: true,
        presetId: true,
        minimumAmount: true,
        showMessage: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json(
      { settings },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET /api/donation-page failed:", error);

    return jsonError(
      "ไม่สามารถโหลดการตั้งค่าหน้าโดเนทได้",
      500,
    );
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await getAuthenticatedUserId();

    if (!userId) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนใช้งาน", 401);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("ข้อมูลที่ส่งมาไม่ใช่ JSON ที่ถูกต้อง", 400);
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    const data = body as Record<string, unknown>;

    const displayName =
      typeof data.displayName === "string"
        ? data.displayName.trim()
        : "";

    const welcomeMessage =
      typeof data.welcomeMessage === "string"
        ? data.welcomeMessage
        : DEFAULT_WELCOME;

    const slug =
      typeof data.slug === "string"
        ? data.slug.trim().toLowerCase()
        : "";

    const presetId =
      typeof data.presetId === "string"
        ? data.presetId
        : "neon";

    const minimumAmount = data.minimumAmount;
    const showMessage = data.showMessage;

    if (!displayName || displayName.length > 60) {
      return jsonError(
        "ชื่อที่แสดงต้องมีความยาว 1–60 ตัวอักษร",
        400,
      );
    }

    if (welcomeMessage.length > 240) {
      return jsonError(
        "ข้อความต้อนรับต้องไม่เกิน 240 ตัวอักษร",
        400,
      );
    }

    if (
      !/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)
    ) {
      return jsonError(
        "Slug ต้องมี 1–40 ตัวอักษร ใช้ a-z, 0-9 และขีดกลาง โดยห้ามขึ้นต้นหรือลงท้ายด้วยขีดกลาง",
        400,
      );
    }

    if (RESERVED_SLUGS.has(slug)) {
      return jsonError(
        "Slug นี้สงวนไว้สำหรับเส้นทางของระบบ กรุณาเลือกชื่ออื่น",
        400,
      );
    }

    if (!ALLOWED_PRESETS.has(presetId)) {
      return jsonError("ธีมที่เลือกไม่ถูกต้อง", 400);
    }

    if (
      typeof minimumAmount !== "number" ||
      !Number.isInteger(minimumAmount) ||
      minimumAmount < 1 ||
      minimumAmount > 100000
    ) {
      return jsonError(
        "ยอดโดเนทขั้นต่ำต้องเป็นจำนวนเต็มระหว่าง 1–100,000 บาท",
        400,
      );
    }

    if (typeof showMessage !== "boolean") {
      return jsonError(
        "ค่าการแสดงข้อความไม่ถูกต้อง",
        400,
      );
    }

    const existingSlug =
      await prisma.donationPageSetting.findUnique({
        where: { slug },
        select: { userId: true },
      });

    if (existingSlug && existingSlug.userId !== userId) {
      return jsonError(
        "ลิงก์นี้ถูกใช้งานแล้ว กรุณาเลือก Slug อื่น",
        409,
      );
    }

    const settings = await prisma.donationPageSetting.upsert({
      where: { userId },
      create: {
        userId,
        slug,
        displayName,
        welcomeMessage,
        presetId,
        minimumAmount,
        showMessage,
      },
      update: {
        slug,
        displayName,
        welcomeMessage,
        presetId,
        minimumAmount,
        showMessage,
      },
      select: {
        slug: true,
        displayName: true,
        welcomeMessage: true,
        presetId: true,
        minimumAmount: true,
        showMessage: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json(
      { settings },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "ลิงก์นี้ถูกใช้งานแล้ว กรุณาเลือก Slug อื่น",
        409,
      );
    }

    console.error("PUT /api/donation-page failed:", error);

    return jsonError(
      "ไม่สามารถบันทึกการตั้งค่าหน้าโดเนทได้",
      500,
    );
  }
}
