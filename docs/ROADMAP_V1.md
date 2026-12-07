# PasalAI v1.0 — Prioritized Product & Engineering Roadmap

> Disusun berdasarkan temuan audit aktual (`docs/PRODUCT_AUDIT.md`) dengan prinsip prioritas **P0 → P4**, keamanan *zero-downtime* terhadap auto-deploy Vercel/Neon, serta pemisahan tegas antara implementasi terverifikasi di repositori dan blocker eksternal pemilik proyek.

---

## Prioritas P0 — Keamanan, Isolasi Tenant & Zero-Downtime `[DONE]`
- Pemisahan ketat `workspace_id` di seluruh modul (`regulations/impact`, `compliance`, `billing`, `ops`).
- Migrasi aditif `20261207_0003_v1` pada `main` tanpa mengubah kolom pada 15 tabel lama; seluruh modul baru melakukan fallback aman (`503 MIGRATION_REQUIRED` / paket baca-saja `FREE`) bila Neon produksi belum dimigrasi.

## Prioritas P1 — Fondasi Produk, Akun & Reliabilitas `[DONE]`
- **Self-Service Account Deletion:** `POST /api/v1/auth/account/delete` + UI `/app/settings`.
- **TXT Document Ingestion:** Dukungan penuh `.txt` UTF-8 di `validator.py`, `parser.py`, `storage.py`, dan `/app/documents`.
- **Frontend Error Boundaries:** `frontend/src/app/error.tsx` dan `frontend/src/app/app/error.tsx`.
- **Email Verification Alignment (`feat/email-verification`):** Rantai migrasi Alembic linier di atas `20261207_0003_v1` (`031a4c8` — single head `20261207_0003`).

## Prioritas P2 — Core Commercial Differentiator (Understand · Manage · Monitor) `[DONE]`
- **Phase 5 — Regulation Library (`regulations`):** Katalog awal 6 regulasi inti + CRUD operator + UI `/app/regulations`.
- **Phase 6 — Regulation Change Tracking (`regulation_changes`):** Timeline perubahan regulasi + pencocokan dampak terhadap SOP internal workspace (`review_required=True`).
- **Phase 7 & 12 — SOP & Compliance Intelligence Workspace + Export:** Analisis kesenjangan SOP vs regulasi, human review confirmation, checklist remediasi, dan ekspor laporan kepatuhan PDF & DOCX ber-disclaimer AI di `/app/compliance`.

## Prioritas P3 — Fondasi SaaS, Paket, Kuota & Billing Gateway Indonesia `[DONE — SANDBOX VERIFIED]`
- **Phase 9 — Plan Catalog, Subscription & Backend Quota Enforcement:** Katalog `FREE`, `PRO`, `TEAM`, `ENTERPRISE` dengan penegakan kuota backend (`402 QUOTA_EXCEEDED`) untuk dokumen aktif, kueri AI bulanan, dan kursi anggota.
- **Phase 10 — Checkout & Webhook Billing (Midtrans & Xendit):** Checkout idempoten + verifikasi kriptografis webhook Midtrans SHA-512 & Xendit callback token + halaman `/pricing` & `/app/billing`.
- **Phase 11 — Platform Super Admin Console:** Ringkasan pendapatan, langganan aktif, dan transaksi pada `GET /api/v1/ops/billing-overview` serta UI tab `Langganan & Tagihan` di `/ops/admin`.

## Prioritas P4 — Rilis, Dokumentasi & Blocker Eksternal `[DOCS COMPLETE / OWNER CUTOVER PENDING]`
- Dokumentasi lengkap v1.0 (`TECHNICAL_ARCHITECTURE.md`, `IMPLEMENTATION_STATUS.md`, `PRODUCTION_CUTOVER_CHECKLIST.md`, `CHANGELOG.md`, `README.md`, `PROJECT_CONTEXT.md`).
- Sisa aksi pemilik proyek di dashboard eksternal (`BLOCKED / NEEDS OWNER ACTION`):
  1. Jalankan `alembic upgrade head` ke Neon Postgres (`20261128_0002 -> 20261207_0003_v1`, lalu merge `feat/email-verification` dan jalankan `20261207_0003`).
  2. Set `APP_ENV=production`, `EMAIL_DRIVER=resend|smtp` terverifikasi, aturan CORS `PUT` Neon Object Storage, dan kredensial live Midtrans/Xendit (bila mengaktifkan billing produksi).
  3. Jalankan benchmark live PG16 + Jina/Gemini pasca-paralelisasi, benchmark OCR pada >= 15 scan PDF legal Indonesia, dan validasi 8–10 wawancara + pilot 5 organisasi.
