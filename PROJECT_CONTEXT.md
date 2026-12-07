# PasalAI — Full Project Context

> **Tagline:** Understand Every Document. Verify Every Answer.  
> **Kategori:** SaaS **Regulation & Document Intelligence** berbasis **Grounded AI** (Bahasa Indonesia)  
> **Repositori GitHub:** `https://github.com/briandicky09/PasalAI` (`main`)  
> **Live Demo Produksi:** `https://pasalai.vercel.app` (Public Demo: `https://pasalai.vercel.app/demo`)

Dokumen ini merangkum seluruh konteks proyek **PasalAI v1.0** — mulai dari keputusan produk, arsitektur aplikasi & dual deployment (lokal Docker Compose + produksi serverless Vercel/Neon/Upstash), skema database **21 tabel**, alur ingesti & Hybrid RAG, pustaka regulasi & compliance workspace, paket SaaS & billing gateway Indonesia, kontrak API/UI, variabel environment (tanpa nilai rahasia), hingga catatan operasional.

---

## 1. Ringkasan Eksekutif & Keputusan Produk Terkunci

PasalAI memungkinkan pengguna individu maupun tim organisasi mengunggah dokumen PDF peraturan, SOP, atau kebijakan ke dalam workspace terisolasi, mengindeks struktur pasal/ayat secara otomatis, mengajukan pertanyaan dengan streaming Server-Sent Events (SSE), memverifikasi setiap klaim melalui sitasi bernomor yang menautkan langsung ke halaman & kotak teks PDF di browser, serta menolak menjawab secara jujur (*honest abstention*) apabila bukti di dokumen tidak mencukupi.

Aturan produk yang dikunci sejak Phase 0 (`docs/README.md`):
- **Target Pengguna & Workspace:** Hybrid **Personal Workspace** (dibuat otomatis saat registrasi dengan pengguna sebagai `WORKSPACE_OWNER`, single-member) dan **Organization Workspace** (mendukung undangan anggota & RBAC lintas workspace).
- **Peran & RBAC:**
  - Peran workspace: `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, `WORKSPACE_MEMBER`. Ketiganya dapat mengunggah PDF (`max 25 MB`, `max 300 halaman` default); hanya `WORKSPACE_OWNER` dan `WORKSPACE_ADMIN` yang dapat menghapus dokumen atau mengelola member/undangan.
  - Peran platform: operator (`PLATFORM_OPERATOR`) memantau kesehatan sistem, antrean job gagal, dan jejak retrieval (dengan redaksi konten privat) tanpa akses membongkar data dokumen tenant; super admin (`SUPER_ADMIN`) mengelola pengguna/workspace dan konfigurasi non-rahasia.
- **Penyimpanan PDF:** Biner PDF disimpan di private S3-compatible object storage (bukan BLOB besar PostgreSQL) dan dibuka melalui presigned URL berumur pendek (`120` detik default).
- **Format Dokumen:** Mendukung **PDF berbasis teks**, **DOCX** (heading, paragraf, daftar, tabel), **XLSX** (`read_only=True, data_only=True`, provenance per sheet/baris/header, memblokir makro VBA), dan **TXT UTF-8** polos. Untuk PDF scan penuh (`0` halaman berteks), `OCR_PROVIDER` nonaktif secara default (`SCANNED_PDF_UNSUPPORTED`) dan menyediakan adapter OCR pluggable (`mistral`, `google_docai`, `paddle_local`).

---

## 2. Topologi Deployment & Infrastruktur

PasalAI mendukung **dua mode runtime** tanpa memecah basis kode:

### A. Produksi Serverless (`$0/bulan` Free Stack)
Dikonfigurasi melalui `vercel.json` menggunakan **Vercel Services** *(status Beta di semua paket Vercel)* sehingga frontend & backend berjalan **same-origin** di satu domain (`https://pasalai.vercel.app`, region `sin1` — Singapore):

| Komponen | Layanan & Pengaturan | Keterangan |
|---|---|---|
| **Web Frontend** | Vercel (`services.frontend`, `root: "frontend"`, Next.js `15`) | Menerima seluruh rute halaman + `/api/health`; `NEXT_PUBLIC_API_BASE_URL=""` agar memanggil `/api/v1/*` pada origin yang sama. |
| **Backend API** | Vercel Python (`services.backend`, `root: "backend"`, `entrypoint: "app.main:app"`, `maxDuration: 300`) | Menerima `/api/v1/*`, `/api/docs`, `/api/openapi.json` via `rewrites` top-level; pool SQLAlchemy ringkas (`pool_size=3, max_overflow=5` saat `VERCEL` aktif). |
| **Database** | **Neon Postgres** (`ap-southeast-1`, `pgvector` + `pg_catalog.indonesian` FTS) | URL dinormalisasi oleh `prepare_asyncpg_engine_config()` (`postgresql+asyncpg://`, `ssl="require"`, `statement_cache_size=0` untuk `-pooler`). |
| **Object Storage** | **Neon Object Storage** (`pasalai-documents`, `ap-southeast-1`) | S3-compatible private bucket (`addressing_style="path"`, `s3v4`), CORS diizinkan untuk `GET`/`HEAD` dari origin Vercel & localhost dev. |
| **Redis** | **Upstash Redis** (`rediss://...`, TLS) | Dipakai untuk rate limiting berbasis IP/scope & pemeriksaan kesiapan Redis. |
| **AI Stack** | **Jina AI** (`jina-embeddings-v3` 1024-dim, `jina-reranker-v2-base-multilingual`) + **Google AI Studio** (`gemini-3.5-flash-lite`) | Abstraksi provider di `backend/app/ai/` dengan retry `429` + `Retry-After` backoff (`AI_MAX_RETRIES=4`). |
| **Ingesti Serverless** | `INGESTION_MODE=inline` | Menjalankan `IngestionProcessor` di dalam siklus request upload/retry karena serverless function tidak menjalankan worker daemon ARQ terpisah. |
| **Proteksi Akses** | Vercel SSO Protection: `preview` | Halaman produksi `pasalai.vercel.app` terbuka untuk publik, sedangkan deployment preview tetap terlindungi. `APP_ENV=staging` + `EMAIL_DRIVER=dev` dipakai agar cookie `Secure` aktif tanpa SMTP domain berbayar. |

### B. Pengembangan Lokal & CI Penuh (`docker-compose.yml` & `.github/workflows/ci.yml`)
- **7 Layanan Compose:** `postgres` (`pgvector/pgvector:pg16`), `redis` (`redis:7-alpine`), `minio` + `minio-init`, `mailpit` (`axllent/mailpit:v1.22`), `backend` (FastAPI + Uvicorn non-root), `worker` (ARQ worker daemon terpisah dengan `INGESTION_MODE=arq` default dan heartbeat Redis), serta `frontend` (Next.js standalone).
- **GitHub Actions CI (5 Jobs):** `backend-quality`, `backend-test` (live PG16+pgvector, Redis + live ARQ worker ping, MinIO, Mailpit SMTP), `frontend-quality-and-test`, `e2e-chromium` (Playwright), dan `docker-compose-validate`.

---

## 3. Tech Stack & Struktur Monorepo

| Lapisan | Teknologi Utama |
|---|---|
| **Frontend** | Next.js `^15.1.6` (App Router, `output: "standalone"`), React 19, TypeScript (`strict`), Tailwind CSS, Framer Motion, `pdfjs-dist` / `react-pdf`, Vitest `5.1.2`, Playwright |
| **Backend** | Python `>=3.12`, FastAPI `>=0.115.6`, Pydantic v2 + `pydantic-settings`, SQLAlchemy Async + `asyncpg`, Alembic, `pgvector`, ARQ + `redis`, `boto3`, `httpx`, `pymupdf`, `argon2-cffi`, `structlog`, Ruff, Mypy `--strict`, Pytest |

```text
PasalAI/
├── backend/
│   ├── app/
│   │   ├── ai/                  # parser.py, chunker.py, embeddings.py, reranker.py, llm.py, prompts.py, retrieval.py, telemetry.py, verifier.py
│   │   ├── core/                # config.py, database.py, exceptions.py, fts.py, health.py, logging.py, middleware.py, rate_limit.py, redis.py, security.py, storage.py
│   │   ├── db/                  # base.py, models.py (registri 21 model)
│   │   ├── modules/             # auth/, workspaces/, documents/, chat/, demo/, regulations/, compliance/, billing/, evaluation/, admin/
│   │   ├── workers/             # arq_app.py (WorkerSettings + heartbeat), ingestion_tasks.py (IngestionProcessor + inline runner)
│   │   └── main.py              # create_app() & app FastAPI
│   ├── alembic/                 # Migrasi schema + pgvector HNSW + FTS Indonesia
│   ├── scripts/seed_demo.py     # Seeding workspace demo & 2 PDF demo terindeks
│   ├── tests/                   # unit/, integration/, security/
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/                 # Halaman App Router & /api/health
│   │   ├── components/          # UI komponen, CitedAnswerText, PDF Viewer, Ops console
│   │   ├── lib/api/client.ts    # Fetch wrapper same-origin / NEXT_PUBLIC_API_BASE_URL + CSRF
│   │   └── types/
│   ├── e2e/                     # Uji perjalanan penuh Playwright Chromium
│   ├── tests/                   # Unit & component tests Vitest
│   └── next.config.ts           # Security headers & CSP connect-src
├── eval/                        # Golden dataset 40 kasus, runner & eval/results/live_comparison.md
├── docs/                        # Dokumentasi spesifikasi Phase 0–7 (01..20)
├── infra/                       # Dockerfile backend, worker, frontend
├── vercel.json                  # Orkestrasi Vercel Services (frontend + backend same-origin)
├── docker-compose.yml           # Stack lokal lengkap 7 service
└── README.md
```

---

## 4. Model Database (21 Tabel di `backend/app/db/models.py`)

| Modul | Tabel (`__tablename__`) | Peran Utama |
|---|---|---|
| **Auth** | `users`, `sessions` | Akun pengguna (hash Argon2id, `platform_role`) dan sesi token SHA-256 (`pasalai_session`). |
| **Workspaces** | `workspaces`, `workspace_members`, `workspace_invitations`, `audit_logs` | Pemisahan `PERSONAL` / `ORGANIZATION` / `DEMO`, keanggotaan + peran RBAC, token undangan, dan audit trail. |
| **Documents** | `documents`, `document_chunks`, `ingestion_jobs` | Metadata PDF/DOCX/XLSX/TXT, status state machine, embedding `Vector(1024)` + `fts_vector` (`TSVECTOR`), koordinat `bboxes` halaman (`0..1`), dan tracking job ingesti/retry. |
| **Chat & RAG** | `chat_sessions`, `chat_messages`, `citations`, `retrieval_traces` | Sesi percakapan per workspace, pesan user/assistant + status verifikasi, sitasi terikat ke chunk/halaman/bbox, dan jejak kandidat retrieval untuk inspector. |
| **Regulations** | `regulations`, `regulation_changes` | Katalog regulasi Indonesia (metadata JDIH, `key_articles_json`, sumber resmi) dan riwayat perubahan/pencabutan regulasi (`20261207_0003_v1`). |
| **Compliance** | `compliance_analyses`, `compliance_checklist_items` | Analisis kesenjangan SOP vs regulasi beserta status *human review* dan checklist remediasi lintas departemen (`20261207_0003_v1`). |
| **Billing** | `workspace_subscriptions`, `payment_transactions` | Langganan paket `FREE`/`PRO`/`TEAM`/`ENTERPRISE`, idempotency key checkout, riwayat invoice & webhook payload (`20261207_0003_v1`). |
| **Evaluation** | `eval_runs`, `eval_case_results` | Ringkasan dan hasil per kasus untuk perbandingan mode retrieval/evaluasi. |

---

## 5. Peta Modul API (`/api/v1`) & Rute Frontend

### Backend (`backend/app/main.py` → prefix `/api/v1`)
- **Health (`core/health.py`):** `GET /live`, `GET /ready` (mengecek Postgres, `pgvector`, `pg_catalog.indonesian`, Redis, Storage S3, serta status heartbeat ARQ worker sebagai info non-pemblokir).
- **Auth (`modules/auth/router.py`, `/auth/*`):** `/register`, `/login`, `/logout`, `/logout-all`, `/forgot-password`, `/reset-password`, `/me`, `/profile`, `/change-password`, `/account/delete`, `/sessions`, `DELETE /sessions/{session_id}`. Cookie `HttpOnly` (`SameSite=Lax`, `Secure` di staging/prod) + header `X-CSRF-Token` untuk mutasi.
- **Workspaces & Invitations (`modules/workspaces/router.py`):** CRUD `/workspaces`, `/workspaces/{id}/members`, `/workspaces/{id}/invitations`, `/workspaces/{id}/audit-logs`, serta `/invitations/accept` dan `/invitations/reject`.
- **Documents (`modules/documents/router.py`, `/workspaces/{id}/documents`):** `POST ""` (upload multipart PDF/DOCX/XLSX/TXT), `POST /uploads/init`, `POST /uploads/complete`, `POST /uploads/abort` (direct presigned S3 PUT untuk file `> 3.5 MB` hingga `25 MB` dengan token HMAC-SHA256 & pembersihan objek yatim), `GET ""`, `GET /{document_id}`, `PATCH /{document_id}`, `DELETE /{document_id}`, `GET /{document_id}/status`, `POST /{document_id}/retry`, `GET /{document_id}/view-url`, `GET /{document_id}/chunks/{chunk_id}`.
- **Chat, Ekspor & Feedback (`modules/chat/router.py`, `/workspaces/{id}`):** `POST /search`, CRUD `/chat/sessions`, `GET /chat/sessions/{session_id}/export?format=pdf|docx`, `GET /chat/messages/{message_id}/citations`, `POST`/`GET /chat/messages/{message_id}/feedback`, dan `POST /chat/sessions/{session_id}/messages` (SSE streaming).
- **Regulations (`modules/regulations/router.py`):** `GET/POST /regulations`, `GET /regulations/{id}`, `POST /regulations/{id}/changes`, dan `GET /workspaces/{id}/regulations/impact`.
- **Compliance & SOP (`modules/compliance/router.py`, `/workspaces/{id}/compliance`):** `GET/POST /analyses`, `PATCH /analyses/{id}/review`, `GET /analyses/{id}/export?format=pdf|docx`, `GET/POST /checklists`, `PATCH/DELETE /checklists/{item_id}`.
- **SaaS Billing & Webhooks (`modules/billing/router.py`):** `GET /billing/plans`, `POST /billing/webhooks/midtrans`, `POST /billing/webhooks/xendit`, `GET /workspaces/{id}/billing`, `POST /workspaces/{id}/billing/checkout`, `POST /workspaces/{id}/billing/cancel`, `GET /workspaces/{id}/billing/invoices/{transaction_id}`.
- **Public Demo (`modules/demo/router.py`, `/demo/*`):** `GET /documents`, `GET /documents/{document_id}/view-url`, `GET /prompts`, `POST /ask` (SSE streaming terisolasi di workspace `DEMO` tanpa login, rate-limited per IP).
- **Platform Ops & Admin (`modules/admin/router.py`, `/ops/*`):** `GET/POST /ingestion-jobs` (+ `/retry`), `GET /health-summary`, `GET/PATCH /users`, `GET/PATCH /workspaces`, `GET /usage-summary`, `GET /billing-overview` (strict `SUPER_ADMIN`), `GET /audit-logs`, `GET /config`, `GET /retrieval-traces`, `GET /eval-runs` (+ `/compare`, `/{run_id}`).

### Frontend (`frontend/src/app/`)
- **Publik:** `/` (Landing page), `/pricing` (Paket & harga IDR), `/demo` (Demo publik interaktif + PDF Viewer), `/login`, `/register`, `/forgot-password`, `/reset-password`, `/invitations/accept`, `/terms`, `/privacy`, `/ai-disclaimer`, `/data-retention`.
- **Workspace Pengguna:** `/app`, `/app/documents`, `/app/chat`, `/app/regulations`, `/app/compliance`, `/app/workspace`, `/app/billing`, `/app/settings`, `/console`.
- **Operasional Platform:** `/ops`, `/ops/inspector`, `/ops/evaluation`, `/ops/admin` (termasuk tab `Langganan & Tagihan`).
- **Route Handler Next.js:** `/api/health`.

---

## 6. Pipeline Ingesti & Grounded Hybrid RAG

1. **Ingesti PDF (`backend/app/workers/ingestion_tasks.py`):**
   - State machine: `QUEUED → PARSING → CHUNKING → EMBEDDING → INDEXED / FAILED`.
   - `parser.py` memvalidasi `%PDF-`, jumlah halaman, teks bermakna per halaman, mendeteksi PDF scan murni vs campuran, memangkas blok header/footer berulang, dan mengekstrak koordinat bounding box ternormalisasi (`0..1`).
   - `chunker.py` memecah dokumen dengan kesadaran struktur legal Indonesia (`BAB`, `Pasal`, `Ayat`, `section_path`, `target=520`, `max=750`, `overlap=70` token default) serta memetakan bounding box langsung per baris/blok pembentuk segmen (`_PageSegmentBuffer`, batas 24 bbox/chunk).
   - Indexing menulis vektor embedding (`1024`-dim) dan `tsvector` (`pg_catalog.indonesian` + fallback `simple`) secara atomik dalam transaksi DB.
2. **Retrieval, Verifikasi & Abstention (`backend/app/ai/`):**
   - Hybrid Retrieval mendukung `VECTOR_ONLY`, `FTS_ONLY`, `HYBRID_RRF`, dan `HYBRID_RRF_RERANK`; pada PostgreSQL menjalankan `embed_query()` (HTTP I/O) secara konkuren bersama FTS (`asyncio.gather`) dengan telemetri waktu rinci + `ttft_ms`.
   - **Evidence Gate & Verifier (`verifier.py`):** Verifikasi **fail-closed** 3 lapis (kepemilikan chunk/doc, validasi `page_start <= page_number <= page_end`, entailment, serta rekonsiliasi marker `[cN]` yatim); bila verifikasi gagal atau parsial, jawaban ditandai `PARTIAL` (`verifier_degraded=True`) dan tidak pernah dinaikkan menjadi `ANSWERED`.
3. **Baseline Evaluasi Emas 40 Kasus Sebelum Optimasi (`eval/results/live_comparison.md` — `HYBRID_RRF_RERANK`, `live_ai_stack`):**
   - Recall@5: **`1.0000`** | Precision@5: **`0.3638`** | MRR: **`0.9483`** | NDCG@5: **`0.9646`**
   - Evidence Sufficiency Rate: **`0.9250`** | Answer Correctness: **`0.8887`**
   - Faithfulness: **`0.9667`** | Citation Correctness: **`0.9655`** | Abstention Accuracy: **`0.9500`**
   - P50 Latency baseline: **`21,364.5 ms`** | P95 Latency baseline: **`27,662.4 ms`** *(benchmark ulang live AI stack pasca-paralelisasi masih menunggu eksekusi dengan kredensial API & PG16 aktif).*

---

## 7. Daftar Variabel Environment (Referensi Nama Kunci — Tanpa Rahasia)

Definisi lengkap divalidasi di `backend/app/core/config.py` dan template ada di `.env.example` (file `.env` lokal berada di `.gitignore` dan **tidak boleh di-commit**):

- **Aplikasi & Keamanan:** `APP_NAME`, `APP_ENV` (`development|test|staging|production`), `APP_VERSION`, `LOG_LEVEL`, `SECRET_KEY` (>= 32 karakter acak di staging/prod), `SESSION_COOKIE_NAME`, `SESSION_TTL_HOURS`, `COOKIE_SECURE`, `FRONTEND_BASE_URL`, `CORS_ORIGINS`, `NEXT_PUBLIC_API_BASE_URL` (`""` untuk same-origin di Vercel, `http://localhost:8000` lokal).
- **Database & Redis:** `DATABASE_URL` (PostgreSQL / Neon URL; otomatis dinormalisasi untuk `asyncpg`), `REDIS_URL` (`redis://` lokal atau `rediss://` TLS di Upstash), `WORKER_HEARTBEAT_TTL_SECONDS`.
- **Object Storage (S3 / MinIO / Neon Storage):** `S3_ENDPOINT_URL`, `S3_PUBLIC_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_NAME`, `S3_REGION`, `S3_USE_SSL`, `PRESIGNED_URL_TTL_SECONDS`.
- **Ingesti & FTS:** `INGESTION_MODE` (`"arq"` default lokal/worker; `"inline"` untuk serverless), `MAX_UPLOAD_SIZE_MB`, `MAX_PDF_PAGES`, `MIN_MEANINGFUL_CHARS_PER_PAGE`, `FTS_LANGUAGE_CONFIG`, `CHUNK_TARGET_TOKENS`, `CHUNK_MAX_TOKENS`, `CHUNK_OVERLAP_TOKENS`.
- **AI Providers:** `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_BASE_URL`, `EMBEDDING_DIMENSION`, `EMBEDDING_API_KEY`, `RERANKER_PROVIDER`, `RERANKER_MODEL`, `RERANKER_BASE_URL`, `RERANKER_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_BASE_URL`, `LLM_API_KEY`, `AI_MAX_RETRIES`, `LLM_INPUT_COST_PER_1M_USD`, `LLM_OUTPUT_COST_PER_1M_USD`.
- **Rate Limits, Email & Payment Gateways:** `AUTH_RATE_LIMIT_PER_MINUTE`, `DEMO_RATE_LIMIT_PER_MINUTE`, `UPLOAD_RATE_LIMIT_PER_MINUTE`, `CHAT_RATE_LIMIT_PER_MINUTE`, `EMAIL_DRIVER` (`dev` | `smtp` | `resend`; wajib `smtp` atau `resend` di `APP_ENV=production`), `EMAIL_FROM_ADDRESS`, `RESEND_API_KEY`, `SMTP_*`, `PAYMENT_PROVIDER` (`disabled` | `midtrans` | `xendit`), `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION`, `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`.

---

## 8. Status Verifikasi Terakhir & Batasan Operasional

- **Backend Lokal (`main`):** `ruff check app tests alembic` (`0` error), `ruff format --check app tests alembic` (`131` berkas rapi), `mypy app` (`0` isu di `95` berkas), `uv export --frozen --no-hashes --no-dev` (exit `0`), `pytest` (**`83 passed, 2 skipped`** meliputi unit, security, dan integrasi SQLite termasuk v1.0 regulations, compliance, billing/webhooks/quotas, dan Super Admin billing overview).
- **Frontend Lokal (`main`):** `npm run lint` (`0` warning/error), `npx tsc --noEmit` (`0` error), `vitest run` (**`15` berkas / `31 passed`**), `npm run build` (`30/30` halaman + route handler termasuk `/pricing`, `/app/regulations`, `/app/compliance`, `/app/billing`).
- **Branch Terisolasi (`feat/email-verification` @ `031a4c8`):** Terselaraskan rantai migrasi linier `20261207_0003_v1 -> 20261207_0003` (`uv run alembic heads` → 1 head linier), teruji (`84 passed, 2 skipped` backend; `15 files / 31 passed` frontend + `31/31` halaman build termasuk `/verify-email`). Siap merge pasca `alembic upgrade head` di Neon sesuai `docs/PRODUCTION_CUTOVER_CHECKLIST.md`.
- **Konfigurasi Eksternal & Validasi Pemilik yang Masih Dibutuhkan:**
  1. Eksekusi `alembic upgrade head` pada Neon Postgres produksi (`20261128_0002 -> 20261207_0003_v1 -> 20261207_0003` + merge `feat/email-verification`), konfigurasi `APP_ENV=production`, `EMAIL_DRIVER=resend|smtp`, aturan CORS `PUT` Neon Object Storage, dan kredensial live Midtrans/Xendit (`docs/PRODUCTION_CUTOVER_CHECKLIST.md`).
  2. Eksekusi benchmark live PG16 + Jina/Gemini pasca-paralelisasi serta `eval/ocr_benchmark.py` pada korpus >= 15 PDF scan legal Indonesia.
  3. Wawancara 8–10 pengguna target, pilot 5 organisasi (`docs/CUSTOMER_DISCOVERY_AND_PILOT.md`), dan review hukum formal dokumen legal publik.
