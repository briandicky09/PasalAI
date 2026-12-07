import * as React from "react";

import {
  LegalDocumentLayout,
  type LegalSection,
} from "@/components/legal/legal-document-layout";

const RETENTION_SECTIONS: LegalSection[] = [
  {
    title: "1. Siklus Penyimpanan Dokumen",
    paragraphs: [
      "Berkas PDF asli disimpan di object storage privat terpisah per ruang kerja, sementara potongan teks terindeks, embedding vektor, dan koordinat kotak teks (bounding box) disimpan di PostgreSQL selama dokumen aktif di ruang kerja Anda.",
    ],
  },
  {
    title: "2. Mekanisme Penghapusan Dokumen",
    paragraphs: [
      "Saat dokumen dihapus oleh Pemilik atau Admin ruang kerja melalui fitur kelola dokumen, sistem menandai dokumen sebagai terhapus, menghapus potongan teks terindeks terkait, serta menghapus objek berkas dari object storage.",
      "Untuk unggahan langsung yang dibatalkan atau gagal validasi, berkas sementara di object storage otomatis dibersihkan.",
    ],
  },
  {
    title: "3. Retensi Sesi & Log Audit",
    paragraphs: [
      "Sesi masuk pengguna memiliki masa berlaku terbatas (default 7 hari) dan dapat dicabut sewaktu-waktu melalui halaman Pengaturan Akun.",
      "Log audit operasional mencatat aksi administratif penting tanpa menyimpan kata sandi atau rahasia sistem.",
    ],
  },
];

export default function DataRetentionPage(): React.JSX.Element {
  return (
    <LegalDocumentLayout
      eyebrow="Tata Kelola Data"
      title="Kebijakan Retensi & Penghapusan Data"
      subtitle="Penjelasan mengenai penyimpanan berkas PDF, siklus penghapusan indeks dan objek storage, serta masa berlaku sesi."
      lastUpdated="7 Desember 2026"
      sections={RETENTION_SECTIONS}
    />
  );
}
