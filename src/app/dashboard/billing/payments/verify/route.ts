import { POST as verifyPayment } from "../../../../api/billing/payments/verify/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return verifyPayment(request);
}
