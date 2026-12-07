# PasalAI v1.0 — Implementation Status Matrix

> **Klasifikasi Baku:**  
> - `COMPLETE` — Terimplementasi penuh dan teruji otomatis pada kode aktual di `main`.  
> - `COMPLETE (BRANCH)` — Terimplementasi & teruji pada branch terpisah menunggu `alembic upgrade head` di Neon sebelum merge.  
> - `BLOCKED` — Membutuhkan kredensial, dashboard, atau tindakan eksternal pemilik proyek.  
> - `NEEDS_VALIDATION` — Terimplementasi secara lokal/struktural namun membutuhkan korpus/stack live/pilot nyata untuk pembuktian produksi.

| Area / Fitur | Status Aktual v1.0 | Fase | Keterangan Terverifikasi |
|---|---|---|---|
| **Registrasi, Login, Logout, Reset Password, Session Management** | `COMPLETE` | Phase 2 | Sesi `HttpOnly`, CSRF, Argon2id, brute-force lock IP+account, sesi multi-device aktif & revoke. |
| **Self-Service Account Deletion** | `COMPLETE` | Phase 14 | `POST /api/v1/auth/account/delete` (verifikasi sandi, proteksi transfer kepemilikan org, anonimisasi PII) + UI `/app/settings` + test integrasi. |
| **Email Verification Workflow (`20261207_0003`)** | `COMPLETE (BRANCH)` | Phase 2 | Branch `feat/email-verification` (`031a4c8`) sudah selaras rantai migrasi linier `20261207_0003_v1 -> 20261207_0003`; lulus 84 passed (2 skipped) + build `31/31` halaman termasuk `/verify-email`. |
| **Workspace RBAC & Organization Invitations** | `COMPLETE` | Phase 8 | Personal & Organization workspace, `OWNER`/`ADMIN`/`MEMBER`, quota member enforcement, audit logs. |
| **PDF / DOCX / XLSX / TXT Ingestion & Direct Upload** | `COMPLETE` | Phase 3 | Magic bytes, zip bomb, anti-makro VBA, TXT UTF-8 (`parser.py`, `validator.py`), S3 direct PUT `> 3.5 MB`. |
| **Pluggable OCR Pipeline (Mistral / Google DocAI / Paddle)** | `NEEDS_VALIDATION` | Phase 3 | Adapter & fallback worker terverifikasi via mock (`4` unit test); benchmark nyata 15 scan PDF legal menunggu korpus + API key. |
| **Hybrid RAG, Parallel Embed+FTS, Fail-Closed Verifier, Citation UI** | `COMPLETE` (`NEEDS_VALIDATION` live PG16) | Phase 4 | Unit + E2E deterministik lulus; benchmark ulang live PG16 + Jina/Gemini pasca-paralelisasi masih `BLOCKED` (menunggu kredensial live di runner). |
| **Chat Session Export (PDF & DOCX) & Citation Feedback** | `COMPLETE` | Phase 12 & 4 | Endpoint `/export` & `/feedback` teruji lintas-tenant. |
| **Frontend Error Boundaries (`error.tsx`, `app/error.tsx`)** | `COMPLETE` | Phase 1 & 13 | Error boundary root dan `/app` Bahasa Indonesia dengan tombol coba ulang. |
| **Regulation Library & Metadata JDIH (`regulations`)** | `COMPLETE` | Phase 5 | Migrasi aditif `20261207_0003_v1`, katalog awal 6 regulasi inti, CRUD operator, UI `/app/regulations`, test integrasi. |
| **Regulation Change Tracking & SOP Impact Monitor** | `COMPLETE` | Phase 6 | Timeline `regulation_changes`, endpoint `/workspaces/{id}/regulations/impact`, tab Pantau Dampak SOP di `/app/regulations`. |
| **SOP & Compliance Intelligence Workspace + Export PDF/DOCX** | `COMPLETE` | Phase 7 & 12 | Analisis kesenjangan SOP vs regulasi (`compliance_analyses`), alur human review, checklist (`compliance_checklist_items`), ekspor laporan PDF/DOCX ber-disclaimer AI, UI `/app/compliance`. |
| **SaaS Plans, Quotas, Subscriptions & Midtrans/Xendit Billing** | `COMPLETE` (`BLOCKED` live gateway keys) | Phase 9 & 10 | Katalog `FREE`/`PRO`/`TEAM`/`ENTERPRISE`, kuota backend `402 QUOTA_EXCEEDED` (dokumen, kueri AI bulanan, anggota), checkout idempoten sandbox + Midtrans/Xendit webhook SHA-512/callback token verification, halaman `/pricing` & `/app/billing`. |
| **Platform Ops & Super Admin Billing Console** | `COMPLETE` | Phase 11 | `/ops/*` + endpoint `GET /api/v1/ops/billing-overview` (strict `SUPER_ADMIN`, teruji role guard 403/200) & tab `Langganan & Tagihan` di `/ops/admin`. |
| **Legal Pages (`/terms`, `/privacy`, `/ai-disclaimer`, `/data-retention`)** | `NEEDS_VALIDATION` | Phase 14 | Tersedia di produksi sebagai draf operasional; menunggu review profesional hukum. |
| **Non-Production Backup & Restore Integrity Test** | `COMPLETE` | Phase 15 | Terverifikasi otomatis via `test_backup_restore_integrity.py`; PITR cloud Neon menunggu akses pemilik. |
| **Vercel `APP_ENV=production`, Resend/SMTP, Storage CORS `PUT`, Midtrans/Xendit Live Keys & Migrasi Neon** | `BLOCKED` | Cutover | Membutuhkan konfigurasi environment, `alembic upgrade head`, dan kredensial eksternal oleh pemilik proyek sesuai `docs/PRODUCTION_CUTOVER_CHECKLIST.md`. |
