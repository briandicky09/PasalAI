# Changelog

Semua perubahan signifikan pada **PasalAI** dicatat secara ringkas dan akurat di dokumen ini.

## [1.0.0] — 2026-12-07

### Ditambahkan
- **Pustaka Regulasi Indonesia & Pemantauan Perubahan (`regulations`):**
  - Tabel baru `regulations` dan `regulation_changes` melalui migrasi aditif `20261207_0003_v1`.
  - Katalog awal 6 regulasi inti (ketenagakerjaan, pelindungan data pribadi, PSTE, dan K3) lengkap dengan tautan JDIH resmi & `key_articles_json`.
  - Endpoint pencarian, detail regulasi, timeline perubahan (`NEW`, `AMENDED`, `REVOKED`, `REPLACED`), serta **SOP Impact Monitor** (`GET /api/v1/workspaces/{id}/regulations/impact`) dan halaman `/app/regulations`.
- **SOP & Compliance Intelligence Workspace + Ekspor PDF/DOCX (`compliance`):**
  - Tabel `compliance_analyses` dan `compliance_checklist_items`.
  - Analisis kesenjangan SOP internal vs regulasi (`POTENTIALLY_COMPLIANT`, `POTENTIAL_GAP`, `CONFLICT_DETECTED`, `MISSING_REQUIREMENT`, `NEEDS_HUMAN_REVIEW`), alur konfirmasi *human review*, pengelolaan checklist remediasi lintas peran workspace, dan ekspor laporan kepatuhan **PDF** / **DOCX** ber-disclaimer AI di `/app/compliance`.
- **SaaS Plans, Backend Quota Enforcement & Midtrans/Xendit Billing (`billing`):**
  - Tabel `workspace_subscriptions` dan `payment_transactions`.
  - Katalog paket `FREE`, `PRO`, `TEAM`, dan `ENTERPRISE` (`GET /api/v1/billing/plans`) beserta penegakan kuota backend `402 QUOTA_EXCEEDED` untuk dokumen aktif (`upload_document`, `init_direct_upload`, `complete_direct_upload`), kueri AI bulanan (`send_chat_message_sse`), dan kursi anggota (`create_invitation`, `accept_invitation`).
  - Adapter checkout idempoten Midtrans Snap & Xendit Invoice v2 (+ mode sandbox dev/test), verifikasi webhook kriptografis (`SHA-512` Midtrans, `x-callback-token` constant-time Xendit), pembatalan perpanjangan, detail invoice, halaman publik `/pricing`, serta halaman manajemen tagihan `/app/billing`.
- **Super Admin Billing Overview (`ops/admin`):**
  - Endpoint `GET /api/v1/ops/billing-overview` (ketat `PlatformRole.SUPER_ADMIN`) dan tab **Langganan & Tagihan** di `/ops/admin`.
- **Penghapusan Akun Mandiri, Ingesti `.txt`, & Error Boundaries:**
  - `POST /api/v1/auth/account/delete` dengan verifikasi sandi, pemblokiran jika masih menjadi satu-satunya pemilik workspace organisasi, pencabutan semua sesi, dan anonimisasi PII, plus UI konfirmasi di `/app/settings`.
  - Dukungan penuh dokumen teks polos UTF-8 (`.txt`) pada pipeline ingesti.
  - Halaman error boundary App Router Bahasa Indonesia di `frontend/src/app/error.tsx` dan `frontend/src/app/app/error.tsx`.
- **Dokumentasi Audit & Rilis v1.0:**
  - `docs/PRODUCT_AUDIT.md`, `docs/ROADMAP_V1.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/IMPLEMENTATION_STATUS.md`, dan pembaruan `docs/PRODUCTION_CUTOVER_CHECKLIST.md`.

### Diselaraskan di Branch Terpisah (`feat/email-verification`)
- Branch terisolasi `feat/email-verification` (`031a4c8`) telah di-merge dengan `main` dan diselaraskan rantai migrasinya sehingga `20261207_0003` bertumpu linier setelah `20261207_0003_v1` (single Alembic head), siap digabung ke `main` setelah `alembic upgrade head` dijalankan oleh pemilik pada Neon Postgres.
