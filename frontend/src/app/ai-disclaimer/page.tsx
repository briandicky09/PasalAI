import * as React from "react";

import {
  LegalDocumentLayout,
  type LegalSection,
} from "@/components/legal/legal-document-layout";

const DISCLAIMER_SECTIONS: LegalSection[] = [
  {
    title: "1. Bukan Nasihat Hukum Resmi",
    paragraphs: [
      "PasalAI adalah alat bantu intelijen dokumen dan peraturan. Seluruh ringkasan, jawaban, maupun penjelasan yang dihasilkan AI BUKAN merupakan nasihat hukum resmi, pendapat hukum mengikat (legal opinion), atau pengganti advokat berlisensi maupun pengadilan.",
    ],
  },
  {
    title: "2. Batasan Teknis Saat Ini",
    paragraphs: [
      "Meskipun PasalAI menerapkan pencarian gabungan (hybrid vector + Indonesian FTS), verifikasi sitasi bertingkat, dan penolakan jujur (abstention) saat bukti kurang, keterbatasan berikut tetap berlaku:",
    ],
    bullets: [
      "Kualitas jawaban bergantung penuh pada kelengkapan dan kemutakhiran dokumen yang tersedia di ruang kerja Anda.",
      "Dokumen hasil pindaian gambar penuh tanpa lapisan teks belum diproses apabila jalur OCR belum aktif.",
      "Perubahan atau pencabutan peraturan terbaru tidak otomatis terdeteksi kecuali dokumen pembaruannya telah diunggah.",
      "Apabila proses verifikasi sitasi lanjutan terganggu, jawaban akan ditandai PARTIAL dan wajib diperiksa langsung ke kutipan sumber PDF asli.",
    ],
  },
  {
    title: "3. Tanggung Jawab Verifikasi Manusia",
    paragraphs: [
      "Setiap keputusan ketenagakerjaan, kepatuhan, kontrak, maupun tindakan hukum wajib diverifikasi oleh pejabat berwenang atau konsultan hukum profesional dengan memeriksa naskah resmi peraturan terkait.",
    ],
  },
];

export default function AiDisclaimerPage(): React.JSX.Element {
  return (
    <LegalDocumentLayout
      eyebrow="AI Reliability & Batasan Sistem"
      title="Penafian & Batasan Kecerdasan Buatan"
      subtitle="Komitmen transparansi PasalAI atas cara kerja sitasi, status verifikasi parsial, dan peran wajib peninjauan manusia."
      lastUpdated="7 Desember 2026"
      sections={DISCLAIMER_SECTIONS}
    />
  );
}
