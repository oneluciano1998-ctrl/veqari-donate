import type { Metadata } from "next";
import { Noto_Sans_Thai, Noto_Serif_Thai } from "next/font/google";
import "./globals.css";
import { PopupProvider } from "@/components/popup-provider";

const notoSansThai = Noto_Sans_Thai({
subsets: ["thai", "latin"],
weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
variable: "--font-noto-sans-thai",
display: "swap",
});

const notoSerifThai = Noto_Serif_Thai({
subsets: ["thai", "latin"],
weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
variable: "--font-noto-serif-thai",
display: "swap",
});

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
<body className={`${notoSansThai.variable} ${notoSerifThai.variable}`}>
<PopupProvider>{children}</PopupProvider>
</body>
</html>
);
}