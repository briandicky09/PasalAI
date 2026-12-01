# 19 — Pre-Release Verification Report (Phase 0–7 Gate)

> **Tanggal Laporan:** 2026-12-01  
> **Lingkungan Eksekusi Lokal:** Windows 10 Pro · Intel Core i5 Gen-10 · 16 GB RAM · SSD `237.83 GB` (`C:\` satu-satunya partisi)  
> **Status Kesiapan Phase 8:** **BELUM SIAP UNTUK PHASE 8 (`NOT VERIFIED` pada Live Cloud Stack & External AI APIs)** — Seluruh kualitas kode, keamanan produksi dependensi, dan alur E2E browser Chromium lokal telah terverifikasi lulus tanpa mengunduh model AI maupun biner browser tambahan; eksekusi live PostgreSQL 16 + `pgvector`, Redis/ARQ, MinIO, Mailpit, Docker image builds, serta evaluasi 40 kasus dengan model AI eksternal menunggu eksekusi di **GitHub Actions CI** dan kredensial staging.

---

## 1. Strategi Verifikasi Cloud-First (Part 3 Classification)

| Kategori | Lingkungan Eksekusi | Cakupan Verifikasi |
|---|---|---|
| **A. GitHub Actions CI (`ubuntu-latest`)** | Cloud Runner (`.github/workflows/ci.yml`) | PostgreSQL 16 + `pgvector` (`pgvector/pgvector:pg16`), FTS `pg_catalog.indonesian`, Redis 7, MinIO, Mailpit SMTP, Alembic `upgrade head`, full Pytest (`RUN_LIVE_STACK_TESTS=1`), `pip-audit` (`--no-dev`), Vitest, Next build, `npm audit --omit=dev --audit-level=high`, Playwright E2E Chromium sequential, `docker compose config` & Docker build + assertion non-root `USER`. |
| **B. Local Host (SSD-Safe)** | Windows Laptop tanpa Docker/Redis/`pgvector` | Storage baseline, audit dependensi statis (`uvx pip-audit` & `npm audit`), `ruff`, `mypy --strict`, 48 Pytest unit/integration/security (SQLite + local FS + test double), ESLint, `tsc --noEmit`, 23 Vitest, Next production build, Playwright E2E menggunakan Google Chrome sistem (`workers: 1`, SQLite + local FS + AI test double). |
| **C. External AI APIs (`NOT VERIFIED`)** | Managed API (Staging) | Embedding, Cross-Encoder Reranker, LLM Generation, Citation Verification riil, Evidence Gate, Abstention Accuracy, serta pencatatan token/biaya riil pada 40 kasus (`eval/scripts/run_eval.py`). |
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
| **Full Pytest** | `.venv\Scripts\pytest.exe -q` | `48 passed, 2 skipped in 265.11s (0:04:25)` (`exit 0`) | `VERIFIED` (lokal) |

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
| **Vitest** | `npm test` | `Test Files 13 passed (13)`, `Tests 23 passed (23)` (`vitest.config.ts` mengecualikan `e2e/**`) | `VERIFIED` |
| **Next.js Production Build** | `npm run build` (`http://localhost:8000`) | `Compiled successfully in 8.7s`, `Generating static pages (22/22)` (`output: "standalone"`) | `VERIFIED` |

### 2.3 Security Audit Dependensi (Part 6)

#### Python (`backend/uv.lock`) via `uvx pip-audit`
- **Production dependencies (`uv export --frozen --no-hashes --no-dev` → `uvx pip-audit`):** **`No known vulnerabilities found`** (`0` CVE).
- **Full Prod + Dev lockfile (`uv export --frozen --no-hashes` → `uvx pip-audit`):** **`Found 2 known vulnerabilities in 1 package`**: `pytest 8.4.2` (`PYSEC-2026-1845`, fix tersedia di `9.0.3`).
- **Analisis Kompatibilitas:** `backend/pyproject.toml` mengunci `"pytest>=8.3.4,<9.0"` (dev dependency only). Docker image produksi (`backend.Dockerfile` & `worker.Dockerfile`) memakai `uv sync --frozen --no-dev`, sehingga `pytest` tidak pernah ikut terpasang di runtime produksi. Upgrade ke `pytest >= 9.0.3` dijadwalkan terpisah setelah evaluasi kompatibilitas `pytest-asyncio`.
- Gate otomatis `pip-audit` (`--no-dev`) telah ditambahkan ke job `backend-quality` pada [ci.yml](../.github/workflows/ci.yml).

#### Frontend (`frontend/package.json` & `package-lock.json`) via `npm audit`
- **Akar Masalah Sebelumnya:** `next@15.5.29` (dengan `bundledDependencies: []`) menaruh `postcss@8.4.31` tersemat di `node_modules/next/node_modules/postcss`, memicu advisories `GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, dan `GHSA-r28c-9q8g-f849`.
- **Perbaikan Kompatibel:** Menambahkan `"overrides": { "postcss": "$postcss" }` di [`frontend/package.json`](../frontend/package.json), menyamakan versi ke `postcss@8.5.34` (terverifikasi lewat `npm ls postcss`) tanpa melakukan force-upgrade major framework Next.js 15.
- **Audit Produksi (`npm audit --omit=dev`):** **`found 0 vulnerabilities`** (`exit 0`).
- **Audit Penuh Termasuk DevDependencies (`npm audit --audit-level=none`):** `7 vulnerabilities (3 moderate, 1 high, 3 critical)` — seluruhnya berada di rantai dependency pengembangan/testing (`vitest <=4.1.10`, `@vitest/mocker <=4.1.11`, `esbuild <=0.24.2`, `vite <=6.4.3`, `vite-node`, `tinypool <=2.1.1`, `cross-spawn 7.0.0–7.0.6`). Perubahan ke `vitest@5.1.2` merupakan breaking change mayor sehingga tidak dipaksakan sebelum rilis, dan rantai devDeps ini tidak dibundel ke artifact `.next/standalone`.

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

| Komponen | Status Verifikasi Lokal | Status Wiring CI (`.github/workflows/ci.yml`) |
|---|---|---|
| **PostgreSQL 16 + `pgvector` + FTS `pg_catalog.indonesian` + Alembic** | `NOT VERIFIED` (`pgvector` tidak terpasang di Windows PG16) | `IMPLEMENTED` — Job `backend-test` menggunakan `pgvector/pgvector:pg16`, menjalankan `alembic upgrade head`, `test_postgres_live.py`, dan hybrid/RAG integration suite. |
| **Redis 7 + ARQ Worker (`worker_heartbeat`, retry `max_tries=3`, `job_timeout=300`)** | `NOT VERIFIED` (`redis-server` tidak terpasang lokal) | `IMPLEMENTED` — Redis 7 service aktif di `backend-test`; probe SET/GET/DEL ditambahkan di `test_phase6_live_stack.py`. *Catatan:* Eksekusi proses worker ARQ live penuh belum dijalankan oleh workflow CI saat ini (hanya `IngestionProcessor` & unit/integration worker call). |
| **MinIO / S3 Private Bucket + Presigned URL + Delete** | `NOT VERIFIED` (MinIO lokal tidak terpasang) | `IMPLEMENTED` — Service `minio` + inisialisasi bucket `pasalai-ci-bucket` & uji upload/presigned HTTP GET/delete di `test_phase6_live_stack.py`. |
| **SMTP / Mailpit (`SmtpEmailProvider`)** | `NOT VERIFIED` (Mailpit lokal tidak terpasang) | `IMPLEMENTED` — Service `axllent/mailpit:v1.22` + probe SMTP (`EMAIL_DRIVER=smtp`) di `test_phase6_live_stack.py`. |
| **Docker Compose & Dockerfiles (`non-root`, `no-new-privileges`, healthcheck)** | `NOT VERIFIED` (Docker CLI tidak terinstal lokal) | `IMPLEMENTED` — Job `docker-compose-validate` memvalidasi `docker-compose.yml` & `docker-compose.prod.yml`, membuild 3 image (`backend`, `worker`, `frontend`), dan memverifikasi `Config.User` non-root (`appuser` / `nextjs`). |
| **Remote GitHub Actions Run** | **`NOT VERIFIED`** | Workflow diperbarui secara lokal; belum di-push ke remote GitHub karena commit/push dilarang dalam lingkup tugas ini. |

### 2.6 AI Provider & Evaluasi Golden Dataset 40 Kasus (Part 5)
- **Status Kredensial API Lokal:** Tidak ada file `.env` maupun API key provider AI di host lokal. Sesuai aturan pelindungan SSD, **tidak ada model `BAAI/bge-m3`, reranker, maupun LLM lokal/Ollama yang diunduh**.
- **Metrik `local_retrieval_benchmark` Terakhir ([`eval/results/latest_comparison.md`](../eval/results/latest_comparison.md)):**

| Metrik (40 Kasus `golden-v1.0`) | `VECTOR_ONLY` | `HYBRID_RRF` | `HYBRID_RRF_RERANK` | Status |
|---|---:|---:|---:|---|
| Recall@5 | `0.9828` | `1.0000` | `0.9483` | `VERIFIED` (mode deterministik/leksikal lokal) |
| Precision@5 | `0.2552` | `0.2621` | `0.4057` | `VERIFIED` (mode deterministik/leksikal lokal) |
| MRR | `0.9207` | `0.9483` | `0.8621` | `VERIFIED` (mode deterministik/leksikal lokal) |
| NDCG@5 | `0.9220` | `0.9523` | `0.8864` | `VERIFIED` (mode deterministik/leksikal lokal) |
| Evidence Sufficiency Rate | `0.9250` | `0.7250` | `0.8250` | `VERIFIED` (mode deterministik/leksikal lokal) |
| **Answer Correctness / Faithfulness / Citation Correctness / Abstention Accuracy** | `Belum diukur` | `Belum diukur` | `Belum diukur` | **`NOT VERIFIED`** (LLM API belum dikonfigurasi) |
| **Actual Token Usage & Estimated Cost (USD)** | `Belum diukur` | `Belum diukur` | `Belum diukur` | **`NOT VERIFIED`** (Provider eksternal belum dikonfigurasi) |

**Instruksi Menjalankan Verifikasi Provider AI Riil Tanpa Unduhan Model Lokal:**
1. Salin [`.env.example`](../.env.example) menjadi `.env` di environment staging/CI berizin (jangan commit `.env`).
2. Isi kredensial API terkelola dengan kuota terkontrol (mis. tier staging/rate-limited):
   - Embedding: `EMBEDDING_PROVIDER=openai_compatible`, `EMBEDDING_MODEL=...`, `EMBEDDING_BASE_URL=...`, `EMBEDDING_DIMENSION=1024`, `EMBEDDING_API_KEY=<key>`
   - Reranker: `RERANKER_PROVIDER=cohere_compatible`, `RERANKER_MODEL=...`, `RERANKER_BASE_URL=...`, `RERANKER_API_KEY=<key>`
   - LLM: `LLM_PROVIDER=openai_compatible`, `LLM_MODEL=...`, `LLM_BASE_URL=...`, `LLM_API_KEY=<key>`, serta `LLM_INPUT_COST_PER_1M_USD` / `LLM_OUTPUT_COST_PER_1M_USD` sesuai tarif resmi API (opsional; biarkan `0` bila tidak dilacak).
3. Jalankan mode tunggal terlebih dahulu untuk menekan biaya (`HYBRID_RRF_RERANK`):
   ```powershell
   backend\.venv\Scripts\python.exe eval/scripts/run_eval.py --mode HYBRID_RRF_RERANK --database-url postgresql+asyncpg://<user>:<pass>@<host>:5432/<db>
   ```
   Lalu periksa `eval/results/latest_hybrid_rrf_rerank.json` untuk memverifikasi `total_input_tokens`, `total_output_tokens`, `answer_correctness`, `answer_faithfulness`, `citation_correctness`, `abstention_accuracy`, dan identitas model aktual.

---

## 3. Dokumentasi & Safe Cleanup (Part 8 & Part 9)

- **Sinkronisasi [README.md](./README.md):** Menambahkan `docs/18..20` ke indeks dan memisahkan status implementasi/verifikasi vs konfirmasi produk pada `ASM-01` s.d. `ASM-10` (`PENDING CONFIRMATION` dipertahankan untuk `ASM-01..04` dan `ASM-08..10`).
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

## 4. Blocker Tersisa & Rekomendasi Langkah Selanjutnya (Sebelum Phase 8)

1. **Commit & Jalankan GitHub Actions CI (`PR-01`, `PR-02`, `PR-07`):** Review perubahan di working tree, commit & push ke branch CI agar 5 job (`backend-quality`, `backend-test` dengan PG16+pgvector/Redis/MinIO/Mailpit, `frontend-quality-and-test`, `e2e-chromium`, `docker-compose-validate`) tereksekusi secara live.
2. **Uji ARQ Worker Live Terpisah (`PR-01`):** Tambahkan atau jalankan verifikasi worker `arq app.workers.arq_app.WorkerSettings` terhadap Redis + MinIO + PostgreSQL pada staging/compose (CI `backend-test` memvalidasi `IngestionProcessor` dan Redis probe, namun belum menjalankan daemon proses ARQ live).
3. **Verifikasi Provider AI Eksternal Berbayar/Staging (`PR-03`):** Jalankan `eval/scripts/run_eval.py --mode HYBRID_RRF_RERANK` menggunakan kredensial API staging untuk mengisi `Answer Correctness`, `Faithfulness`, `Citation Correctness`, `Abstention Accuracy`, serta penggunaan token riil.
4. **Sign-Off Pemilik Produk (`PR-05`):** Konfirmasikan secara eksplisit `ASM-01` s.d. `ASM-04` dan `ASM-08` s.d. `ASM-10` di [README.md](./README.md) sebelum memulai Phase 8 deployment.
