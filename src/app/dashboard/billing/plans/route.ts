import { GET as getPlans } from "../../../api/billing/plans/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getPlans();
}
