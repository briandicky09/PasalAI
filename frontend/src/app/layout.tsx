import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";

import { AppMotionProvider } from "@/components/providers/motion-provider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PasalAI — Understand Every Document. Verify Every Answer.",
    template: "%s | PasalAI",
  },
  description:
    "Platform intelijen regulasi, SOP, kebijakan internal, dan dokumen PDF berbasis AI terverifikasi dengan sitasi halaman dan abstensi jujur.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${newsreader.variable}`}>
      <body className="min-h-screen bg-white font-sans text-brand-ink antialiased">
        <AppMotionProvider>{children}</AppMotionProvider>
      </body>
    </html>
  );
}
