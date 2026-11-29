import { join, resolve } from "node:path";
export function getBillingReceiptAssetDirectory(): string {
  const configuredDirectory = process.env.VEQARI_RECEIPT_ASSET_DIR?.trim();
  return configuredDirectory ? resolve(configuredDirectory) : join(process.cwd(), "data", "branding", "receipts");
}
export function getBillingReceiptAssetPath(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const match = /^\/api\/admin\/billing\/company\/assets\/([a-f0-9-]{36}\.(?:png|jpg))$/.exec(url);
  return match ? join(getBillingReceiptAssetDirectory(), match[1]) : null;
}
