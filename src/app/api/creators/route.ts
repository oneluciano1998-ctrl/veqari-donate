import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 48;
const MAX_PAGE = 10_000;
const MAX_QUERY_LENGTH = 80;
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const ALLOWED_PARAMETERS = new Set([
  "page",
  "pageSize",
  "q",
  "username",
  "displayName",
  "slug",
]);

type SearchField = "q" | "username" | "displayName" | "slug";

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

function parsePositiveInteger(value: string | null, fallback: number) {
  if (value === null) return fallback;
  if (!/^[1-9]\d*$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function buildWhere(
  field: SearchField | null,
  value: string | null,
): Prisma.UserWhereInput {
  const eligibility: Prisma.UserWhereInput = {
    role: "CREATOR",
    accountStatus: "ACTIVE",
    emailVerified: true,
  };

  if (field === null || value === null) return eligibility;

  const stringFilter = {
    contains: value,
    mode: "insensitive" as const,
  };

  let search: Prisma.UserWhereInput;

  if (field === "username") {
    search = { username: stringFilter };
  } else if (field === "displayName") {
    search = {
      OR: [
        { name: stringFilter },
        { displayUsername: stringFilter },
        {
          donationPageSetting: {
            is: { displayName: stringFilter },
          },
        },
      ],
    };
  } else if (field === "slug") {
    search = {
      donationPageSetting: {
        is: { slug: { equals: value, mode: "insensitive" } },
      },
    };
  } else {
    search = {
      OR: [
        { name: stringFilter },
        { username: stringFilter },
        { displayUsername: stringFilter },
        {
          donationPageSetting: {
            is: { displayName: stringFilter },
          },
        },
        {
          donationPageSetting: {
            is: { slug: stringFilter },
          },
        },
      ],
    };
  }

  return { AND: [eligibility, search] };
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  for (const key of params.keys()) {
    if (!ALLOWED_PARAMETERS.has(key)) {
      return jsonError("พารามิเตอร์การค้นหาไม่ถูกต้อง", 400);
    }

    if (params.getAll(key).length !== 1) {
      return jsonError("พารามิเตอร์ซ้ำกัน", 400);
    }
  }

  const page = parsePositiveInteger(params.get("page"), 1);
  const pageSize = parsePositiveInteger(
    params.get("pageSize"),
    DEFAULT_PAGE_SIZE,
  );

  if (page === null || page > MAX_PAGE) {
    return jsonError("หมายเลขหน้าไม่ถูกต้อง", 400);
  }

  if (pageSize === null || pageSize > MAX_PAGE_SIZE) {
    return jsonError("จำนวนรายการต่อหน้าไม่ถูกต้อง", 400);
  }

  const searchFields: SearchField[] = [
    "q",
    "username",
    "displayName",
    "slug",
  ];
  const providedFields = searchFields.filter((field) => params.has(field));

  if (providedFields.length > 1) {
    return jsonError("เลือกประเภทการค้นหาได้ครั้งละหนึ่งแบบ", 400);
  }

  const field = providedFields[0] ?? null;
  const rawValue = field === null ? null : params.get(field);
  const trimmedValue = rawValue?.trim() ?? null;

  if (field !== null && !trimmedValue) {
    return jsonError("กรุณาระบุคำค้นหา", 400);
  }

  if (trimmedValue && trimmedValue.length > MAX_QUERY_LENGTH) {
    return jsonError("คำค้นหายาวเกินกำหนด", 400);
  }

  const normalizedValue =
    field === "slug" ? trimmedValue?.toLowerCase() ?? null : trimmedValue;

  if (
    field === "slug" &&
    normalizedValue !== null &&
    !SLUG_PATTERN.test(normalizedValue)
  ) {
    return jsonError("รูปแบบ Slug ไม่ถูกต้อง", 400);
  }

  const where = buildWhere(field, normalizedValue);
  const skip = (page - 1) * pageSize;

  try {
    const [total, creators] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          username: true,
          displayUsername: true,
          image: true,
          donationPageSetting: {
            select: {
              displayName: true,
              slug: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip,
        take: pageSize,
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: creators.map((creator) => ({
          id: creator.id,
          name: creator.name,
          username: creator.username,
          displayUsername: creator.displayUsername,
          image: creator.image,
          donationPage: creator.donationPageSetting,
        })),
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("GET /api/creators failed:", error);
    return jsonError("ไม่สามารถโหลดรายชื่อครีเอเตอร์ได้", 500);
  }
}
