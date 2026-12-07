# PasalAI — Product & Engineering Baseline Audit (v1.0 Baseline)

> **Tanggal Audit:** 7 Desember 2026  
> **Sumber Kebenaran:** Repositori aktual `C:\Users\Thinkpad\Downloads\PasalAI` (`main` @ `b2b948d`, branch fitur `feat/email-verification` @ `47045b8`) dan probe endpoint live `https://pasalai.vercel.app`.

---

## 1. Ringkasan Eksekutif

PasalAI sudah memiliki fondasi **Grounded AI & Multi-Tenant Document Workspace** yang kuat: arsitektur FastAPI Modular Monolith, PostgreSQL 16 + `pgvector` + FTS Bahasa Indonesia, Next.js 15 App Router *same-origin* di Vercel Services, kontrol keamanan berlapis (Argon2id, sesi SHA-256 `HttpOnly`, CSRF derivasi HMAC, rate limiting Redis ber-pool per event loop, isolasi `workspace_id`, upload langsung S3/MinIO bertanda tangan), parser PDF/DOCX/XLSX, Hybrid RAG (vector + FTS + RRF + reranker) dengan *fail-closed citation verifier*, serta ekspor laporan sesi PDF/DOCX.

Namun, untuk berevolusi dari platform tanya-jawab dokumen menjadi **PasalAI v1.0** (*Understand · Manage · Monitor*), audit menemukan celah utama berikut:

1. **Gap Produk Inti (`MISSING` saat audit baseline):**
   - Belum ada **Regulation Library** (`regulations`) dengan metadata resmi instansi/nomor/tahun/status dan tautan sumber JDIH.
   - Belum ada **Regulation Change Tracking & Impact Monitor** (`regulation_changes`) untuk melacak perubahan/pencabutan dan memetakan dampaknya ke SOP internal.
   - Belum ada **SOP Compliance Workspace** (`compliance_analyses`, `compliance_checklist_items`) untuk analisis kesenjangan SOP vs regulasi beserta status *human review* dan ekspor laporan kepatuhan.
2. **Gap Fondasi SaaS & Komersial (`MISSING` saat audit baseline):**
   - Belum ada tabel/katalog paket berlangganan (`FREE`, `PRO`, `TEAM`, `ENTERPRISE`), penegakan kuota di backend (`402 QUOTA_EXCEEDED`), checkout **Midtrans/Xendit**, verifikasi signature webhook kriptografis, maupun halaman `/pricing` & `/app/billing`.
3. **Gap Keamanan & UX (`PARTIAL` / `MISSING`):**
   - **Self-Service Account Deletion** belum tersedia pada backend (`POST /auth/account/delete`) maupun `/app/settings`.
   - **Ingestion TXT** belum didukung (baru PDF, DOCX, XLSX).
   - **Frontend Error Boundaries** (`app/error.tsx`, `app/app/error.tsx`) belum tersedia untuk pemulihan error runtime yang bersih.
   - **Verifikasi Email (`feat/email-verification` @ `47045b8`)** sudah selesai dan teruji pada branch terpisah, menunggu eksekusi `alembic upgrade head` di Neon sebelum di-merge ke `main`.
4. **Blocker Konfigurasi Eksternal Produksi (`BLOCKED / NEEDS OWNER ACTION`):**
   - `https://pasalai.vercel.app/api/v1/health/live` masih berjalan dengan `environment: "staging"` (yang membuat `/api/docs` tetap terbuka di publik).
   - `EMAIL_DRIVER=resend|smtp`, aturan CORS `PUT` pada bucket Neon Object Storage, dan kredensial Midtrans/Xendit live memerlukan otorisasi & secret pemilik proyek di dashboard pihak ketiga.

---

## 2. Temuan Per Area Engineering

| Domain | Kondisi Aktual | Temuan Audit |
|---|---|---|
| **Auth & RBAC** | `COMPLETE` (core) + `BRANCH READY` (verify email) | Session cookie `HttpOnly`, CSRF token, Argon2id, brute-force account+IP lock, workspace RBAC (`WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, `WORKSPACE_MEMBER`), platform RBAC (`PLATFORM_OPERATOR`, `SUPER_ADMIN`). **Kurang:** penghapusan akun mandiri & merge verifikasi email pasca-migrasi DB. |
| **Document Intelligence** | `COMPLETE` (PDF/DOCX/XLSX) + `PARTIAL` (OCR/TXT) | PDF/DOCX/XLSX tervalidasi ketat (magic bytes, zip bomb <= 50 MB, anti-makro VBA `vbaProject.bin`, deduplikasi SHA-256, bbox PyMuPDF per chunk, fallback OCR pluggable). **Kurang:** format `.txt` UTF-8 dan korpus OCR 15 PDF scan untuk benchmark nyata. |
| **AI & RAG** | `COMPLETE` (core pipeline) | Retrieval paralel embedding+FTS (`asyncio.gather`), `VECTOR_ONLY`/`FTS_ONLY`/`HYBRID_RRF`/`HYBRID_RRF_RERANK`, evidence gate, *fail-closed* `CitationVerifier`, rekonsiliasi marker `[cN]`, feedback sitasi & jawaban terisolasi workspace. **Pending:** re-benchmark live pada PG16 + API keys pasca-paralelisasi. |
| **Regulation & Compliance** | `MISSING` → target Fase 5–7 | Belum ada modul `regulations` dan `compliance` di backend maupun `/app/regulations` & `/app/compliance` di frontend. |
| **SaaS Billing & Admin** | `MISSING` → target Fase 9–11 | Belum ada `billing` module, penegakan kuota backend, webhook Midtrans/Xendit, `/pricing`, `/app/billing`, maupun panel overview langganan `SUPER_ADMIN`. |
| **Reliability & CI** | `COMPLETE` (local + CI definitions) | 77 test backend lulus + 31 test frontend lulus pada baseline `b2b948d`, plus uji backup & restore non-produksi terotomasi (`test_backup_restore_integrity.py`). **Pending:** drill PITR Neon cloud. |
