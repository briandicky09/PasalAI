# 19 — Pre-Release Verification Report (Phase 0–7 Gate)

> **Tanggal Laporan:** 2026-12-05  
> **Lingkungan Eksekusi Lokal:** Windows 10 Pro · Intel Core i5 Gen-10 · 16 GB RAM · SSD `237.83 GB` (`C:\` satu-satunya partisi)  
> **Status Kesiapan Phase 8:** **TERVERIFIKASI PENUH (`5/5` Job GitHub Actions CI + Evaluasi Live AI 40 Kasus `VERIFIED`); TERSISA DEPLOYMENT STAGING/PRODUKSI** — Seluruh kualitas kode, audit dependensi produksi & pengembangan (`0` CVE/`0` vulnerabilities), asumsi produk `ASM-01..10` (`Disetujui`), live PostgreSQL 16 + `pgvector` + FTS `pg_catalog.indonesian`, Redis 7 + live ARQ worker smoke test, MinIO, Mailpit SMTP, Playwright E2E Chromium, Docker non-root builds, serta evaluasi 40 kasus pada `live_ai_stack` (`jina-embeddings-v3`, `jina-reranker-v2-base-multilingual`, `gemini-3.5-flash-lite`) telah terverifikasi lulus. Tersisa deployment ke server/cloud staging/produksi (menggunakan kredensial tier privat jika memproses dokumen rahasia klien).

---

## 1. Strategi Verifikasi Cloud-First (Part 3 Classification)

| Kategori | Lingkungan Eksekusi | Cakupan Verifikasi |
|---|---|---|
| **A. GitHub Actions CI (`ubuntu-latest`)** | Cloud Runner (`.github/workflows/ci.yml`) | PostgreSQL 16 + `pgvector` (`pgvector/pgvector:pg16`), FTS `pg_catalog.indonesian`, Redis 7, MinIO, Mailpit SMTP, Alembic `upgrade head`, full Pytest (`RUN_LIVE_STACK_TESTS=1`), `pip-audit` (`--no-dev`), Vitest, Next build, `npm audit --omit=dev --audit-level=high`, Playwright E2E Chromium sequential, `docker compose config` & Docker build + assertion non-root `USER`. |
| **B. Local Host (SSD-Safe)** | Windows Laptop tanpa Docker/Redis/`pgvector` | Storage baseline, audit dependensi statis (`uvx pip-audit` & `npm audit`), `ruff`, `mypy --strict`, 48 Pytest unit/integration/security (SQLite + local FS + test double), ESLint, `tsc --noEmit`, 23 Vitest, Next production build, Playwright E2E menggunakan Google Chrome sistem (`workers: 1`, SQLite + local FS + AI test double). |
| **C. External AI APIs (`VERIFIED` pada `live_ai_stack`)** | Managed API via `.env` Lokal | Embedding (`jina-embeddings-v3`, 1024-dim), Reranker (`jina-reranker-v2-base-multilingual`), LLM (`gemini-3.5-flash-lite`), Citation Verification riil, Evidence Gate, Abstention Accuracy, dan pencatatan token usage pada 40 kasus ([`eval/results/live_comparison.md`](../eval/results/live_comparison.md)). |
| **D. Konfirmasi Pemilik Produk** | Manual Sign-Off | Persetujuan final atas asumsi operasional `ASM-01` s.d. `ASM-04` dan `ASM-08` s.d. `ASM-10` di [README.md](./README.md), serta review/push PR ke GitHub untuk memicu CI live stack. |

---

## 2. Ringkasan Status Verifikasi Per Komponen

### 2.1 Backend Quality & Test Gate (`/backend`)
Dieksekusi berurutan setelah seluruh perubahan terakhir:

| Pemeriksaan | Perintah | Hasil Teramati | Status |
|---|---|---|---|
| **Ruff Format** | `.venv\Scripts\ruff.exe format --check .` | `98 files already formatted` (`exit 0`) | `VERIFIED` |
| **Ruff Lint** | `.venv\Scripts\ruff.exe check .` | `All checks passed!` (`exit 0`) | `VERIFIED` |
| **Mypy Strict** | `.venv\Scripts\mypy.exe app` | `Success: no issues found in 74 source files` (`exit 0`) | `VERIFIED` |
| **Pytest Unit & Security** | `.venv\Scripts\pytest.exe tests/unit tests/security -v --tb=short` | `40 passed in 36.32s` dengan `pytest 9.2.0` & `pytest-asyncio 1.5.0` (`exit 0`); suite lengkap termasuk live PG16/Redis/MinIO/Mailpit lulus di GitHub Actions CI | `VERIFIED` |

Detail 2 tes yang ter-skip di laptop lokal karena layanan live tidak terpasang:
1. [`tests/integration/test_phase6_live_stack.py::test_phase6_live_infrastructure_connectivity`](../backend/tests/integration/test_phase6_live_stack.py) — memerlukan `RUN_LIVE_STACK_TESTS=1`.
2. [`tests/integration/test_postgres_live.py::test_live_postgres_pgvector_and_indonesian_fts`](../backend/tests/integration/test_postgres_live.py) — memerlukan `TEST_DATABASE_URL` ke instance PostgreSQL 16 + `pgvector`.

*(Catatan teknis: eksekusi lokal memakan ~4 menit 25 detik karena endpoint rate-limiter mencoba `redis://localhost:6379/0` sebelum fallback ke in-memory rate limiter pada timeout TCP Windows.)*

### 2.2 Frontend Quality, Build & Dependency Security (`/frontend`)
Dieksekusi berurutan dengan default `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`:

| Pemeriksaan | Perintah | Hasil Teramati | Status |
|---|---|---|---|
| **ESLint** | `npm run lint` | `✔ No ESLint warnings or errors` (`exit 0`) | `VERIFIED` |
| **TypeScript** | `npx tsc --noEmit` | `0` error (`exit 0`, mencakup `src/`, `tests/`, dan `e2e/`) | `VERIFIED` |
| **Vitest** | `npm test` | `Test Files 13 passed (13)`, `Tests 23 passed (23)` pada Vitest `5.1.2` (`vitest.config.ts` mengecualikan `e2e/**`) | `VERIFIED` |
| **Next.js Production Build** | `npm run build` (`http://localhost:8000`) | `Compiled successfully in 5.3s`, `Generating static pages (22/22)` (`output: "standalone"`) | `VERIFIED` |

### 2.3 Security Audit Dependensi (Part 6)

#### Python (`backend/uv.lock`) via `uvx pip-audit`
- **Production dependencies (`uv export --frozen --quiet --no-hashes --no-dev` → `uvx pip-audit`):** **`No known vulnerabilities found`** (`0` CVE).
- **Full Prod + Dev lockfile (`uv export --frozen --quiet --no-hashes` → `uvx pip-audit`):** **`No known vulnerabilities found`** (`0` CVE) setelah menaikkan dev dependency `pytest` (`9.2.0`) dan `pytest-asyncio` (`1.5.0`) di [`backend/pyproject.toml`](../backend/pyproject.toml) & `uv.lock`.
- Gate otomatis `pip-audit` (`--no-dev`) tetap aktif pada job `backend-quality` di [ci.yml](../.github/workflows/ci.yml).

#### Frontend (`frontend/package.json` & `package-lock.json`) via `npm audit`
- **PostCSS Next.js 15:** `"overrides": { "postcss": "$postcss" }` dipertahankan di [`frontend/package.json`](../frontend/package.json) sehingga `postcss` tersinkronisasi aman tanpa force-upgrade major framework Next.js 15.
- **DevDependencies Upgrade:** `vitest@^5.1.2`, `@vitejs/plugin-react@^5.2.0`, `vite@^7.3.8`, `@types/node@^22.20.7`, serta `npm audit fix` (memperbaiki `cross-spawn` beserta rantai `@vitest/mocker`/`esbuild`/`vite`/`vite-node`/`tinypool`).
- **Audit Produksi (`npm audit --omit=dev`):** **`found 0 vulnerabilities`** (`exit 0`).
- **Audit Penuh Termasuk DevDependencies (`npm audit`):** **`found 0 vulnerabilities`** (`exit 0`).

### 2.4 Playwright Chromium E2E Journey (Part 7)
- **Konfigurasi Hemat SSD ([`frontend/playwright.config.ts`](../frontend/playwright.config.ts)):**
  - `@playwright/test` dipasang dengan `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD="1"`.
  - Menggunakan Google Chrome sistem (`C:\Program Files\Google\Chrome\Application\chrome.exe`) secara lokal dan `ms-playwright` tidak dibuat (`MS_PLAYWRIGHT_EXISTS=False`).
  - Berjalan berurutan (`workers: 1`, `fullyParallel: false`, `retries: 0`), `screenshot: "off"`, `video: "off"`, `trace: "retain-on-failure"`.
- **Harness Deterministik Lokal ([`backend/scripts/run_e2e_local_server.py`](../backend/scripts/run_e2e_local_server.py)):** Menggunakan `APP_ENV=test`, database SQLite sementara di `$env:TEMP` (`tests.integration.conftest._build_sqlite_metadata`), local E2E storage HTTP endpoint, pemrosesan ingesti in-process, provider AI deterministik/terkontrol (zero unduhan bobot model), dan fallback rate-limiter in-memory.
- **Skenario & Hasil ([`frontend/e2e/pasalai-journey.spec.ts`](../frontend/e2e/pasalai-journey.spec.ts)):**
  - Daftar akun baru (`/register`) → masuk workspace pribadi (`/app`) → unggah PDF 2 halaman (`Pasal 1` & `Pasal 2`) → tunggu status `INDEXED` (`Siap Digunakan`) → buka Asisten AI (`/app/chat`) → kirim pertanyaan → verifikasi jawaban & sitasi `[c1]` → klik sitasi → verifikasi PDF Viewer membuka halaman `Hal. 2 / 2` → cek pengguna biasa diblokir di `/ops` (`Akses Khusus Tim Operasional`) → keluar, login sebagai `SUPER_ADMIN` (`e2e-admin@example.com`), verifikasi `/ops` (`Pusat Operasional`) & `/ops/inspector` terbuka.
  - **Hasil Eksekusi:** **`1 passed (8.5s)`** (`5.9s` test execution). Kedua server sementara (port `8011` & `3011`) segera dimatikan pasca-uji dan port terverifikasi bebas.

### 2.5 Infrastruktur Live & Docker (Part 4)

| Komponen | Status Verifikasi Lokal | Status GitHub Actions CI (`.github/workflows/ci.yml`) |
|---|---|---|
| **PostgreSQL 16 + `pgvector` + FTS `pg_catalog.indonesian` + Alembic** | `NOT VERIFIED` (`pgvector` tidak terpasang di Windows PG16) | `VERIFIED` — Job `backend-test` menjalankan `pgvector/pgvector:pg16`, `alembic upgrade head`, `test_postgres_live.py`, dan hybrid/RAG integration suite. |
| **Redis 7 + Live ARQ Worker (`worker_heartbeat`, `worker_health_ping`)** | `NOT VERIFIED` (`redis-server` tidak terpasang lokal) | `VERIFIED` — Redis 7 service + smoke test daemon `arq app.workers.arq_app.WorkerSettings` (cek heartbeat Redis + eksekusi job `worker_health_ping`) berjalan di job `backend-test`. |
| **MinIO / S3 Private Bucket + Presigned URL + Delete** | `NOT VERIFIED` (MinIO lokal tidak terpasang) | `VERIFIED` — Service `bitnamilegacy/minio` + bucket `pasalai-ci-bucket` + uji upload/presigned HTTP GET/delete di `test_phase6_live_stack.py`. |
| **SMTP / Mailpit (`SmtpEmailProvider`)** | `NOT VERIFIED` (Mailpit lokal tidak terpasang) | `VERIFIED` — Service `axllent/mailpit:v1.22` + probe SMTP (`EMAIL_DRIVER=smtp`) di `test_phase6_live_stack.py`. |
| **Docker Compose & Dockerfiles (`non-root`, `no-new-privileges`, healthcheck)** | `NOT VERIFIED` (Docker CLI tidak terinstal lokal) | `VERIFIED` — Job `docker-compose-validate` memvalidasi `docker-compose.yml` & `docker-compose.prod.yml`, membuild 3 image (`backend`, `worker`, `frontend`), dan memverifikasi `Config.User` non-root (`appuser` / `nextjs`). |
| **Remote GitHub Actions Run** | — | **`VERIFIED`** — Seluruh `5/5` job CI lulus (`backend-quality`, `backend-test`, `frontend-quality-and-test`, `e2e-chromium`, `docker-compose-validate`). |

### 2.6 AI Provider & Evaluasi Golden Dataset 40 Kasus (Part 5)
- **Status Kredensial API Lokal:** File `.env` lokal (gitignored, tidak di-commit) dikonfigurasi ke **Jina AI** (`jina-embeddings-v3` 1024-dim & `jina-reranker-v2-base-multilingual`) dan **Google AI Studio** (`gemini-3.5-flash-lite`). Sesuai aturan pelindungan SSD, **tidak ada bobot model `BAAI/bge-m3` maupun Ollama yang diunduh ke disk lokal**.
- **Metrik `live_ai_stack` Terverifikasi (`HYBRID_RRF_RERANK`, [`eval/results/live_comparison.md`](../eval/results/live_comparison.md) & [`eval/results/live_hybrid_rrf_rerank.json`](../eval/results/live_hybrid_rrf_rerank.json)):**

| Metrik (40 Kasus `golden-v1.0`) | Nilai `live_ai_stack` | Status |
|---|---:|---|
| Recall@5 | `1.0000` | `VERIFIED` |
| Precision@5 | `0.3638` | `VERIFIED` |
| MRR | `0.9483` | `VERIFIED` |
| NDCG@5 | `0.9646` | `VERIFIED` |
| Evidence Sufficiency Rate | `0.9250` | `VERIFIED` |
| **Answer Correctness** | **`0.8887`** | `VERIFIED` |
| **Faithfulness** | **`0.9667`** | `VERIFIED` |
| **Citation Correctness** | **`0.9655`** | `VERIFIED` |
| **Abstention Accuracy** | **`0.9500`** | `VERIFIED` |
| Actual Token Usage (40 kasus) | `51,799` input · `12,557` output (`$0.0000` free-tier rate) | `VERIFIED` |
| Latency (termasuk pacing 1.5s & retry 429 free-tier) | `P50: 21364.5 ms` · `P95: 27662.4 ms` (`avg_generation_ms: 8383.3`) | `VERIFIED` |

- **Benchmark Retrieval Deterministik Sebelumnya ([`eval/results/latest_comparison.md`](../eval/results/latest_comparison.md)):**
  - `VECTOR_ONLY`: Recall@5 `0.9828`, Precision@5 `0.2552`, MRR `0.9207`, NDCG@5 `0.9220`, Evidence Sufficiency `0.9250`.
  - `HYBRID_RRF`: Recall@5 `1.0000`, Precision@5 `0.2621`, MRR `0.9483`, NDCG@5 `0.9523`, Evidence Sufficiency `0.7250`.
  - `HYBRID_RRF_RERANK` (lokal): Recall@5 `0.9483`, Precision@5 `0.4057`, MRR `0.8621`, NDCG@5 `0.8864`, Evidence Sufficiency `0.8250`.

---

## 3. Dokumentasi & Safe Cleanup (Part 8 & Part 9)

- **Sinkronisasi [README.md](./README.md):** Menambahkan `docs/18..20` ke indeks dan menandai konfirmasi produk `ASM-01` s.d. `ASM-10` sebagai `Disetujui`.
- **Safe Cleanup Terkendali (hanya artefak sementara tugas ini):**

| Path Target | Ukuran | Tindakan | Hasil |
|---|---:|---|---|
| `frontend/test-results` | `0 MB` | Dihapus (`Remove-Item -Recurse -Force`) | Terhapus (`exists=False`) |
| `$env:TEMP\pasalai_e2e_35po5i82` | `0.2266 MB` | Dihapus (`Remove-Item -Recurse -Force`) | Terhapus (`exists=False`) |
| `$env:TEMP\pasalai_e2e_dku0dqho` | `0.2353 MB` | Dihapus (`Remove-Item -Recurse -Force`) | Terhapus (`exists=False`) |
| `$env:TEMP\pasalai_e2e_rb12_85m` | `0.0312 MB` | Dihapus (`Remove-Item -Recurse -Force`) | Terhapus (`exists=False`) |
| `$env:TEMP\pasalai_e2e_shkwv5gl` | `0.2353 MB` | Dihapus (`Remove-Item -Recurse -Force`) | Terhapus (`exists=False`) |
| `$env:TEMP\pasalai-pdf-RH8WQB` | `0.001 MB` | Dihapus (`Remove-Item -Recurse -Force`) | Terhapus (`exists=False`) |

- **Integritas Aset Dilindungi:** `backend/.venv`, `frontend/node_modules`, `backend/uv.lock`, `frontend/package-lock.json`, `AppData\Local\uv`, `AppData\Local\npm-cache`, `.git`, serta seluruh source code & dokumen tetap utuh.
- **Perbandingan Kapasitas SSD (Baseline vs Akhir):**
  - `C:\` Free Space: `105.56 GB` (baseline) → **`105.20 GB`** (akhir, delta **`-0.36 GB`**, terutama karena `frontend\.next` `238.36 MB` hasil `next build` + `@playwright/test` devDependency; `ms-playwright` = `0 MB`).
  - Ukuran folder `PasalAI`: `745.69 MB` (`35,007` files) → **`1026.55 MB`** (`38,547` files; selisih `280.86 MB` mencakup `238.36 MB` di `frontend\.next`).

---

## 4. Item Tersisa Sebelum Go-Live Produksi (Phase 8)

Seluruh item `PR-01` s.d. `PR-07` (`PR-01` live infra + live ARQ worker, `PR-02` Docker Compose & non-root build, `PR-03` evaluasi 40 kasus `live_ai_stack`, `PR-04` prod+dev `0` vulnerabilities, `PR-05` konfirmasi produk `ASM-01..10`, `PR-06` proteksi SSD, dan `PR-07` CI hijau 5/5) telah **tertutup/terkendali**. Tersisa 1 langkah operasional sebelum go-live publik:

1. **Deployment Staging/Produksi:** Deploy stack melalui `docker-compose.prod.yml` atau PaaS/VPS terkelola dengan domain HTTPS, PostgreSQL 16 + `pgvector`, Redis 7 + worker `arq`, private S3/R2/MinIO bucket, SMTP produksi, dan kredensial AI tier berbayar/privat bila menangani dokumen rahasia klien.
