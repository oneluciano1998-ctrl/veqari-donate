CREATE TABLE "billing_document_templates" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "activeVersionId" TEXT,
  "createdByUserId" TEXT NOT NULL,
  "updatedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "billing_document_templates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "billing_document_templates_key_key" ON "billing_document_templates"("key");
CREATE TABLE "billing_document_template_versions" (
  "id" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "layout" JSONB NOT NULL,
  "changeReason" TEXT,
  "createdByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_document_template_versions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "billing_document_template_versions_templateId_version_key" ON "billing_document_template_versions"("templateId", "version");
CREATE INDEX "billing_document_template_versions_templateId_createdAt_idx" ON "billing_document_template_versions"("templateId", "createdAt");
ALTER TABLE "billing_document_template_versions" ADD CONSTRAINT "billing_document_template_versions_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "billing_document_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
