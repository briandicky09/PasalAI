import * as React from "react";

import {
  LegalDocumentLayout,
  type LegalSection,
} from "@/components/legal/legal-document-layout";

const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "1. Ruang Lingkup Layanan",
    paragraphs: [
      "PasalAI menyediakan ruang kerja analisis dokumen, peraturan, kebijakan internal, dan SOP berbasis kecerdasan buatan yang berorientasi bukti dan sitasi halaman.",
      "PasalAI dirancang untuk membantu proses pencarian dan pembacaan awal dokumen, dan tidak menggantikan penilaian profesional advokat, konsultan pajak, maupun pejabat kepatuhan resmi.",
    ],
  },
  {
    title: "2. Akun, Ruang Kerja, dan Tanggung Jawab Pengguna",
    paragraphs: [
      "Setiap pengguna bertanggung jawab menjaga kerahasiaan kredensial masuk serta hanya mengunggah dokumen yang sah dimiliki atau diotorisasi oleh organisasinya.",
    ],
    bullets: [
      "Anda tidak diperbolehkan mengunggah dokumen ilegal, melanggar hak cipta, atau berisi instruksi berbahaya yang mencoba memanipulasi sistem AI.",
      "Pemilik dan admin ruang kerja organisasi bertanggung jawab atas undangan anggota dan penetapan peran (Owner, Admin, Member).",
    ],
  },
  {
    title: "3. Kepemilikan Dokumen & Batasan Penggunaan yang Diizinkan",
    paragraphs: [
      "Seluruh dokumen PDF yang Anda unggah beserta hasil analisis tetap berada di bawah hak dan tanggung jawab Anda atau organisasi Anda.",
      "Aktivitas otomasi berlebihan, penyalahgunaan endpoint API, atau percobaan mengakses data ruang kerja lain dapat diblokir secara otomatis maupun administratif.",
    ],
  },
  {
    title: "4. Kontak Pengelola",
    paragraphs: [
      "Pertanyaan mengenai ketentuan layanan atau pelaporan insiden akses dapat dikirimkan kepada pengelola proyek PasalAI melalui repositori resmi di github.com/briandicky09/PasalAI atau kontak dukungan yang tercantum di aplikasi.",
    ],
  },
];

export default function TermsPage(): React.JSX.Element {
  return (
    <LegalDocumentLayout
      eyebrow="Dokumen Kepercayaan"
      title="Ketentuan Layanan PasalAI"
      subtitle="Aturan penggunaan ruang kerja dokumen, batasan tanggung jawab, dan tata kelola akun organisasi pada platform PasalAI."
      lastUpdated="7 Desember 2026"
      sections={TERMS_SECTIONS}
    />
  );
}
