-- VEQARI Donate
-- Donation Page Settings
-- Creates one donation page setting per user.

CREATE TABLE "donation_page_settings" (
"id" TEXT NOT NULL,
"userId" TEXT NOT NULL,
"slug" TEXT NOT NULL,
"displayName" TEXT NOT NULL DEFAULT 'VEQARI Creator',
"welcomeMessage" TEXT NOT NULL DEFAULT 'ขอบคุณที่สนับสนุนและเป็นส่วนหนึ่งของการเดินทางครั้งนี้ 💙',
"presetId" TEXT NOT NULL DEFAULT 'neon',
"minimumAmount" INTEGER NOT NULL DEFAULT 20,
"showMessage" BOOLEAN NOT NULL DEFAULT true,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"updatedAt" TIMESTAMP(3) NOT NULL,

CONSTRAINT "donation_page_settings_pkey"
    PRIMARY KEY ("id"),

CONSTRAINT "donation_page_settings_minimumAmount_check"
    CHECK ("minimumAmount" >= 1 AND "minimumAmount" <= 100000)

);

CREATE UNIQUE INDEX "donation_page_settings_userId_key"
ON "donation_page_settings"("userId");

CREATE UNIQUE INDEX "donation_page_settings_slug_key"
ON "donation_page_settings"("slug");

ALTER TABLE "donation_page_settings"
ADD CONSTRAINT "donation_page_settings_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "user"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;