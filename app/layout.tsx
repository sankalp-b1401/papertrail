import type { Metadata } from "next";
import { Google_Sans_Flex } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const font = Google_Sans_Flex({ subsets: ["latin"], axes: ["wdth"], variable: "--font-text", display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  title: "PaperTrail",
  description: "Order tracking for official documents",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
