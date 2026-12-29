<div align="center">
  <img src="frontend/src/app/icon.svg" alt="PasalAI Logo" width="72" />
  <h1>PasalAI</h1>
  <p><strong>Regulation &amp; Document Intelligence SaaS — Understand Every Document. Verify Every Answer.</strong></p>
  <p>
    <a href="https://pasalai.vercel.app">Live Application</a> ·
    <a href="https://pasalai.vercel.app/demo">Public Interactive Demo</a> ·
    <a href="https://github.com/briandicky09/PasalAI/actions/workflows/ci.yml">CI Status</a> ·
    <a href="docs/README.md">Architecture &amp; Specs</a>
  </p>
</div>

---

## Project Overview

**PasalAI** is a multi-tenant **Regulation & Document Intelligence** platform built with **Grounded AI**. Users can upload Indonesian regulations, SOPs, and internal policies into isolated workspaces, automatically parse structural clauses (`BAB` / `Pasal` / `Ayat`), ask natural-language questions via Server-Sent Events (SSE), inspect page-bound citations directly in an interactive PDF viewer, or receive an explicit **honest abstention** when supporting evidence is insufficient.

- **Live Deployment:** [pasalai.vercel.app](https://pasalai.vercel.app)
- **Public Interactive Demo:** [pasalai.vercel.app/demo](https://pasalai.vercel.app/demo)

---

## Features

- **Workspace Isolation & RBAC:** Automatic personal workspaces on registration, organization workspaces with email invitations, `HttpOnly` cookie sessions with HMAC-SHA256 CSRF protection, Argon2id password hashing, and backend role enforcement (`WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, `WORKSPACE_MEMBER`).
- **Structure-Aware Ingestion Pipeline:** Supports text-based PDF, DOCX, XLSX, and UTF-8 TXT files with magic-byte validation, VBA macro screening, legal structure chunking (`BAB` / `Pasal` / `Ayat`), and pluggable OCR providers.
- **Hybrid RAG & Citation Verification:** Combines `pgvector` dense retrieval with dual PostgreSQL full-text search (`pg_catalog.indonesian` and `pg_catalog.simple`), Reciprocal Rank Fusion (RRF), cross-encoder reranking, an evidence sufficiency gate, and claim-level citation verification.
- **Interactive PDF Citation Viewer:** Clicking any `[cN]` citation badge opens a short-lived presigned URL to the private document and jumps straight to the cited page.
- **Regulation Library & SOP Compliance:** Indonesian regulation catalog (`/app/regulations`), SOP impact tracking, gap analysis with human review checklists, and PDF/DOCX compliance report export (`/app/compliance`).
- **Public Demo, SaaS Plans & Billing:** Isolated public sandbox (`/demo`), quota-enforced plans (`/pricing`), Midtrans & Xendit checkout/webhook integration (`/app/billing`), and a platform operations console (`/ops`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router, standalone), React 19, TypeScript 5 (strict), Tailwind CSS, Framer Motion, `react-pdf` / `pdfjs-dist` |
| **Backend & Worker** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy Async + `asyncpg`, Alembic, ARQ Worker, PyMuPDF, Argon2id (`argon2-cffi`) |
| **Database & Storage** | PostgreSQL 16 + `pgvector` (HNSW + Indonesian FTS), Redis 7, MinIO / S3-compatible private bucket |
| **AI Provider Abstractions** | `BaseEmbeddingProvider` (`openai_compatible`), `BaseRerankerProvider` (`cohere_compatible`), `BaseLLMProvider` (`openai_compatible`) |
| **Testing & QA** | Pytest, `pytest-asyncio`, Ruff, Mypy (`--strict`), Vitest, React Testing Library, Playwright (Chromium) |
| **Deployment** | Cloud: Vercel Services (Next.js + FastAPI), Neon Postgres (`pgvector`), Neon Object Storage, Upstash Redis · Local: Docker Compose v2 & GitHub Actions CI |

---

## Screenshots

| Landing Page | Public Interactive Demo (`/demo`) |
| :---: | :---: |
| ![PasalAI Landing Page](docs/screenshots/landing.png) | ![PasalAI Public Demo](docs/screenshots/demo.png) |

| Pricing & Plans (`/pricing`) |
| :---: |
| ![PasalAI Pricing Page](docs/screenshots/pricing.png) |

---

## System Architecture

```mermaid
flowchart LR
    U[User / Browser] --> FE["Next.js 15 Frontend (App Router, React 19)"]
    FE -->|"REST / SSE + HttpOnly Cookie + CSRF"| API["FastAPI Backend (Modular Monolith)"]
    API --> PG["PostgreSQL 16 + pgvector (HNSW + Indonesian FTS)"]
    API --> RD["Redis 7 (Rate Limits, Queue)"]
    API --> S3["MinIO / S3 Private Bucket (Presigned URLs)"]
    RD --> WK["ARQ Worker (PDF/DOCX/XLSX Parsing, Legal Chunking)"]
    WK --> S3
    WK --> PG
    API --> AI["AI Providers (Embedding, Reranker, LLM)"]
    WK --> AI
```

---

## Installation

### Option 1 — Docker Compose (Full Stack: PostgreSQL + pgvector, Redis, MinIO, Mailpit)

```powershell
git clone https://github.com/briandicky09/PasalAI.git
cd PasalAI
Copy-Item .env.example .env
docker compose up -d --build
```

- Web Application: `http://localhost:3000`
- Swagger API Docs: `http://localhost:8000/api/docs`
- Mailpit UI: `http://localhost:8025`
- MinIO Console: `http://localhost:9001`

### Option 2 — Local Development (Separate Backend & Frontend)

```powershell
# 1. Backend API
cd backend
uv sync --frozen
.venv\Scripts\uvicorn.exe app.main:app --reload

# 2. Frontend Web (new terminal)
cd frontend
npm ci
npm run dev
```

---

## Environment Configuration

Copy `.env.example` to `.env` before running locally. Key variables defined in [`.env.example`](.env.example):

| Variable Group | Key Variables | Description / Default |
| :--- | :--- | :--- |
| **Application** | `APP_NAME`, `APP_ENV`, `SECRET_KEY`, `LOG_LEVEL` | App metadata and signing secret (`>= 32` chars in staging/prod) |
| **PostgreSQL** | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL` | PostgreSQL 16 + `pgvector` async DSN (`postgresql+asyncpg://...`) |
| **Redis & Worker** | `REDIS_URL`, `WORKER_HEARTBEAT_TTL_SECONDS`, `INGESTION_MODE` | Redis URL and ingestion mode (`arq` for worker, `inline` for serverless) |
| **S3 / MinIO** | `S3_ENDPOINT_URL`, `S3_PUBLIC_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_NAME`, `PRESIGNED_URL_TTL_SECONDS` | Private object storage and presigned URL TTL (`120s`) |
| **Document & FTS** | `MAX_UPLOAD_SIZE_MB`, `MAX_PDF_PAGES`, `MIN_MEANINGFUL_CHARS_PER_PAGE`, `FTS_LANGUAGE_CONFIG` | Upload limits (`25 MB`, `300` pages) and `pg_catalog.indonesian` |
| **AI Providers** | `EMBEDDING_*`, `RERANKER_*`, `LLM_*`, `OCR_PROVIDER` | Pluggable embedding, reranker, LLM, and optional OCR endpoints/keys |
| **Web & Rate Limits** | `CORS_ORIGINS`, `FRONTEND_BASE_URL`, `NEXT_PUBLIC_API_BASE_URL`, `INTERNAL_API_BASE_URL`, `*_RATE_LIMIT_PER_MINUTE` | Origin URLs and per-minute rate limits (`auth`, `demo`, `upload`, `chat`) |
| **Email & Billing** | `EMAIL_DRIVER`, `SMTP_*`, `RESEND_API_KEY`, `PAYMENT_PROVIDER`, `MIDTRANS_*`, `XENDIT_*` | `dev`/`smtp`/`resend` mailer and optional `midtrans`/`xendit` billing |

---

### Embedding provider contract

Each batch must return one numeric vector per input with unique zero-based integer indices. The adapter restores input order and checks vector dimensions and finite values before retrieval or indexing. Malformed batches return a service error instead of pairing a partial response with document chunks.

Transport failures and HTTP 429, 500, 502, 503 and 504 use the configured retry budget. For HTTP 401, check the provider credentials before retrying. From the backend directory, run `python -m pytest tests/unit/test_embedding_contract.py` to test the contract offline. These tests do not measure retrieval accuracy.

## Usage

1. **Try without registration:** Visit `/demo` (locally or at [pasalai.vercel.app/demo](https://pasalai.vercel.app/demo)) to test grounded Q&A, bound PDF citations, and abstention behavior on sample regulations.
2. **Workspace workflow:** Register at `/register`, create or switch between Personal and Organization workspaces, upload PDF/DOCX/XLSX/TXT files, wait for `INDEXED` status, and query documents in the AI Assistant with clickable `[cN]` PDF page references.
3. **Compliance & Admin:** Manage regulations at `/app/regulations`, run SOP gap analyses at `/app/compliance`, or inspect platform telemetry and ingestion queues at `/ops` (requires platform operator/admin role).

---

## Testing

### Verified Locally in Audit Session (`frontend/`)

```powershell
cd frontend
npm ci
npm run lint        # ✔ No ESLint warnings or errors
npx tsc --noEmit    # Exit code 0 (0 TypeScript errors)
npm test            # Vitest v5.1.2: 15 test files passed, 31 tests passed
```

### Full CI & Golden Evaluation Suite (`.github/workflows/ci.yml` & `eval/`)

```powershell
# Backend lint, typecheck & pytest (requires PostgreSQL 16 + pgvector, Redis, MinIO)
cd backend
uv run ruff check .
uv run ruff format --check .
uv run mypy app
uv run pytest -v

# Playwright Chromium E2E
cd frontend
npm run test:e2e
```

- **GitHub Actions CI (`.github/workflows/ci.yml`):** 5-job pipeline (`backend-quality`, `backend-test` against PG16+pgvector/Redis/ARQ/MinIO/Mailpit, `frontend-quality-and-test`, `e2e-chromium`, and `docker-compose-validate`).
- **Golden Evaluation (`eval/results/live_comparison.md`):** 40-case benchmark comparing `VECTOR_ONLY`, `HYBRID_RRF`, and `HYBRID_RRF_RERANK` modes.

---

## Project Structure

```text
PasalAI/
├── backend/                    # FastAPI modular monolith, Alembic migrations, ARQ worker & pytest suite
│   ├── app/ai/                 # Provider abstractions, PDF parser, legal chunker, hybrid retrieval, verifier
│   ├── app/core/               # Config, DB, Redis, S3/MinIO storage, security, rate limiting
│   ├── app/modules/            # auth, workspaces, documents, chat, demo, regulations, compliance, billing, admin
│   ├── app/workers/            # ARQ WorkerSettings & ingestion tasks
│   └── tests/                  # unit/, integration/, security/
├── frontend/                   # Next.js 15 App Router web app
│   ├── src/                    # app/, components/, lib/, types/
│   ├── e2e/                    # Playwright E2E journey tests
│   └── tests/                  # Vitest + Testing Library tests
├── eval/                       # 40-case golden evaluation corpus, dataset & benchmark runner
├── infra/docker/               # Non-root Dockerfiles for backend, worker & frontend
├── docs/                       # Architecture specs, QA audits & captured screenshots
├── vercel.json                 # Vercel Services (Next.js + FastAPI same-origin)
└── docker-compose.yml          # Full local development stack
```

---

## Author

**Brian Dicky** — Informatics Student at UPN "Veteran" Jawa Timur  
- GitHub: [github.com/briandicky09](https://github.com/briandicky09)  
- LinkedIn: [linkedin.com/in/briandicky](https://www.linkedin.com/in/briandicky/)
