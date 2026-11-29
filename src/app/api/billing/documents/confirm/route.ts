import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { parseBillingDocumentInput } from "@/lib/billing-document-input";
import { ensureBillingDocumentForPaidOrder } from "@/lib/billing-documents";
import { queueAndProcessBillingDocumentEmails } from "@/lib/billing-email-delivery";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function GET(request: Request) {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) return jsonError("กรุณาเข้าสู่ระบบอีกครั้ง", 401);

    const orderId = new URL(request.url).searchParams.get("orderId")?.trim();
    if (!orderId || orderId.length > 100) {
      return jsonError("กรุณาระบุคำสั่งซื้อ", 400);
    }

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: principal.userId,
        status: "PAID",
        productType: { in: ["SUBSCRIPTION", "QUOTA_PACK"] },
      },
      select: {
        id: true,
        orderNumber: true,
        planName: true,
        amount: true,
        currency: true,
        paidAt: true,
        billingDocumentRequest: {
          select: {
            documentType: true,
            buyerType: true,
            buyerName: true,
            buyerEmail: true,
            buyerAddress: true,
            taxId: true,
            branchCode: true,
            confirmedAt: true,
            status: true,
          },
        },
        billingDocuments: {
          orderBy: { revision: "desc" },
          take: 1,
          select: { id: true, status: true, documentNumber: true, revision: true },
        },
      },
    });

    if (!order?.billingDocumentRequest) {
      return jsonError("ไม่พบคำขอใบเสร็จสำหรับคำสั่งซื้อนี้", 404);
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          order: {
            id: order.id,
            orderNumber: order.orderNumber,
            planName: order.planName,
            amount: order.amount,
            currency: order.currency,
            paidAt: order.paidAt,
          },
          documentRequest: order.billingDocumentRequest,
          latestDocument: order.billingDocuments[0] ?? null,
        },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("Failed to load customer billing confirmation details:", error);
    return jsonError("ไม่สามารถดึงข้อมูลสำหรับยืนยันใบเสร็จได้", 500);
  }
}

export async function POST(request: Request) {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) return jsonError("กรุณาเข้าสู่ระบบอีกครั้ง", 401);

    const body: unknown = await request.json().catch(() => null);
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      typeof (body as Record<string, unknown>).orderId !== "string"
    ) {
      return jsonError("ข้อมูลยืนยันใบเสร็จไม่ถูกต้อง", 400);
    }

    const input = body as Record<string, unknown>;
    const orderId = (input.orderId as string).trim();
    if (!orderId || orderId.length > 100) {
      return jsonError("รหัสคำสั่งซื้อไม่ถูกต้อง", 400);
    }

    const parsed = parseBillingDocumentInput(input.document);
    if (!parsed.success) return jsonError(parsed.message, 400);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: principal.userId,
        status: "PAID",
        productType: { in: ["SUBSCRIPTION", "QUOTA_PACK"] },
      },
      select: {
        id: true,
        billingDocumentRequest: {
          select: {
            confirmedAt: true,
            documentType: true,
            buyerType: true,
            buyerName: true,
            buyerEmail: true,
            buyerAddress: true,
            taxId: true,
            branchCode: true,
          },
        },
      },
    });

    if (!order?.billingDocumentRequest) {
      return jsonError("ไม่พบคำขอใบเสร็จสำหรับคำสั่งซื้อนี้ หรือคำสั่งซื้อยังไม่ชำระเงิน", 404);
    }

    const existingRequest = order.billingDocumentRequest;
    const alreadyConfirmed = Boolean(existingRequest.confirmedAt);
    if (
      alreadyConfirmed &&
      (existingRequest.documentType !== parsed.data.documentType ||
        existingRequest.buyerType !== parsed.data.buyerType ||
        existingRequest.buyerName !== parsed.data.buyerName ||
        existingRequest.buyerEmail !== parsed.data.buyerEmail ||
        existingRequest.buyerAddress !== parsed.data.buyerAddress ||
        existingRequest.taxId !== parsed.data.taxId ||
        existingRequest.branchCode !== parsed.data.branchCode)
    ) {
      return jsonError("ข้อมูลใบเสร็จได้รับการยืนยันแล้ว หากต้องการแก้ไขกรุณาติดต่อผู้ดูแลระบบ", 409);
    }

    const confirmedAt = existingRequest.confirmedAt ?? new Date();
    if (!alreadyConfirmed) {
      const saved = await prisma.billingDocumentRequest.updateMany({
        where: {
          orderId: order.id,
          userId: principal.userId,
          confirmedAt: null,
          documentType: "RECEIPT",
        },
        data: {
          documentType: parsed.data.documentType,
          buyerType: parsed.data.buyerType,
          buyerName: parsed.data.buyerName,
          buyerEmail: parsed.data.buyerEmail,
          buyerAddress: parsed.data.buyerAddress,
          taxId: parsed.data.taxId,
          branchCode: parsed.data.branchCode,
          confirmedAt,
          status: "REQUESTED",
        },
      });

      if (saved.count !== 1) {
        return jsonError("ข้อมูลใบเสร็จมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่", 409);
      }
    }

    const document = await ensureBillingDocumentForPaidOrder(order.id, confirmedAt);
    if (!document) {
      return jsonError("ไม่สามารถเริ่มออกใบเสร็จได้ กรุณาติดต่อผู้ดูแลระบบ", 409);
    }

    let emailDelivery: Awaited<
      ReturnType<typeof queueAndProcessBillingDocumentEmails>
    > | null = null;
    if (document.status === "ISSUED") {
      try {
        emailDelivery = await queueAndProcessBillingDocumentEmails(document.id);
      } catch (emailError) {
        // The issued receipt remains valid; the delivery worker can retry it later.
        console.error("Receipt was issued but email delivery could not be processed:", emailError);
      }
    }

    return NextResponse.json(
      {
        success: true,
        message:
          document.status === "ISSUED"
            ? "ยืนยันข้อมูลและออกใบเสร็จเรียบร้อยแล้ว"
            : "ยืนยันข้อมูลเรียบร้อย ระบบกำลังรอการตรวจสอบการตั้งค่าเพื่อออกใบเสร็จ",
        data: { ...document, confirmedAt, emailDelivery },
      },
      {
        status: document.status === "ISSUED" ? 201 : 202,
        headers: NO_STORE_HEADERS,
      },
    );
  } catch (error) {
    console.error("Failed to confirm customer billing details:", error);
    return jsonError("ไม่สามารถยืนยันข้อมูลใบเสร็จได้ในขณะนี้", 500);
  }
}
