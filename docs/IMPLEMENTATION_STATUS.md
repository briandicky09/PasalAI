# PasalAI v1.0 — Implementation Status Matrix

> **Klasifikasi Baku:**  
> - `COMPLETE` — Terimplementasi penuh dan teruji otomatis pada kode aktual.  
> - `PARTIAL` — Sebagian berfungsi, penyempurnaan sedang dikerjakan pada roadmap v1.0.  
> - `MISSING` — Belum diimplementasikan saat audit awal Phase 0.  
> - `BLOCKED` — Membutuhkan kredensial, dashboard, atau tindakan eksternal pemilik proyek.  
> - `NEEDS_VALIDATION` — Terimplementasi secara lokal/struktural namun membutuhkan korpus/stack live/pilot nyata untuk pembuktian produksi.

| Area / Fitur | Status Saat Audit Phase 0 | Target Fase v1.0 | Keterangan Aktual |
|---|---|---|---|
| **Registrasi, Login, Logout, Reset Password, Session Management** | `COMPLETE` | Phase 2 | Sesi `HttpOnly`, CSRF, Argon2id, brute-force lock IP+account, sesi multi-device aktif & revoke. |
| **Email Verification Workflow (`0003`)** | `PARTIAL` (`feat/email-verification`) | Phase 2 | Sudah teruji pada branch terpisah `47045b8`; akan diselaraskan chain migrasi setelah `20261207_0003_v1` dan siap merge pasca `alembic upgrade head`. |
| **Self-Service Account Deletion** | `MISSING` | Phase 14 (Inc 2) | Akan ditambahkan pada `/api/v1/auth/account/delete` + UI `/app/settings`. |
| **Workspace RBAC & Organization Invitations** | `COMPLETE` | Phase 8 | Personal & Organization workspace, `OWNER`/`ADMIN`/`MEMBER`, audit logs. |
| **PDF / DOCX / XLSX Ingestion & Presigned Direct Upload** | `COMPLETE` | Phase 3 | Validasi magic bytes, zip bomb, anti-makro VBA, S3 direct PUT `> 3.5 MB`. |
| **TXT (UTF-8) Document Ingestion** | `MISSING` | Phase 3 (Inc 2) | Akan ditambahkan di `validator.py`, `parser.py`, dan UI dokumen. |
| **Pluggable OCR Pipeline (Mistral / Google DocAI / Paddle)** | `NEEDS_VALIDATION` | Phase 3 | Adapter & fallback worker terverifikasi via mock; benchmark nyata 15 scan PDF legal menunggu korpus + API key. |
| **Hybrid RAG, Parallel Embed+FTS, Fail-Closed Verifier, Citation UI** | `COMPLETE` (`NEEDS_VALIDATION` live PG16) | Phase 4 | Unit + E2E deterministik lulus; benchmark ulang live PG16 + Jina/Gemini pasca-paralelisasi masih `BLOCKED` (menunggu kredensial live di runner). |
| **Chat Session Export (PDF & DOCX) & Citation Feedback** | `COMPLETE` | Phase 12 & 4 | Endpoint `/export` & `/feedback` teruji lintas-tenant. |
| **Frontend Error Boundaries (`error.tsx`, `app/error.tsx`)** | `MISSING` | Phase 1 & 13 (Inc 2) | Akan ditambahkan di App Router root & `/app`. |
| **Regulation Library & Metadata JDIH** | `MISSING` | Phase 5 (Inc 3) | Akan diimplementasikan sebagai modul `regulations` + katalog awal 6 regulasi inti + `/app/regulations`. |
| **Regulation Change Tracking & SOP Impact Monitor** | `MISSING` | Phase 6 (Inc 3) | Akan diimplementasikan sebagai `regulation_changes` + endpoint `/workspaces/{id}/regulations/impact`. |
| **SOP & Compliance Intelligence Workspace + Export PDF/DOCX** | `MISSING` | Phase 7 & 12 (Inc 4) | Akan diimplementasikan sebagai modul `compliance` + `/app/compliance`. |
| **SaaS Plans, Quotas, Subscriptions, Midtrans/Xendit Billing & `/pricing`** | `MISSING` | Phase 9 & 10 (Inc 5) | Akan diimplementasikan lokal lengkap dengan sandbox + verifikasi webhook kriptografis + UI `/pricing` & `/app/billing`. |
| **Platform Ops & Super Admin Billing Console** | `PARTIAL` | Phase 11 (Inc 6) | `/ops/*` sudah ada; overview langganan & transaksi `SUPER_ADMIN` akan ditambahkan. |
| **Legal Pages (`/terms`, `/privacy`, `/ai-disclaimer`, `/data-retention`)** | `NEEDS_VALIDATION` | Phase 14 | Tersedia di produksi sebagai draf operasional; menunggu review profesional hukum. |
| **Non-Production Backup & Restore Integrity Test** | `COMPLETE` | Phase 15 | Terverifikasi otomatis via `test_backup_restore_integrity.py`; PITR cloud Neon masih `BLOCKED` oleh akses pemilik. |
| **Vercel `APP_ENV=production`, Resend/SMTP, Storage CORS `PUT`, Gateway Keys Live** | `BLOCKED` | Phase 1 & 18 | Membutuhkan konfigurasi environment & secret oleh pemilik pada dashboard eksternal. |
