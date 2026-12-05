<div align="center">

<img src="frontend/src/app/icon.svg" alt="PasalAI Logo" width="88" />

<h3>PasalAI — Understand Every Document. Verify Every Answer.</h3>

[![PasalAI CI](https://github.com/briandicky09/PasalAI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/briandicky09/PasalAI/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Redis](https://img.shields.io/badge/Redis_7-ARQ_Worker-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com)

<p>
  <b><a href="https://pasalai.vercel.app">Live Demo</a></b> (<a href="https://pasalai.vercel.app/demo">/demo Publik</a>) •
  <a href="#fitur-utama">Fitur Utama</a> •
  <a href="#alur-pengguna--rag">Alur Pengguna</a> •
  <a href="#tech-stack--arsitektur">Tech Stack</a> •
  <a href="#cara-menjalankan">Cara Menjalankan</a> •
  <a href="#hasil-verifikasi-qa">Pengujian</a> •
  <a href="#dokumentasi">Dokumentasi</a>
</p>

[![Live on Vercel](https://img.shields.io/badge/Live_Demo-pasalai.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://pasalai.vercel.app)

</div>

---

## Tentang PasalAI

**PasalAI** adalah platform SaaS **Regulation & Document Intelligence** berbasis **Grounded AI** untuk individu dan organisasi di Indonesia.  
Aplikasi ini memungkinkan pengguna menyimpan dokumen PDF peraturan, SOP, dan kebijakan dalam workspace terisolasi, mengindeks struktur pasal/ayat secara otomatis, mengajukan pertanyaan dengan streaming SSE, memverifikasi setiap klaim jawaban lewat sitasi terikat halaman (*bound citation*), melompat langsung ke halaman sumber PDF di browser, atau menolak menjawab secara jujur (*honest abstention*) bila bukti di dokumen tidak mencukupi.

<div align="center">
  <img src="PasalAI%20Brand%20Identity%20Showcase.png" alt="PasalAI Showcase" width="820" />
</div>

---

## Fitur Utama

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Workspace, Ingesti &amp; Grounded AI</h3>
      <ul>
        <li><b>Auth &amp; Multi-Workspace</b>: Personal Workspace otomatis saat registrasi, Organization Workspace, undangan email + link penerimaan UI, sesi cookie <code>HttpOnly</code> + CSRF HMAC-SHA256, serta password hashing Argon2id.</li>
        <li><b>Pipeline Ingesti PDF</b>: State machine <code>QUEUED → PARSING → CHUNKING → EMBEDDING → INDEXED / FAILED</code> via ARQ worker, validasi magic bytes <code>%PDF-</code>, chunking sadar struktur <code>BAB</code>/<code>Pasal</code>/<code>Ayat</code>, dan deteksi PDF scan murni vs campuran per halaman.</li>
        <li><b>Hybrid RAG + Citation Verifier</b>: Pencarian <code>pgvector</code> + PostgreSQL FTS dual-config (<code>pg_catalog.indonesian</code> &amp; <code>pg_catalog.simple</code>) + RRF + Cross-Encoder Reranker + gerbang kecukupan bukti &amp; verifikasi klaim.</li>
        <li><b>Interactive PDF Citation Viewer</b>: Klik badge sitasi <code>[c1]</code> untuk membuka dokumen dari presigned URL privat berumur singkat dan langsung menuju halaman PDF terkait.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Keamanan, Demo Publik &amp; Ops Console</h3>
      <ul>
        <li><b>Isolasi Multi-Tenant &amp; RBAC</b>: Penegakan peran <code>WORKSPACE_OWNER</code>, <code>WORKSPACE_ADMIN</code>, dan <code>WORKSPACE_MEMBER</code> di backend serta suite uji anti-IDOR lintas workspace.</li>
        <li><b>Public Interactive Demo</b>: Ruang demo publik terisolasi (<code>/demo</code>) tanpa login dengan rate limit berbasis IP agar pengunjung dapat menguji alur tanya-jawab bersitasi secara aman.</li>
        <li><b>Ops Console &amp; Retrieval Inspector</b>: Pemantauan kesehatan sistem, antrean ingesti gagal/retry, jejak kandidat Hybrid RAG (<code>VECTOR</code>, <code>RRF</code>, <code>RERANK</code>) dengan redaksi konten privat untuk operator.</li>
        <li><b>Golden Evaluation Suite</b>: 40 kasus evaluasi emas (<code>eval/</code>) yang membandingkan mode <code>VECTOR_ONLY</code>, <code>HYBRID_RRF</code>, dan <code>HYBRID_RRF_RERANK</code> secara repeatable.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Alur Pengguna &amp; RAG

```mermaid
flowchart LR
    A["Register / Login\nPersonal & Org Workspace"] --> B["Upload PDF Privat\nMinIO / S3 Presigned"]
    B --> C["ARQ Worker Ingesti\nParse · Chunk Pasal · Embed"]
    C --> D["Hybrid Retrieval\npgvector + FTS Indonesian + RRF"]
    D --> E["Reranker & Evidence Gate\nCukup Bukti atau Abstain"]
    E --> F["Streaming SSE + Verifikasi Sitasi\nLompat ke Halaman PDF Sumber"]
```

---

## Tech Stack &amp; Arsitektur

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend Web** | Next.js `15` (App Router, standalone) • React `19` • TypeScript `5` (`strict`) • Tailwind CSS • Framer Motion • `react-pdf` / `pdfjs-dist` |
| **Backend API &amp; Worker** | Python `3.12+` • FastAPI • Pydantic v2 • SQLAlchemy Async + `asyncpg` • Alembic • ARQ Worker • PyMuPDF • Argon2id (`argon2-cffi`) |
| **Database &amp; Storage** | PostgreSQL `16` + `pgvector` (HNSW + `pg_catalog.indonesian` FTS) • Redis `7` • MinIO / S3-compatible private bucket |
| **AI Provider Abstraction** | `BaseEmbeddingProvider` (`openai_compatible`) • `BaseRerankerProvider` (`cohere_compatible`) • `BaseLLMProvider` (`openai_compatible`) |
| **Testing &amp; QA** | Pytest + `pytest-asyncio` • Ruff • Mypy `--strict` • Vitest + Testing Library • Playwright (Chromium) |
| **Infrastruktur** | Cloud Serverless: **Vercel Services** (Next.js + FastAPI `sin1`), **Neon Postgres** (`pgvector` + FTS `ap-southeast-1`), **Neon Object Storage**, **Upstash Redis** • Lokal: Docker Compose v2 &amp; GitHub Actions CI |

<details>
<summary><b>Struktur Direktori Monorepo</b></summary>

```text
PasalAI/
├── backend/                     # FastAPI Modular Monolith, Alembic migrations & ARQ worker
│   ├── app/
│   │   ├── ai/                  # Provider abstractions, PDF parser, legal chunker, retrieval, verifier
│   │   ├── core/                # Config, DB, Redis, Storage S3/MinIO, Security, Rate limit, Logging
│   │   ├── modules/             # auth, workspaces, documents, chat, demo, evaluation, admin
│   │   └── workers/             # ARQ WorkerSettings & ingestion_tasks
│   ├── scripts/                 # Local E2E server runner & utilitas
│   └── tests/                   # unit/, integration/, security/
├── frontend/                    # Next.js 15 App Router web app
│   ├── src/                     # app/, components/, lib/, types/
│   ├── e2e/                     # Playwright E2E journey tests
│   └── tests/                   # Vitest + Testing Library unit/UI tests
├── eval/                        # 40-case golden evaluation corpus, dataset & benchmark runner
├── infra/                       # Dockerfiles (non-root) untuk backend, worker & frontend
├── docs/                        # Dokumentasi spesifikasi Phase 0–7 & verifikasi pra-rilis
├── vercel.json                  # Konfigurasi Vercel Services (Next.js + FastAPI same-origin)
├── docker-compose.yml           # Development stack lengkap
└── docker-compose.prod.yml      # Production compose overrides
```

</details>

---

## Cara Menjalankan

### Live Demo Online (Serverless — Tanpa Setup Lokal)
- **Aplikasi Utama:** [https://pasalai.vercel.app](https://pasalai.vercel.app)
- **Demo Interaktif Publik:** [https://pasalai.vercel.app/demo](https://pasalai.vercel.app/demo) *(streaming SSE + sitasi + PDF Viewer langsung ke Neon Object Storage)*
- Dijalankan pada satu origin lewat **Vercel Services** (`vercel.json`, Beta), dengan **Neon Postgres (`pgvector`)**, **Neon Object Storage**, **Upstash Redis**, dan mode `INGESTION_MODE=inline` untuk ingesti PDF langsung tanpa worker terpisah.

### Opsi 1 — Stack Penuh via Docker Compose (PostgreSQL + pgvector, Redis, MinIO, Mailpit)
```powershell
git clone https://github.com/briandicky09/PasalAI.git
cd PasalAI
Copy-Item .env.example .env   # Isi EMBEDDING_*, RERANKER_*, LLM_* bila memakai AI eksternal
docker compose up -d --build
```
- Aplikasi Web: `http://localhost:3000`
- Swagger API Docs: `http://localhost:8000/api/docs`
- Mailpit UI: `http://localhost:8025` | MinIO Console: `http://localhost:9001`

### Opsi 2 — Mode Pengembangan Lokal Terpisah
1. **Backend (`/backend`):**
   ```powershell
   cd backend
   uv sync --frozen
   .venv\Scripts\uvicorn.exe app.main:app --reload
   ```
2. **Frontend (`/frontend`):**
   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

---

## Hasil Verifikasi QA

- **GitHub Actions CI (`5/5` jobs passing):** Terverifikasi di runner Ubuntu dengan PostgreSQL 16 + `pgvector`, FTS `pg_catalog.indonesian`, Redis 7 + uji live daemon **ARQ worker** (`worker_health_ping` &amp; heartbeat), MinIO, Mailpit SMTP, Playwright Chromium E2E, serta validasi `docker compose` &amp; build 3 image non-root (`backend`, `worker`, `frontend`).
- **Backend Static, Audit &amp; Test Suite (`/backend`):** `ruff format --check .` &amp; `ruff check .` (`0` masalah), `mypy app` (`0` error di 74 berkas), serta `pytest` (`50 passed` untuk unit, security &amp; integration SQLite termasuk uji `INGESTION_MODE=inline`; suite penuh PG16/Redis/MinIO/Mailpit di [ci.yml](.github/workflows/ci.yml)).
- **Frontend Build, Audit &amp; Test Suite (`/frontend`):** ESLint (`0` warnings/errors), `tsc --noEmit` (`0` error), Vitest `5.1.2` (`13 files / 23 tests passed`), `next build` (`22/22` static pages), serta `npm audit --omit=dev` &amp; `npm audit` penuh (`0 vulnerabilities`).
- **Playwright Chromium E2E:** Skenario penuh registrasi → unggah PDF 2 halaman → tunggu `INDEXED` → chat bersitasi → navigasi PDF Viewer ke Halaman 2 → verifikasi batas akses `/ops` (`1 passed`).
- **Live-AI Golden Evaluation (40 Kasus, `HYBRID_RRF_RERANK`):** Terverifikasi pada `live_ai_stack` (`jina-embeddings-v3`, `jina-reranker-v2-base-multilingual`, `gemini-3.5-flash-lite`) dengan Recall@5 **`1.0000`**, MRR **`0.9483`**, NDCG@5 **`0.9646`**, Faithfulness **`0.9667`**, Citation Correctness **`0.9655`**, dan Abstention Accuracy **`0.9500`** ([eval/results/live_comparison.md](eval/results/live_comparison.md)).

---

## Dokumentasi

- [docs/README.md](docs/README.md) — Indeks dokumentasi Phase 0–7, keputusan produk terkunci &amp; assumptions register.
- [docs/02-system-architecture.md](docs/02-system-architecture.md) — Arsitektur Modular Monolith, ARQ Worker &amp; isolasi multi-tenant.
- [docs/07-ai-rag-pipeline.md](docs/07-ai-rag-pipeline.md) — Arsitektur Hybrid RAG, RRF, Evidence Gate &amp; Citation Verification.
- [eval/README.md](eval/README.md) — Metodologi &amp; runner evaluasi 40 kasus golden dataset.

<div align="center">
  <br />
  <img src="frontend/src/app/icon.svg" alt="PasalAI Icon" width="40" />
  <br />
  <sub>Built with Next.js 15 &amp; FastAPI — PasalAI Regulation &amp; Document Intelligence</sub>
</div>
