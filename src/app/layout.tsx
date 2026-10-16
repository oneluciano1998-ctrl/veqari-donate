
import type { Metadata } from "next";
import "./globals.css";
import { PopupProvider } from "@/components/popup-provider";

export const metadata: Metadata = {
  title: "VEQARI Donate — Creator Support Platform",
  description:
    "แพลตฟอร์มรับโดเนทสำหรับสตรีมเมอร์ โดย LUMINA TECHNOLOGIES CO., LTD.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body>
        <PopupProvider>{children}</PopupProvider>
      </body>
    </html>
  );
}
