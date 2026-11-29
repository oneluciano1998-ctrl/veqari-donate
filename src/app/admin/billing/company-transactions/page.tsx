
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";
import CompanyTransactions from "./company-transactions";

export const dynamic = "force-dynamic";

export default async function CompanyTransactionsPage() {
  const principal = await getAuthorizationPrincipal(await headers());

  if (
    !principal ||
    (principal.role !== "OWNER" && principal.role !== "ADMIN") ||
    !hasPermission(principal.role, "company.billing.read")
  ) {
    redirect("/dashboard");
  }

  return <CompanyTransactions />;
}
