import { GET as getOrders, POST as createOrder } from "../../../api/billing/orders/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getOrders();
}

export async function POST(request: Request) {
  return createOrder(request);
}
