import type { Metadata } from "next";
import { Inter } from "next/font/google";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PasalAI — Pahami Setiap Dokumen, Verifikasi Setiap Jawaban",
  description:
    "Platform intelijen regulasi, SOP, dan dokumen PDF berbasis AI terverifikasi untuk individu dan organisasi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-screen bg-white font-sans text-brand-navy antialiased">
        {children}
      </body>
    </html>
  );
}
