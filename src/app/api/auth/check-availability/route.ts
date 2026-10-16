
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type AvailabilityField = "username" | "displayName" | "email";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_VALUE_LENGTH = 254;
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;

const requestCounts = new Map<string, { count: number; resetAt: number }>();

function rateLimit(key: string): boolean {
  const now = Date.now();
  const current = requestCounts.get(key);

  if (!current || now >= current.resetAt) {
    requestCounts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (current.count >= MAX_REQUESTS) return false;

  current.count += 1;
  return true;
}

export async function GET(request: NextRequest) {
  const field = request.nextUrl.searchParams.get("field");
  const rawValue = request.nextUrl.searchParams.get("value");

  if (
    !field ||
    !["username", "displayName", "email"].includes(field) ||
    rawValue === null
  ) {
    return NextResponse.json(
      { ok: false, message: "ข้อมูลสำหรับตรวจสอบไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const normalizedValue = rawValue.trim();

  if (!normalizedValue) {
    return NextResponse.json(
      { ok: false, message: "กรุณากรอกข้อมูลก่อนตรวจสอบ" },
      { status: 400 }
    );
  }

  if (normalizedValue.length > MAX_VALUE_LENGTH) {
    return NextResponse.json(
      { ok: false, message: "ข้อมูลยาวเกินกำหนด" },
      { status: 400 }
    );
  }

  const type = field as AvailabilityField;

  if (type === "username" && !USERNAME_PATTERN.test(normalizedValue)) {
    return NextResponse.json({
      ok: true,
      available: false,
      code: "INVALID_USERNAME",
      message: "Username ต้องมี 3–24 ตัวอักษร ใช้ภาษาอังกฤษ ตัวเลข หรือ _",
    });
  }

  if (type === "displayName" && normalizedValue.length > 60) {
    return NextResponse.json({
      ok: true,
      available: false,
      code: "INVALID_DISPLAY_NAME",
      message: "Display Name ต้องไม่เกิน 60 ตัวอักษร",
    });
  }

  if (type === "email" && !EMAIL_PATTERN.test(normalizedValue)) {
    return NextResponse.json({
      ok: true,
      available: false,
      code: "INVALID_EMAIL",
      message: "รูปแบบอีเมลไม่ถูกต้อง",
    });
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIp = forwardedFor?.split(",")[0]?.trim() || "unknown";

  if (!rateLimit(clientIp)) {
    return NextResponse.json(
      {
        ok: false,
        code: "RATE_LIMITED",
        message: "มีการตรวจสอบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่",
      },
      {
        status: 429,
        headers: { "Retry-After": "60" },
      }
    );
  }

  try {
    let exists = false;

    if (type === "username") {
      exists = Boolean(
        await prisma.user.findFirst({
          where: {
            username: {
              equals: normalizedValue,
              mode: "insensitive",
            },
          },
          select: { id: true },
        })
      );
    } else if (type === "displayName") {
      exists = Boolean(
        await prisma.user.findFirst({
          where: {
            displayUsername: {
              equals: normalizedValue,
              mode: "insensitive",
            },
          },
          select: { id: true },
        })
      );
    } else {
      exists = Boolean(
        await prisma.user.findFirst({
          where: {
            email: {
              equals: normalizedValue,
              mode: "insensitive",
            },
          },
          select: { id: true },
        })
      );
    }

    return NextResponse.json({
      ok: true,
      available: !exists,
      code: exists ? "ALREADY_TAKEN" : "AVAILABLE",
      message: exists
        ? "ข้อมูลนี้มีผู้ใช้งานแล้ว"
        : "สามารถใช้ข้อมูลนี้ได้",
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "CHECK_FAILED",
        message: "ตรวจสอบข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
      },
      { status: 500 }
    );
  }
}
