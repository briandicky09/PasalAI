# PasalAI v1.0 — Technical Architecture

## 1. Topologi Sistem & Runtime Ganda

PasalAI dirancang sebagai **Modular Monolith Backend (FastAPI + Python 3.12+)** dan **Next.js 15 App Router Frontend** yang dapat berjalan pada dua topologi tanpa memisahkan kode inti:

1. **Produksi Serverless (`vercel.json` — Vercel Services, Same-Origin):**
   - `frontend` (Next.js standalone) melayani seluruh rute UI & `/api/health`.
   - `backend` (FastAPI Python, `maxDuration=300`) melayani `/api/v1/*` via rewrite internal sehingga cookie sesi `HttpOnly` (`SameSite=Lax`, `Secure`) bekerja pada origin yang sama (`https://pasalai.vercel.app`).
   - `INGESTION_MODE=inline` memproses validasi, parsing, chunking, embedding, dan indexing di dalam siklus permintaan saat daemon worker terpisah tidak tersedia.
2. **Pengembangan Lokal & Deployment Kontainer Penuh (`docker-compose.yml`):**
   - PostgreSQL 16 + `pgvector` (`HNSW`) + Indonesian FTS (`pg_catalog.indonesian` GIN), Redis 7 (`rate_limit` + antrean ARQ + heartbeat worker), S3/MinIO private storage, Mailpit SMTP dev, FastAPI backend, ARQ worker (`INGESTION_MODE=arq`), dan Next.js frontend.

---

## 2. Arsitektur Modul Backend (`backend/app/modules/`)

| Modul | Tanggung Jawab Inti | Isolasi & Keamanan |
|---|---|---|
| `auth` | Registrasi, login, sesi SHA-256, CSRF derivasi HMAC, reset sandi, hapus akun mandiri (anonimisasi PII + transfer check), dan verifikasi email (`feat/email-verification`). | Argon2id, dummy-hash constant time, anti-enumeration `202`, brute-force account + IP lock. |
| `workspaces` | Workspace `PERSONAL`, `ORGANIZATION`, `DEMO`, keanggotaan RBAC, undangan token SHA-256, audit trail (`audit_logs`). | RBAC (`OWNER`, `ADMIN`, `MEMBER`) ditegakkan di dependency & service backend. |
| `documents` | Upload multipart & presigned S3 `PUT` direct upload (`> 3.5 MB`), validasi PDF/DOCX/XLSX/TXT, deduplikasi SHA-256 per workspace, chunk inspector, retry ingesti. | Kunci objek terisolasi per `workspace_id`, blokir ekstensi/makro `.xlsm`/`.docm`/`vbaProject.bin`, batas zip-bomb 50 MB. |
| `chat` | Pencarian hybrid (`VECTOR_ONLY`, `FTS_ONLY`, `HYBRID_RRF`, `HYBRID_RRF_RERANK`), streaming SSE RAG, `CitationVerifier` fail-closed, ekspor PDF/DOCX, feedback sitasi & jawaban. | Kueri retrieval & sitasi wajib terfilter `workspace_id`; dokumen pengguna ditandai data tidak tepercaya terhadap prompt injection. |
| `regulations` *(v1.0)* | Pustaka regulasi resmi Indonesia (`regulations`), histori perubahan (`regulation_changes`), serta analisis dampak perubahan regulasi ke dokumen/SOP workspace. | Write endpoint khusus `PLATFORM_OPERATOR`/`SUPER_ADMIN` + CSRF; impact lookup strict per `workspace_id`. |
| `compliance` *(v1.0)* | Analisis kesenjangan SOP vs regulasi (`compliance_analyses`), alur human review (`PENDING_REVIEW/CONFIRMED/DISMISSED`), checklist kepatuhan (`compliance_checklist_items`), ekspor PDF/DOCX. | Strict per `workspace_id`; penghapusan checklist hanya `OWNER`/`ADMIN`. |
| `billing` *(v1.0)* | Katalog paket (`FREE`, `PRO`, `TEAM`, `ENTERPRISE`), penegakan kuota backend (`402`), checkout sandbox/Midtrans/Xendit, verifikasi webhook & histori invoice. | Aktivasi/perubahan paket hanya via webhook tervalidasi kriptografis (`SHA-512` Midtrans / callback token Xendit); tidak menyimpan data kartu. |
| `admin` | Konsol operasional (`/ops/*`): job gagal, health, user/workspace governance, retrieval traces redacted, billing overview (`SUPER_ADMIN`). | `PLATFORM_OPERATOR` tidak pernah mendapat akses ke isi dokumen privat; billing overview khusus `SUPER_ADMIN`. |
| `demo` | Demo publik read-only + tanya jawab AI pada workspace `DEMO` terisolasi. | Rate-limited per IP, tanpa akses ke data tenant mana pun. |

---

## 3. Skema Database Relasional (21 Tabel Target v1.0)

- **Fondasi 15 Tabel (`20261128_0001` – `20261128_0002`):** `users`, `sessions`, `workspaces`, `workspace_members`, `workspace_invitations`, `documents`, `document_chunks` (`Vector(1024)` HNSW + `TSVECTOR` GIN), `ingestion_jobs`, `chat_sessions`, `chat_messages`, `citations`, `retrieval_traces`, `audit_logs`, `eval_runs`, `eval_case_results`.
- **Tambahan 6 Tabel Aditif v1.0 (`20261207_0003_v1`):**
  1. `regulations`: katalog regulasi terkurasi (nomor, tahun, jenis, instansi, tanggal ditetapkan/diundangkan, status, URL JDIH, `key_articles_json`, `related_numbers_json`).
  2. `regulation_changes`: riwayat perubahan/pencabutan/penggantian regulasi (`change_type`, `verification_status`, `impacted_articles_json`, `source_url`).
  3. `compliance_analyses`: hasil pemetaan kesenjangan SOP workspace vs regulasi (`summary`, `findings_json`, `overall_status`, `human_review_status`, `reviewer_notes`).
  4. `compliance_checklist_items`: daftar kewajiban tindak lanjut per workspace (`requirement_title`, `legal_basis`, `status`, `priority`, `assigned_to`, `due_date`, `evidence_notes`).
  5. `workspace_subscriptions`: langganan aktif per workspace (`plan_code`, `status`, `billing_cycle`, `payment_provider`, `cancel_at_period_end`, `current_period_start/end`).
  6. `payment_transactions`: catatan order/checkout/webhook idempoten (`idempotency_key`, `external_reference`, `amount_idr`, `status`, `payment_method`, `webhook_payload_sanitized`).
- **Branch Terpisah Verifikasi Email (`feat/email-verification`):** menambahkan 3 kolom nullable pada `users` (`email_verified_at`, `email_verification_token_hash`, `email_verification_expires_at`).

---

## 4. Strategi Keamanan & Zero-Downtime Rollout

1. **Kompatibilitas Skema Pra-Migrasi:** Seluruh tabel baru v1.0 bersifat aditif dan terisolasi; aplikasi `main` tetap dapat booting dan melayani pengguna meski operator belum menjalankan `alembic upgrade head` di Neon (endpoint baru mengembalikan `503 MIGRATION_REQUIRED`, dan kuota fallback ke limit default secara aman hanya jika tabel `workspace_subscriptions` belum ada).
2. **Keamanan AI & Bukti Hukum:** Prompt injection diisolasi, klaim hukum wajib memiliki sitasi terverifikasi, *fail-closed verifier* menurunkan klaim lemah menjadi `PARTIAL`/`ABSTAINED`, dan analisis kepatuhan selalu berstatus `PENDING_REVIEW` agar tidak memvonis pelanggaran hukum secara otomatis.
