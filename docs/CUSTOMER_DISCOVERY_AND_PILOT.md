# PasalAI — Customer Discovery & 5-Organization Pilot Kit

> **Status Eksekusi Saat Ini:** **READY FOR FOUNDER EXECUTION — `0` wawancara pelanggan telah dilakukan.**  
> Dokumen ini berisi skrip wawancara terstruktur, log CRM penemuan, panduan program *pilot* 5 organisasi, serta *gate* validasi objektif sebelum melanjutkan ke monetisasi (Phase 8) atau ekstraksi library open-source (Phase 9). Tidak ada hasil wawancara atau data pelanggan fiktif dalam repositori ini.

---

## 1. Tujuan Customer Discovery (Target: 8–10 Wawancara)

Memvalidasi masalah nyata, alur kerja aktual, kebutuhan bukti (*citation trust*), tingkat toleransi *abstention* AI, dan kesediaan membayar (*willingness-to-pay*) pada pengguna target di Indonesia **sebelum** menulis kode pembayaran atau merumuskan paket harga final.

### Segmen Target Utama
1. **HR & People Operations Lead** (perusahaan 30–300 karyawan): mengelola Peraturan Perusahaan (PP), PKWT/PKWTT, SOP lembur/cuti, BPJS, dan pertanyaan karyawan harian.
2. **Legal & Compliance Officer / Konsultan Independen**: menelusuri UU Ketenagakerjaan / Cipta Kerja, UU PDP, POJK/BI, kepatuhan tender, serta kontrak standar.
3. **Corporate Administrator / Finance Ops**: mengelola kebijakan pengadaan, persetujuan biaya, matriks otorisasi (DOCX/XLSX), dan audit internal.

---

## 2. Panduan Wawancara Semi-Terstruktur (25–30 Menit)

> **Aturan Utama:** Jangan langsung mempresentasikan fitur atau harga di 15 menit pertama. Fokus pada perilaku masa lalu yang nyata (*past behavior*), bukan opini hipotetis.

1. **Konteks Peran & Volume Dokumen:**
   - Dokumen aturan/kebijakan/SOP apa saja yang paling sering dicari tim Anda dalam 2 minggu terakhir? Berapa perkiraan jumlah dan formatnya (PDF hasil ketik, scan tanda tangan, DOCX, XLSX)?
2. **Alur Pencarian Saat Ini (*Status Quo*):**
   - Ceritakan terakhir kali karyawan/klien/auditor menanyakan poin kebijakan tertentu: langkah apa yang Anda lakukan untuk menemukan pasalnya? Berapa menit/jam waktu yang habis?
3. **Risiko & Dampak Kesalahan:**
   - Pernahkah terjadi salah tafsir atau versi peraturan tertukar di tim? Apa dampak bisnis/kepatuhannya?
4. **Penggunaan AI Saat Ini & Hambatan Kepercayaan:**
   - Apakah Anda pernah mencoba ChatGPT/Gemini atau tools lain untuk membaca dokumen regulasi tersebut? Apa hal paling mengkhawatirkan atau membuat Anda ragu memakai hasilnya?
5. **Reaksi terhadap Konsep Grounded Citations + Abstention *(Tunjukkan `/demo` di 10 menit terakhir)*:**
   - Jika asisten menjawab hanya berdasarkan dokumen di workspace Anda, menampilkan nomor kutipan yang membuka halaman asli dokumen, dan menolak menjawab bila bukti tidak ada — bagian mana yang masih membuat Anda ragu?
6. **Eksplorasi Ekspor & Review Tim:**
   - Setelah mendapat jawaban beserta sumbernya, hasil tersebut biasanya dikirim ke siapa (direktur, tim HR lain, auditor)? Format apa yang paling memudahkan?
7. **Sinyal Prioritas & Anggaran (*WTP Probe*):**
   - Jika masalah pencarian regulasi ini terselesaikan, pos anggaran/alat apa yang saat ini dipakai tim untuk produktivitas atau kepatuhan, dan siapa pemegang keputusan pengadaannya?

---

## 3. Log Pelacakan Customer Discovery (Isi Hanya dengan Data Nyata)

| ID | Tanggal | Inisial / Peran | Segmen Industri | Jumlah Karyawan | Dokumen Dominan | Pain Utama (Ringkas) | Mau Coba Pilot? | Catatan Tindak Lanjut |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CD-01` | _Belum diisi_ | | | | | | | |
| `CD-02` | _Belum diisi_ | | | | | | | |
| ... | ... | | | | | | | |

---

## 4. Panduan Program Pilot 5 Organisasi (Tanpa Billing Dulu)

### Kriteria Peserta Pilot
- Organisasi memiliki **minimal 5–20 dokumen regulasi/SOP non-rahasia atau teranonymisasi** dalam format PDF teks, DOCX, atau XLSX.
- Ada minimal **1 Person-in-Charge (PIC)** (`WORKSPACE_OWNER`) yang bersedia memakai PasalAI minimal 2 kali seminggu selama **2–4 minggu** dan memberikan umpan balik jujur.

### Checklist Onboarding Pilot (Hari ke-1)
1. Buat workspace organisasi baru di `https://pasalai.vercel.app` dan undang anggota tim PIC.
2. Jelaskan batasan AI dengan merujuk [AI Disclaimer](https://pasalai.vercel.app/ai-disclaimer) dan [Data Retention](https://pasalai.vercel.app/data-retention): PasalAI bukan nasihat hukum dan tidak memproses PDF scan penuh ketika `OCR_PROVIDER=disabled`.
3. Unggah 3–5 dokumen pertama dan verifikasi seluruhnya berstatus `Siap Digunakan` (`INDEXED`).
4. Minta PIC mengajukan minimal 3 pertanyaan nyata, mengeklik sitasi untuk memverifikasi akurasi halaman, serta menguji tombol evaluasi jawaban (`Membantu`, `Kurang Tepat`, `Sitasi Salah`, `Bukti Kurang`) dan ekspor laporan PDF/DOCX.

### Metrik Keberhasilan Pilot yang Diukur
| Metrik | Cara Mengukur | Target Indikasi Awal | Status Saat Ini |
| :--- | :--- | :--- | :--- |
| **Activation Rate** | Workspace pilot berhasil mengindeks >= 3 dokumen & mengirim >= 3 pertanyaan | >= 4 / 5 org | `0` pilot aktif (belum dimulai) |
| **Citation Verification Rate** | Persentase feedback `HELPFUL` / `CITATION_CORRECT` vs total feedback | >= 75% | Belum diukur |
| **Weekly Active Usage** | Sesi chat aktif di minggu ke-2 dan ke-3 pilot | >= 2 hari/minggu/org | Belum diukur |
| **Qualitative WTP Signal** | Kesediaan tertulis untuk lanjut berlangganan setelah masa pilot gratis | >= 2 / 5 org | Belum diukur |

---

## 5. Gate Keputusan ke Phase 8 (Monetisasi) & Phase 9 (`pasal-kit`)

- **Phase 8 (Billing / Subscription / Midtrans / Xendit) — `DEFERRED`:** Hanya dimulai jika **>= 2 organisasi pilot** menunjukkan retensi nyata dan kesediaan membayar yang terkonfirmasi.
- **Phase 9 (`pasal-kit` Open-Source Extraction) — `DEFERRED`:** Hanya mengekstrak `ai/` (`parser`, `chunker`, `verifier`, `ocr`) ke paket PyPI terpisah setelah kontrak API stabil pasca-pilot agar tidak menggandakan biaya pemeliharaan terlalu dini.
