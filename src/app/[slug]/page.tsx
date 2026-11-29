import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import DonationPublicAvatar from "./donation-public-avatar";
import "./donation-public.css";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRESET_STYLES = {
  neon: {
    label: "Neon Night",
    accent: "#5c8dff",
    background: "#0a1028",
  },
  cyber: {
    label: "Cyber Cyan",
    accent: "#29dcff",
    background: "#071a2a",
  },
  violet: {
    label: "Violet Dream",
    accent: "#b17cff",
    background: "#170d2b",
  },
} as const;

type PresetId = keyof typeof PRESET_STYLES;

type DonationPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function PublicDonationPage({
  params,
}: DonationPageProps) {
  const { slug } = await params;

  const settings = await prisma.donationPageSetting.findUnique({
    where: {
      slug: slug.toLowerCase(),
    },
    select: {
      slug: true,
      displayName: true,
      welcomeMessage: true,
      presetId: true,
      minimumAmount: true,
      showMessage: true,
      user: {
        select: {
          id: true,
          image: true,
        },
      },
    },
  });

  if (!settings) {
    notFound();
  }

  const presetId: PresetId = Object.hasOwn(
    PRESET_STYLES,
    settings.presetId,
  )
    ? (settings.presetId as PresetId)
    : "neon";

  const preset = PRESET_STYLES[presetId];
  const fallbackText =
    settings.displayName.trim().charAt(0).toUpperCase() || "V";

  return (
    <main
      className="donation-public"
      style={
        {
          "--donation-accent": preset.accent,
          "--donation-background": preset.background,
        } as React.CSSProperties
      }
    >
      <div className="donation-public-glow" />

      <header className="donation-public-header">
        <Link
          className="donation-public-brand"
          href="/"
          aria-label="VEQARI Donate"
        >
          <span className="donation-public-brand-mark">V</span>
          <span>VEQARI DONATE</span>
        </Link>

        <span className="donation-public-badge">
          CREATOR SUPPORT
        </span>
      </header>

      <section className="donation-public-content">
        <div className="donation-public-avatar">
          <DonationPublicAvatar
            userId={settings.user.id}
            initialImage={settings.user.image}
            fallbackText={fallbackText}
          />
        </div>

        <p className="donation-public-eyebrow">
          SUPPORT YOUR FAVORITE CREATOR
        </p>

        <h1 className="donation-public-name">
          {settings.displayName}
        </h1>

        <p className="donation-public-welcome">
          {settings.welcomeMessage}
        </p>

        <section
          className="donation-public-form"
          aria-labelledby="donation-public-form-title"
        >
          <div className="donation-public-form-heading">
            <h2 id="donation-public-form-title">
              สนับสนุนครีเอเตอร์
            </h2>
            <span className="donation-public-theme">
              {preset.label}
            </span>
          </div>

          <div className="donation-public-amount-label">
            จำนวนเงินสนับสนุนขั้นต่ำ
          </div>

          <div className="donation-public-minimum">
            <span>฿</span>
            {settings.minimumAmount.toLocaleString("th-TH")}
          </div>

          <p className="donation-public-notice">
            หน้านี้อยู่ระหว่างการพัฒนา ยังไม่เปิดรับชำระเงินจริง
          </p>

          {settings.showMessage ? (
            <div className="donation-public-message-preview">
              <span>ข้อความถึงครีเอเตอร์</span>
              <p>
                ช่องข้อความจะพร้อมใช้งานเมื่อเปิดระบบรับโดเนท
              </p>
            </div>
          ) : null}

          <button
            className="donation-public-submit"
            type="button"
            disabled
          >
            ระบบรับโดเนทยังไม่เปิดใช้งาน
          </button>
        </section>

        <p className="donation-public-slug">
          veqari.com/{settings.slug}
        </p>
      </section>

      <footer className="donation-public-footer">
        <span>POWERED BY VEQARI DONATE</span>
        <span>CREATED FOR STREAMERS</span>
      </footer>
    </main>
  );
}
