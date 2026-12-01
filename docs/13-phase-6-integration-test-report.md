# PasalAI — Laporan Pengujian Integrasi & Kesiapan Layanan (Phase 6 Baseline)

> **Catatan Keterbukaan Status:** Pengujian end-to-end berbasis SQLite async test harness (`40 passed`) berjalan dan terverifikasi penuh, sedangkan 2 test integrasi live container (`test_phase6_live_stack.py` dan `test_postgres_live.py`) berstatus **SKIPPED / NOT VERIFIED** karena Docker, PostgreSQL 16 + `pgvector`, Redis/ARQ, dan MinIO tidak aktif pada mesin audit lokal.

---

## 1. Ringkasan Eksekusi Suite Backend & Frontend

| Suite | Perintah | Hasil | Cakupan & Kondisi |
|---|---|---|---|
| **Backend All (Unit + Local Integration)** | `backend\.venv\Scripts\pytest.exe -q` | **40 passed, 2 skipped** (`117.49s`) | Database SQLite async per-tes, in-memory storage & provider AI deterministik untuk alur full-app API + RBAC + Ingesti + RAG + Ops Console. |
| **Phase 6 Ops & Eval Integration** | `backend\.venv\Scripts\pytest.exe tests/integration/test_phase6_ops_and_eval.py -v` | **1 passed** (`22.50s`) | Pemisahan peran `USER` vs `PLATFORM_OPERATOR` vs `SUPER_ADMIN`, larangan operator membaca dokumen/inspector/admin, Retrieval Inspector privacy guard (`final_answer` & chunks redacted vs member), retry job + audit log, eksekusi 40 kasus & API perbandingan eval run. |
| **Live Postgres + pgvector + FTS** | `tests/integration/test_postgres_live.py` | **SKIPPED (`NOT VERIFIED`)** | Membutuhkan env `TEST_DATABASE_URL` ke PostgreSQL 16 aktif dengan ekstensi `vector` dan `pg_catalog.indonesian`. |
| **Live Docker Multi-Container Stack** | `tests/integration/test_phase6_live_stack.py` | **SKIPPED (`NOT VERIFIED`)** | Membutuhkan `RUN_LIVE_STACK_TESTS=1` saat PostgreSQL, Redis, MinIO, dan ARQ worker aktif bersamaan. |
| **Frontend Vitest Suite** | `npm test` (di `frontend/`) | **12 files, 20 passed** | Mencakup `tests/ops-console.test.tsx` (3 tests) dan UI utama (termasuk pasca-penambahan tampilan `final_answer` di Retrieval Inspector). |

---

## 2. Alur Integrasi yang Terverifikasi Lokal (`SQLite Async + Local Storage`)

1. **Auth & Multi-Tenant Workspace (`test_phase2_auth_workspace.py`):**
   - Registrasi, login cookie HttpOnly, CSRF token enforcement, pembuatan personal & organization workspace, manajemen anggota, dan penegakan isolasi antar workspace.
2. **Public Interactive Demo Seeding (`test_demo_seed.py`):**
   - Seeding demo workspace read-only (`is_demo = true`) dan pembatasan akses tanpa kebocoran ke workspace pengguna.
3. **Upload, Deduplikasi & State Machine Ingesti (`test_phase3_documents_ingestion.py`):**
   - Validasi PDF, deduplikasi checksum SHA-256, pemrosesan parser PyMuPDF + legal chunker, state transitions `QUEUED -> PARSING -> CHUNKING -> EMBEDDING -> INDEXED`, retry job `FAILED`, dan deteksi PDF scan murni (`SCANNED_PDF_UNSUPPORTED`).
4. **Hybrid RAG, Citation Verification & Honest Abstention (`test_phase4_rag_e2e.py`):**
   - Retrieval mode `HYBRID_RRF_RERANK`, gerbang kecukupan bukti, penolakan jujur pada pertanyaan di luar korpus, serta ekstraksi & penyimpanan verifikasi sitasi 3 lapis.
5. **Platform Ops, Admin RBAC, Retrieval Inspector & Evaluation Console (`test_phase6_ops_and_eval.py`):**
   - Operator dapat melihat & me-retry ingestion job (`OPS_INGESTION_JOB_RETRIED`), namun mendapat `403` untuk admin console, retrieval inspector, eval runs, dan workspace privat lain.
   - `SUPER_ADMIN` dapat memodifikasi status user (`ADMIN_USER_STATUS_UPDATED`), memantau usage/audit log, melihat `RetrievalTraceDetail` dengan `final_answer` dan chunks disamarkan saat bukan anggota workspace privat (`can_view_content=False`), serta mengakses riwayat dan perbandingan eval runs.

---

## 3. Daftar Komponen yang Berstatus `NOT VERIFIED` di Host Ini

| Komponen | Alasan Belum Diverifikasi Secara Live | Cara Verifikasi di CI / Lingkungan Docker |
|---|---|---|
| **PostgreSQL 16 + `pgvector` + `pg_catalog.indonesian`** | Docker/PostgreSQL daemon tidak terpasang di host lokal. | Jalankan PostgreSQL dengan `pgvector`, terapkan `alembic upgrade head`, lalu set `TEST_DATABASE_URL` dan jalankan `pytest tests/integration/test_postgres_live.py`. |
| **Redis & ARQ Background Worker** | Redis daemon tidak tersedia di host lokal. | Jalankan `docker compose up -d redis worker` lalu uji `RUN_LIVE_STACK_TESTS=1 pytest tests/integration/test_phase6_live_stack.py`. |
| **MinIO S3 Storage & Presigned URL Live** | MinIO container tidak menyala. | Uji upload, presigned view URL, dan delete dengan bucket MinIO aktif melalui `test_phase6_live_stack.py`. |
| **External LLM / Embedding / Cross-Encoder API** | API key & endpoint provider AI eksternal tidak tersedia (`unconfigured`). | Konfigurasikan `LLM_PROVIDER=openai_compatible` + model API valid lalu jalankan `eval/scripts/run_eval.py --all-modes`. |
