import * as React from "react";

import {
  LegalDocumentLayout,
  type LegalSection,
} from "@/components/legal/legal-document-layout";

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "1. Tujuan & Dasar Pemrosesan Data",
    paragraphs: [
      "PasalAI memproses data akun dan dokumen yang Anda unggah semata-mata untuk mengoperasikan ruang kerja terisolasi, mengindeks teks dokumen agar dapat dicari, menghasilkan jawaban bersitasi, serta menjaga keamanan sistem.",
    ],
  },
  {
    title: "2. Jenis Data yang Dikumpulkan",
    paragraphs: [
      "Kami membatasi pengumpulan data pada informasi yang benar-benar diperlukan untuk operasional platform:",
    ],
    bullets: [
      "Data akun: nama lengkap, alamat email, kata sandi ter-hash (Argon2id), dan peran platform/ruang kerja.",
      "Data sesi & keamanan: token sesi ter-hash SHA-256, alamat IP, User-Agent, serta log audit aktivitas.",
      "Dokumen & percakapan: berkas PDF di object storage privat, potongan teks indeks (chunks), embedding vektor, riwayat chat, dan sitasi.",
    ],
  },
  {
    title: "3. Isolasi Ruang Kerja & Penyimpanan",
    paragraphs: [
      "Setiap permintaan ke database, pencarian vektor, pencarian kata kunci Indonesia, hingga pembuatan tautan baca PDF berumur pendek (presigned URL) disaring di sisi server berdasarkan identitas ruang kerja yang berwenang.",
    ],
  },
  {
    title: "4. Penggunaan Layanan AI & Infrastruktur Pihak Ketiga",
    paragraphs: [
      "Untuk menjalankan proses embedding, reranking, dan pembuatan jawaban bersitasi, PasalAI mengirimkan potongan teks relevan ke penyedia layanan AI terkonfigurasi (seperti layanan embedding/reranking Jina AI dan LLM Google Gemini) melalui koneksi terenkripsi.",
      "Sebelum mengunggah dokumen rahasia atau yang mengandung data pribadi sensitif pada fase uji coba/pilot, pastikan ruang kerja Anda telah memperoleh otorisasi internal dan meninjau ketentuan penyedia API yang aktif.",
    ],
  },
  {
    title: "5. Hak Pengguna",
    paragraphs: [
      "Anda berhak mencabut sesi aktif, memperbarui profil, menghapus dokumen dari ruang kerja, atau menghubungi pengelola untuk permintaan penghapusan data akun dan ruang kerja.",
    ],
  },
];

export default function PrivacyPage(): React.JSX.Element {
  return (
    <LegalDocumentLayout
      eyebrow="Privasi & Perlindungan Data"
      title="Kebijakan Privasi PasalAI"
      subtitle="Penjelasan transparan mengenai data yang dikumpulkan, isolasi tenant, pemrosesan AI pihak ketiga, dan kendali pengguna."
      lastUpdated="7 Desember 2026"
      sections={PRIVACY_SECTIONS}
    />
  );
}
