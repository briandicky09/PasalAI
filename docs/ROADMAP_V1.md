# PasalAI v1.0 — Prioritized Product & Engineering Roadmap

> Disusun berdasarkan temuan audit aktual (`docs/PRODUCT_AUDIT.md`) dengan prinsip prioritas **P0 → P4**, keamanan *zero-downtime* terhadap auto-deploy Vercel/Neon, serta pemisahan tegas antara pekerjaan kode lokal yang dapat diverifikasi dan blocker eksternal pemilik proyek.

---

## Prioritas P0 — Keamanan, Isolasi Tenant & Zero-Downtime
- Pertahankan pemisahan ketat `workspace_id` di seluruh modul baru (`regulations/impact`, `compliance`, `billing`).
- Jangan pernah menambahkan kolom baru pada tabel lama langsung ke `main` sebelum migrasi dijalankan pada Neon Postgres produksi; seluruh tabel baru v1.0 menggunakan migrasi aditif `20261207_0003_v1` dan degradasi aman (`503 MIGRATION_REQUIRED` / fallback kuota baca-saja bila tabel belum dimigrasi di live).

## Prioritas P1 — Fondasi Produk, Akun & Reliabilitas
- **Self-Service Account Deletion:** `POST /api/v1/auth/account/delete` (verifikasi kata sandi, proteksi transfer kepemilikan workspace organisasi, cabut semua sesi, anonimisasi PII) + UI di `/app/settings`.
- **TXT Document Ingestion:** Dukungan penuh `.txt` UTF-8 melalui validator, `parse_txt_document`, storage presigned, dan UI `/app/documents`.
- **Frontend Error Boundaries:** `frontend/src/app/error.tsx` dan `frontend/src/app/app/error.tsx` dalam Bahasa Indonesia.
- **Email Verification Alignment (`feat/email-verification`):** Rantai migrasi Alembic linier di atas `20261207_0003_v1` (`down_revision = "20261207_0003_v1"`).

## Prioritas P2 — Core Commercial Differentiator (Understand · Manage · Monitor)
- **Phase 5 — Regulation Library (`regulations`):**
  - Tabel `regulations` (judul, nomor, tahun, jenis, instansi, tanggal ditetapkan/diundangkan, status, URL sumber resmi, tanggal verifikasi, `key_articles_json`, `related_numbers_json`) dengan katalog awal 6 regulasi inti ketenagakerjaan & data pribadi Indonesia (cakupan terukur, tidak mengklaim seluruh regulasi nasional).
  - Halaman `/app/regulations` dengan pencarian, filter, detail sumber resmi, serta tombol tambah/perbarui khusus `PLATFORM_OPERATOR`/`SUPER_ADMIN`.
- **Phase 6 — Regulation Change Tracking (`regulation_changes`):**
  - Timeline perubahan/pencabutan regulasi (`NEW`, `AMENDED`, `REVOKED`, `REPLACED`, `UNDER_REVIEW`, `VERIFIED`, `UNKNOWN`) + endpoint & tab **Pantau Dampak SOP** yang mencocokkan pasal terdampak dengan dokumen/chunk terindeks di workspace (`review_required=True`).
- **Phase 7 & 12 — SOP & Compliance Intelligence Workspace (`compliance_analyses`, `compliance_checklist_items`) + Export:**
  - Analisis kesenjangan SOP internal vs regulasi (`POTENTIALLY_COMPLIANT`, `POTENTIAL_GAP`, `CONFLICT_DETECTED`, `MISSING_REQUIREMENT`, `NEEDS_HUMAN_REVIEW`) dengan alur *human review*, checklist kepatuhan lengkap (dasar hukum, PIC, status, tenggat, catatan), dan ekspor laporan PDF & DOCX ber-disclaimer AI.

## Prioritas P3 — Fondasi SaaS, Paket, Kuota & Billing Gateway Indonesia
- **Phase 9 — Plan Catalog, Subscription & Backend Quota Enforcement:**
  - Paket terkonfigurasi `FREE`, `PRO`, `TEAM`, `ENTERPRISE` (harga indikatif awal yang dapat dikonfigurasi sebelum validasi WTP final).
  - Penegakan kuota backend (`402 QUOTA_EXCEEDED`) untuk jumlah dokumen & pertanyaan AI bulanan.
- **Phase 10 — Checkout & Webhook Billing (Midtrans & Xendit):**
  - Integrasi adapter checkout sandbox + Snap Midtrans + Invoice Xendit (`payment_transactions`, `workspace_subscriptions`).
  - Aktivasi/perpanjangan paket HANYA melalui endpoint webhook terverifikasi kriptografis (`SHA-512` Midtrans, callback token constant-time Xendit) dan idempotency key — tidak pernah mengaktifkan paket dari redirect frontend.
  - Halaman publik `/pricing` + halaman manajemen paket/tagihan/invoice `/app/billing`.
- **Phase 11 — Platform Super Admin Console:**
  - Ringkasan langganan aktif, transaksi terbayar/gagal, dan pendapatan pada `/api/v1/ops/billing-overview` serta tab overview di `/ops/admin` (khusus `SUPER_ADMIN`).

## Prioritas P4 — Rilis, Dokumentasi & Blocker Eksternal
- Dokumentasi lengkap (`TECHNICAL_ARCHITECTURE.md`, `IMPLEMENTATION_STATUS.md`, `PRODUCTION_CUTOVER_CHECKLIST.md`, `CHANGELOG.md`, `README.md`, `PROJECT_CONTEXT.md`).
- Item yang menunggu aksi eksternal pemilik (env Vercel `APP_ENV=production`, domain Resend/SMTP, CORS `PUT` Neon Storage, migrasi DB produksi, secret Midtrans/Xendit live, benchmark live PG16/OCR, dan pilot pelanggan) didokumentasikan jelas sebagai `BLOCKED / NEEDS OWNER ACTION`.
