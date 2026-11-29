import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { getBillingReceiptAssetDirectory } from "@/lib/billing-receipt-assets";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 4096;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { success: false, error },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

function readPngDimensions(
  buffer: Buffer,
): { width: number; height: number } | null {
  if (
    buffer.length < 45 ||
    !buffer
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    buffer.toString("ascii", 12, 16) !== "IHDR"
  ) {
    return null;
  }

  const dimensions = {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };

  let offset = 8;
  let hasImageData = false;
  let hasEnd = false;

  while (offset + 12 <= buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkEnd = offset + 12 + chunkLength;

    if (chunkEnd > buffer.length) return null;

    const chunkType = buffer.toString(
      "ascii",
      offset + 4,
      offset + 8,
    );

    if (offset === 8 && (chunkType !== "IHDR" || chunkLength !== 13)) {
      return null;
    }

    if (chunkType === "IDAT") {
      hasImageData = true;
    }

    if (chunkType === "IEND") {
      if (chunkLength !== 0 || chunkEnd !== buffer.length) {
        return null;
      }

      hasEnd = true;
      break;
    }

    offset = chunkEnd;
  }

  return hasImageData && hasEnd ? dimensions : null;
}

function readJpegDimensions(
  buffer: Buffer,
): { width: number; height: number } | null {
  if (
    buffer.length < 4 ||
    buffer[0] !== 0xff ||
    buffer[1] !== 0xd8 ||
    buffer[buffer.length - 2] !== 0xff ||
    buffer[buffer.length - 1] !== 0xd9
  ) {
    return null;
  }

  let offset = 2;

  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) return null;

    const marker = buffer[offset + 1];
    offset += 2;

    if (marker === 0xd9 || marker === 0xda) break;

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (offset + 2 > buffer.length) return null;

    const segmentLength = buffer.readUInt16BE(offset);

    if (
      segmentLength < 2 ||
      offset + segmentLength > buffer.length
    ) {
      return null;
    }

    if (
      [
        0xc0, 0xc1, 0xc2, 0xc3,
        0xc5, 0xc6, 0xc7,
        0xc9, 0xca, 0xcb,
        0xcd, 0xce, 0xcf,
      ].includes(marker)
    ) {
      if (segmentLength < 7) return null;

      return {
        height: buffer.readUInt16BE(offset + 3),
        width: buffer.readUInt16BE(offset + 5),
      };
    }

    offset += segmentLength;
  }

  return null;
}

export async function POST(request: Request) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "company.billing.update",
  );

  if (!principal || principal.role !== "OWNER") {
    return jsonError(
      "เฉพาะ OWNER เท่านั้นที่อัปโหลดไฟล์บริษัทได้",
      403,
    );
  }

  const contentLengthHeader = request.headers.get("content-length");

  if (
    contentLengthHeader !== null &&
    !/^\d+$/.test(contentLengthHeader)
  ) {
    return jsonError("ขนาดคำขอไม่ถูกต้อง", 400);
  }

  const contentLength = Number(contentLengthHeader ?? 0);

  if (contentLength > MAX_FILE_BYTES + 64 * 1024) {
    return jsonError("ไฟล์มีขนาดใหญ่เกิน 4 MB", 413);
  }

  let form: FormData;

  try {
    form = await request.formData();
  } catch {
    return jsonError("ข้อมูลอัปโหลดไม่ถูกต้อง", 400);
  }

  const file = form.get("file");
  const assetType = form.get("assetType");

  if (
    !(file instanceof File) ||
    (assetType !== "logo" && assetType !== "signature")
  ) {
    return jsonError(
      "กรุณาเลือกประเภทและไฟล์ภาพให้ถูกต้อง",
      400,
    );
  }

  if (file.size < 1 || file.size > MAX_FILE_BYTES) {
    return jsonError("ไฟล์ต้องมีขนาดไม่เกิน 4 MB", 413);
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  const png = readPngDimensions(buffer);
  const jpeg = png ? null : readJpegDimensions(buffer);
  const dimensions = png ?? jpeg;

  if (
    !dimensions ||
    dimensions.width < 1 ||
    dimensions.height < 1 ||
    dimensions.width > MAX_IMAGE_DIMENSION ||
    dimensions.height > MAX_IMAGE_DIMENSION
  ) {
    return jsonError(
      "รองรับเฉพาะภาพ PNG หรือ JPEG ที่มีขนาดไม่เกิน 4096 × 4096 พิกเซล",
      415,
    );
  }

  const extension = png ? "png" : "jpg";
  const fileName = `${randomUUID()}.${extension}`;
  const directory = getBillingReceiptAssetDirectory();

  try {
    await mkdir(directory, { recursive: true });

    await writeFile(
      join(/* turbopackIgnore: true */ directory, fileName),
      buffer,
      {
        flag: "wx",
        mode: 0o644,
      },
    );
  } catch (error) {
    console.error("Company receipt asset upload failed.", error);

    return jsonError(
      "ไม่สามารถจัดเก็บไฟล์ภาพได้",
      500,
    );
  }

  return NextResponse.json(
    {
      success: true,
      data: {
        assetType,
        url: `/api/admin/billing/company/assets/${fileName}`,
        width: dimensions.width,
        height: dimensions.height,
        size: buffer.length,
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
