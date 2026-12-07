# PasalAI — Development Progress Log

Log ini mencatat seluruh perubahan engineering inkremental yang telah diimplementasikan, diverifikasi melalui pengujian otomatis, di-commit secara atomik ke branch `main`, dan di-push ke `origin/main` (`https://github.com/briandicky09/PasalAI.git`).

---

## Ringkasan Sesi — 7 Desember 2026

### 1. Phase 1A — Exact Chunk-Level Bounding Boxes
- **Status:** `VERIFIED` (lokal + CI push)
- **Commit:** `c620616` (`fix(ai): map exact PyMuPDF block bounding boxes per chunk`)
- **Push:** `origin/main` terverifikasi
- **Berkas Diubah:**
  - `backend/app/ai/parser.py`
  - `backend/app/ai/chunker.py`
  - `backend/tests/unit/test_pdf_parser_and_chunker.py`
- **Ringkasan Perubahan:**
  - Menghapus pola lama `page_bboxes[:8]` pada chunker sehingga setiap baris pada halaman dipetakan ke koordinat blok PyMuPDF sumbernya melalui `_PageSegmentBuffer` dan `_merge_unique_bboxes`.
  - Memperbarui `_strip_repeated_headers_footers()` di `parser.py` agar baris header/footer berulang yang dibuang juga memangkas `p.blocks`, mencegah bounding box header/footer mengotori chunk isi.
- **Pengujian & Hasil Aktual:**
  - `uv run ruff check app tests` (`0` errors), `uv run ruff format --check app tests` (`94` files), `uv run mypy app` (`0` errors in 74 files)
  - `uv run pytest tests/unit/test_pdf_parser_and_chunker.py tests/integration/test_phase3_documents_ingestion.py -v` → **5 passed in 8.45s** (mencakup uji multi-region Y, 2-kolom, ketentuan lintas halaman 2→3, dan pruning header berulang).

---

### 2. Phase 1B — Fail-Closed Citation Verifier & Orphan Marker Reconciliation
- **Status:** `VERIFIED`
- **Commit:** `7af7feb` (`fix(ai): enforce fail-closed citation verification and reconcile orphan markers`)
- **Push:** `origin/main` terverifikasi
- **Berkas Diubah:**
  - `backend/app/ai/verifier.py`
  - `backend/app/modules/chat/service.py`
  - `backend/tests/unit/test_rag_pipeline.py`
- **Ringkasan Perubahan:**
  - Menegakkan perilaku *fail-closed* di `CitationVerifier.verify()`: jika panggilan JSON verifier error/timeout atau menghasilkan format tidak valid, status jawaban dipaksa menjadi `PARTIAL` dengan flag `verifier_degraded=True` dan status kutipan `PARTIALLY_SUPPORTED` (tidak pernah naik menjadi `ANSWERED`).
  - Memvalidasi rentang halaman `page_start <= page_number <= page_end` serta memfilter `bboxes` sesuai halaman terverifikasi.
  - Menambahkan `reconcile_citation_markers()` untuk membersihkan marker `[cN]` yatim ketika sitasi ditolak/tidak didukung, serta memancarkan `verifier_degraded` dan `reconciled_content` di SSE event `verification`.
- **Pengujian & Hasil Aktual:**
  - `uv run ruff check app tests`, `uv run mypy app` (`0` errors)
  - `uv run pytest tests/unit/test_rag_pipeline.py tests/integration/test_phase4_rag_e2e.py -v` → **9 passed in 8.71s**.

---

### 3. Phase 1C — Concurrent Embedding + FTS, `FTS_ONLY`, & TTFT Telemetry
- **Status:** `VERIFIED`
- **Commit:** `5322957` (`perf(rag): parallelize query embedding with FTS and add latency telemetry`)
- **Push:** `origin/main` terverifikasi
- **Berkas Diubah:**
  - `backend/app/ai/retrieval.py`
  - `backend/app/modules/chat/service.py`
  - `backend/tests/unit/test_rag_pipeline.py`
- **Ringkasan Perubahan:**
  - Menjalankan `embed_query()` (HTTP I/O) secara konkuren bersama `_fts_search_postgres()` menggunakan `asyncio.gather()` pada dialect PostgreSQL sebelum eksekusi pencarian vektor pada `AsyncSession` tunggal.
  - Menambahkan mode `FTS_ONLY` ke `HybridRetriever.retrieve()`, metrik waktu rinci (`embed_query_ms`, `fts_search_ms`, `vector_search_ms`, `rrf_ms`, `rerank_ms`, `ttft_ms`), dan pengetatan filter noise pasca-rerank.
- **Pengujian & Hasil Aktual:**
  - `uv run ruff check app tests`, `uv run mypy app` (`0` errors)
  - `uv run pytest tests/unit/test_rag_pipeline.py tests/integration/test_phase4_rag_e2e.py tests/integration/test_phase6_ops_and_eval.py -v` → **11 passed in 21.17s**.

---

### 4. Phase 2A — Proxy IP Rate Limiting, Loop-Scoped Redis Pooling, & Production CSP
- **Status:** `VERIFIED`
- **Commit:** `9d37e9c` (`fix(security): harden proxy IP rate limiting, Redis pooling, and production CSP`)
- **Push:** `origin/main` terverifikasi
- **Berkas Diubah:**
  - `backend/pyproject.toml`, `backend/uv.lock`
  - `backend/app/core/redis.py`, `backend/app/core/config.py`, `backend/app/core/rate_limit.py`
  - `backend/app/modules/auth/router.py`
  - `backend/tests/security/test_phase7_security_hardening.py`
  - `frontend/next.config.ts`, `frontend/tests/security-hardening.test.ts`
- **Ringkasan Perubahan:**
  - Menambahkan klien Redis async ber-pool per event loop (`WeakKeyDictionary` di `get_pooled_redis_client()`) untuk menghindari churn koneksi dan error event-loop tertutup saat uji.
  - Menambahkan `extract_client_ip()` yang mengabaikan header `X-Forwarded-For` acak secara default dan memprioritaskan `x-vercel-forwarded-for` di Vercel atau `trusted_proxy_headers` bila diaktifkan.
  - Menambahkan rate limit level-akun (`auth_login_account`) pada `/auth/login`, melarang `localhost`/`127.0.0.1` pada `CORS_ORIGINS` saat `APP_ENV=production`, menyelaraskan versi backend `0.2.0` + `uv.lock`, dan membersihkan `localhost` dari `buildContentSecurityPolicy("production")` di `next.config.ts`.
- **Pengujian & Hasil Aktual:**
  - `uv export --frozen --no-hashes --no-dev | Out-Null`, `ruff`, `mypy` (`0` errors)
  - `uv run pytest tests/security/test_phase7_security_hardening.py tests/unit/test_config.py -v` → **15 passed in 20.63s**
  - Frontend `npm run lint`, `npx tsc --noEmit`, `npx vitest run tests/security-hardening.test.ts` → **4 passed**.

---

### 5. Phase 2B — Legal/Trust Pages, Apache-2.0 License, & Backup Runbook
- **Status:** `VERIFIED`
- **Commit:** `fbd1f00` (`feat(legal): add terms, privacy, AI disclaimer, data retention pages and license`)
- **Push:** `origin/main` terverifikasi
- **Berkas Diubah:**
  - `LICENSE`, `docs/BACKUP_RESTORE.md`
  - `frontend/src/components/legal/legal-document-layout.tsx`
  - `frontend/src/app/terms/page.tsx`, `/privacy/page.tsx`, `/ai-disclaimer/page.tsx`, `/data-retention/page.tsx`
  - `frontend/src/components/landing/landing-footer.tsx`, `frontend/tests/legal-pages.test.tsx`
- **Ringkasan Perubahan:**
  - Menambahkan lisensi eksplisit Apache-2.0, 4 halaman kepercayaan (`/terms`, `/privacy`, `/ai-disclaimer`, `/data-retention`) dengan label jelas status draf operasional yang menunggu review hukum profesional, tautan footer, dan SOP backup/restore (`docs/BACKUP_RESTORE.md`).
- **Pengujian & Hasil Aktual:**
  - `npm run lint` (`0` warnings/errors), `npx tsc --noEmit` (`0` errors)
  - `npm test` (`vitest run`) → **14 files / 29 passed**
  - `npm run build` (`NEXT_PUBLIC_API_BASE_URL=""`) → **26/26** halaman statis + standalone build berhasil.

---

### 6. Phase 3 — Presigned S3 PUT Direct Upload (>4.5 MB Bypass)
- **Status:** `VERIFIED`
- **Commit:** `a7e8fb0` (`feat(upload): implement presigned S3 PUT direct upload flow with server verification`)
- **Push:** `origin/main` terverifikasi
- **Berkas Diubah:**
  - `backend/app/core/storage.py`
  - `backend/app/modules/documents/{schemas.py,service.py,router.py}`
  - `backend/tests/integration/{conftest.py,test_direct_upload.py}`
  - `frontend/src/lib/api/documents.ts`, `frontend/src/app/app/documents/page.tsx`
- **Ringkasan Perubahan:**
  - Mengimplementasikan alur 3 langkah `POST /uploads/init` → direct S3 `PUT` → `POST /uploads/complete` (+ `POST /uploads/abort`) dengan token unggahan bertanda tangan HMAC-SHA256 berbatas waktu (`300` detik), pengikatan kepemilikan `workspace_id` & `user_id`, validasi penuh `%PDF-`/ukuran/halaman/duplikasi di server, serta penghapusan otomatis objek yatim bila validasi gagal atau dibatalkan.
  - Mengintegrasikan `uploadPdfSmart()` di frontend: berkas `> 3.5 MB` otomatis menggunakan presigned S3 PUT (mengatasi batas payload 4.5 MB Vercel Functions hingga 25 MB), lengkap dengan tahap status unggahan, tombol `Batalkan Unggahan` (`AbortController`), dan dukungan ulangi saat gagal.
- **Pengujian & Hasil Aktual:**
  - Backend: `uv run ruff check app tests` (`0` errors), `uv run ruff format --check app tests` (`95` files formatted), `uv run mypy app` (`0` errors in 74 files), `uv run pytest` (unit + security + SQLite/inline integration incl. `test_direct_upload.py`) → **62 passed in 54.47s**
  - Frontend: `npm run lint` (`0` warnings/errors), `npx tsc --noEmit` (`0` errors), `npm test` → **14 files / 29 passed**, `npm run build` (`NEXT_PUBLIC_API_BASE_URL=""`) → **26/26** static pages built cleanly.

---

## Pekerjaan Tersisa / Membutuhkan Konfigurasi Eksternal
1. **Production Environment di Vercel (`NEEDS EXTERNAL CONFIGURATION`):** Konfigurasikan penyedia SMTP produksi (`EMAIL_DRIVER=smtp` + domain terverifikasi), ubah `APP_ENV=production` pada Vercel untuk mematikan `/api/docs`, konfigurasikan CORS `PUT` pada Neon Object Storage untuk direct presigned PUT dari browser, dan sinkronkan deployment produksi terbaru ke commit `main`.
2. **Email Verification & Account Security (`NOT IMPLEMENTED / NEXT`):** Migrasi `email_verified_at`, token verifikasi email satu kali pakai, serta flow konfirmasi pendaftaran.
3. **OCR Scanned PDFs & Multi-Format DOCX/XLSX (`DEFERRED TO PHASE 4`):** Benchmark PaddleOCR vs Google Document AI vs Mistral OCR dengan 15 dokumen legal/SOP hasil scan Indonesia yang sah, lalu worker OCR + ingestion `.docx`/`.xlsx`.
4. **Live RAG Benchmark & `golden-v2.0` (`NEEDS LIVE API KEYS / PG16`):** Re-benchmark latency & ablation (`VECTOR_ONLY`, `FTS_ONLY`, `HYBRID_RRF`, `HYBRID_RRF_RERANK`) pada PostgreSQL 16 + live AI stack untuk memverifikasi penurunan P50 dari baseline 21.36s menuju target `< 8s`.
5. **Customer Discovery & Pilot (`NEEDS FOUNDER ACTION`):** 8–10 wawancara tim HR/konsultan legal & uji pilot minimal 5 organisasi sebelum membangun sistem billing/subscription.
