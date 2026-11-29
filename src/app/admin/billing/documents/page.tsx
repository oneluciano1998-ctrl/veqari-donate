import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";
import BillingDocumentAdmin from "./billing-document-admin";

export const dynamic = "force-dynamic";

export default async function BillingDocumentAdminPage() {
  const requestHeaders = await headers();
  const principal = await getAuthorizationPrincipal(requestHeaders);

  if (
    !principal ||
    (principal.role !== "OWNER" && principal.role !== "ADMIN") ||
    !hasPermission(principal.role, "documents.read")
  ) {
    redirect("/dashboard");
  }

  const canManageDocuments = hasPermission(
    principal.role,
    "documents.manage",
  );
  const canReadCompanyTransactions = hasPermission(
    principal.role,
    "company.billing.read",
  );

  return (
    <>
      {canReadCompanyTransactions ? (
        <div
          style={{
            maxWidth: 1180,
            margin: "0 auto",
            padding: "0 24px 16px",
          }}
        >
          <Link
            href="/admin/billing/company-transactions"
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: "10px 14px",
              border: "1px solid var(--border, #334155)",
              borderRadius: 10,
              color: "inherit",
              textDecoration: "none",
              fontSize: 14,
            }}
          >
            รายงานธุรกรรมบริษัท
          </Link>
        </div>
      ) : null}
      <BillingDocumentAdmin
        canEditCompany={principal.role === "OWNER"}
        canManageDocuments={canManageDocuments}
      />
    </>
  );
}
