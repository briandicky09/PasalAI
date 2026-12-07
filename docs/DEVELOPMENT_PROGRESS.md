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

### 7. Resend Transactional Email Provider & HTML/Text Templates
- **Status:** `VERIFIED`
- **Commit:** `9bcc448` (`feat(email): add Resend transactional email provider and HTML/text templates`)
- **Berkas Diubah:** `backend/app/core/config.py`, `backend/app/core/email.py`, `backend/app/modules/{auth,workspaces}/service.py`, `.env.example`, `backend/tests/unit/test_email_providers.py`, `backend/tests/security/test_phase7_security_hardening.py`
- **Ringkasan Perubahan:**
  - Menambahkan `ResendEmailProvider` (`POST /emails` via `httpx.AsyncClient` dengan retry `429/5xx`, logging terstruktur tanpa bocor rahasia), `render_transactional_email()` (HTML aman + teks biasa) untuk reset sandi dan undangan, serta validasi `RESEND_API_KEY` pada mode staging/production.
  - Menyelaraskan default `auth_limit=200` pada `_make_security_app` agar suite integrasi+security tidak bentrok kuota Redis lokal pada jendela 60 detik yang sama.
- **Pengujian & Hasil Aktual:** `ruff` (`0` errors), `mypy app` (`0` errors), `uv export --frozen --no-hashes --no-dev` (exit `0`), `pytest` → **67 passed, 2 skipped**.

---

### 8. Unified DOCX & XLSX Structured Ingestion Pipeline
- **Status:** `VERIFIED`
- **Commit:** `f2b6e5d` (`feat(documents): add unified DOCX and XLSX structured ingestion pipeline`)
- **Berkas Diubah:** `backend/pyproject.toml`, `backend/uv.lock`, `backend/app/ai/parser.py`, `backend/app/core/storage.py`, `backend/app/modules/documents/{validator.py,service.py}`, `backend/app/workers/ingestion_tasks.py`, `frontend/src/lib/api/documents.ts`, `frontend/src/app/app/{documents,chat}/page.tsx`, `backend/tests/{unit/test_multiformat_ingestion.py,integration/test_multiformat_upload.py}`
- **Ringkasan Perubahan:**
  - Menambahkan `python-docx` (`1.2.0`) dan `openpyxl` (`3.1.5`) beserta lockfile `uv.lock`.
  - Validasi aman DOCX & XLSX (magic bytes `PK\x03\x04`, pemeriksaan struktur XML, penolakan makro VBA/ekstensi `.xlsm`/`.docm`/`.doc`/`.xls`, batas zip-bomb 50 MB), parser DOCX (heading, paragraf, daftar, tabel) dan parser XLSX (`read_only=True, data_only=True`, provenance per sheet/baris/header), dukungan UI upload/filter format + fallback aman sitasi non-PDF.
- **Pengujian & Hasil Aktual:** Backend `pytest` → **70 passed, 2 skipped** (`ruff` & `mypy` 0 error); Frontend `lint` (`0`), `tsc` (`0`), `vitest` (**14 files / 29 passed**), `next build` (`26/26` halaman).

---

### 9. Citation-Backed PDF & DOCX Chat Session Report Export
- **Status:** `VERIFIED`
- **Commit:** `16d2208` (`feat(export): add citation-backed PDF and DOCX session report export`)
- **Berkas Diubah:** `backend/app/modules/chat/{exporter.py,service.py,router.py}`, `frontend/src/lib/api/chat.ts`, `frontend/src/app/app/chat/page.tsx`, `backend/tests/integration/test_chat_export_and_feedback.py`
- **Ringkasan Perubahan:**
  - Menambahkan `GET /workspaces/{workspace_id}/chat/sessions/{session_id}/export?format=pdf|docx` terisolasi workspace & pemilik sesi, lengkap dengan riwayat tanya jawab, sitasi bernomor, kutipan sumber, catatan abstention, serta kotak **Disclaimer Batasan AI**, plus tombol `Ekspor PDF` / `Ekspor DOCX` di `/app/chat`.
- **Pengujian & Hasil Aktual:** Backend `pytest` → **71 passed, 2 skipped** (`ruff` & `mypy` 0 error); Frontend `lint` (`0`), `tsc` (`0`), `vitest` (**14 files / 29 passed**), `next build` (`26/26`).

---

### 10. Tenant-Isolated Citation & Answer Feedback API + UI
- **Status:** `VERIFIED`
- **Commit:** `4ded10b` (`feat(feedback): add tenant-isolated citation and answer feedback API and UI`)
- **Berkas Diubah:** `backend/app/modules/chat/{schemas.py,service.py,router.py}`, `frontend/src/lib/api/chat.ts`, `frontend/src/app/app/chat/page.tsx`, `backend/tests/integration/test_chat_export_and_feedback.py`
- **Ringkasan Perubahan:**
  - Menambahkan `POST` & `GET /workspaces/{workspace_id}/chat/messages/{message_id}/feedback` (zero-migration live-safe persistence pada tabel `audit_logs` ber-`workspace_id`, memvalidasi kepemilikan pesan & `citation_id`, rate-limited) beserta tombol umpan balik ringkas (`Membantu`, `Kurang Tepat`, `Sitasi Salah`, `Bukti Kurang`).
- **Pengujian & Hasil Aktual:** Backend `pytest` → **72 passed, 2 skipped** (`ruff` & `mypy` 0 error); Frontend `vitest` (**14 files / 29 passed**), `next build` (`26/26`).

---

### 11. First-Run Workspace Onboarding Guide
- **Status:** `VERIFIED`
- **Commit:** `c60583c` (`feat(ux): add first-run workspace onboarding guide on /app`)
- **Berkas Diubah:** `frontend/src/components/app-shell/workspace-onboarding-card.tsx`, `frontend/src/app/app/page.tsx`, `frontend/tests/workspace-onboarding.test.tsx`
- **Ringkasan Perubahan:**
  - Menambahkan panduan 4 langkah dapat ditutup (`localStorage`) pada dashboard `/app` saat jumlah dokumen workspace `0`, beserta tautan langsung ke upload, chat AI, `/ai-disclaimer`, dan `/demo`.
- **Pengujian & Hasil Aktual:** Frontend `lint` (`0`), `tsc` (`0`), `vitest` → **15 files / 31 passed**, `next build` (`26/26`).

---

### 12. Automated Non-Production Backup & Restore Integrity Verification
- **Status:** `VERIFIED (Non-Production)`
- **Commit:** `f58d205` (`test(ops): add non-production backup and restore integrity verification`)
- **Berkas Diubah:** `backend/tests/integration/test_backup_restore_integrity.py`, `docs/BACKUP_RESTORE.md`
- **Ringkasan Perubahan:**
  - Menambahkan uji integrasi snapshot online SQLite + direktori object storage + manifest SHA-256 ke lingkungan terpisah, memverifikasi kecocokan 100% jumlah baris 9 tabel inti, integritas FK `workspace_id`, dan checksum biner dokumen.
- **Pengujian & Hasil Aktual:** Backend `pytest` → **73 passed, 2 skipped** (`ruff` & `mypy` 0 error).

---

### 13. Pluggable OCR Adapter Architecture & Benchmark Harness
- **Status:** `VERIFIED (Adapter & Fallback Engine)` / `NEEDS CORPUS + CREDENTIALS` (untuk benchmark 15 PDF scan nyata)
- **Commit:** `02b0faa` (`feat(ocr): add pluggable OCR adapter interface and benchmark harness`)
- **Berkas Diubah:** `backend/app/core/config.py`, `backend/app/ai/ocr.py`, `backend/app/workers/ingestion_tasks.py`, `eval/ocr_benchmark.py`, `.env.example`, `backend/tests/unit/test_ocr_pipeline.py`
- **Ringkasan Perubahan:**
  - Menambahkan kontrak `BaseOCRProvider` (`DisabledOCRProvider` default, `MistralOCRProvider`, `GoogleDocumentAIOCRProvider`, `PaddleLocalOCRProvider`), integrasi fallback OCR terisolasi pada `IngestionProcessor` dengan provenance `doc.pdf_metadata["ocr"]` + sanitasi teks tidak tepercaya, serta harness CLI `eval/ocr_benchmark.py` (CER/WER Levenshtein, p50/p95 latensi, estimasi biaya).
- **Pengujian & Hasil Aktual:** Backend `pytest` → **77 passed, 2 skipped** (`ruff` & `mypy` 0 error di 76 file sumber).

---

### 14. Email Verification Workflow & Reversible Alembic Migration `0003` *(Branch `feat/email-verification`)*
- **Status:** `VERIFIED ON ISOLATED BRANCH — READY TO MERGE AFTER ALEMBIC UPGRADE HEAD`
- **Branch & Commit:** `feat/email-verification` @ **`47045b8`** (`feat(auth): implement email verification workflow with reversible Alembic migration`)
- **Alasan Pemisahan Branch:** Vercel melakukan auto-deploy setiap push ke `main` terhadap Neon Postgres produksi tanpa menjalankan `alembic upgrade head`. Memisahkan migrasi ke `feat/email-verification` mencegah error `UndefinedColumnError` pada layanan live sebelum migrasi DB dijalankan oleh pemilik.
- **Berkas Diubah:** `backend/alembic/versions/20261207_0003_add_email_verification.py`, `backend/app/core/config.py`, `backend/app/modules/auth/{models,schemas,repository,service,router}.py`, `backend/tests/integration/{test_email_verification.py,test_phase2_auth_workspace.py}`, `frontend/src/lib/api/auth.ts`, `frontend/src/app/verify-email/page.tsx`, `frontend/src/components/app-shell/app-shell.tsx`
- **Pengujian & Hasil Aktual di `feat/email-verification`:** Backend `ruff`, `mypy app` (`0` errors in 76 files), `uv export --frozen`, `pytest` → **78 passed, 2 skipped**; Frontend `lint` (`0`), `tsc` (`0`), `vitest` → **15 files / 31 passed**, `next build` → **27/27** halaman statis (termasuk `/verify-email`).

---

### 15. Customer Discovery Kit & Production Cutover Checklist
- **Status:** `VERIFIED (Documentation Ready)`
- **Berkas Baru:** `docs/CUSTOMER_DISCOVERY_AND_PILOT.md`, `docs/PRODUCTION_CUTOVER_CHECKLIST.md`
- **Catatan Jujur:** `0` wawancara pelanggan dilakukan, `0` pilot organisasi aktif, benchmark live PG16 RAG dan benchmark OCR 15 dokumen scan tetap berstatus `NEEDS EXTERNAL CONFIGURATION / CORPUS`, dan Phase 8 (Billing) + Phase 9 (`pasal-kit` OSS extraction) tetap `DEFERRED` menunggu validasi *willingness-to-pay*.

---

## Pekerjaan Tersisa / Membutuhkan Aksi Pemilik & Konfigurasi Eksternal
1. **Production Cutover di Vercel & Neon (`NEEDS OWNER ACTION`):** Ikuti `docs/PRODUCTION_CUTOVER_CHECKLIST.md` (`alembic upgrade head` di Neon `20261128_0002 -> 20261207_0003_v1 -> 20261207_0003`, merge `feat/email-verification`, `APP_ENV=production`, `EMAIL_DRIVER=resend|smtp`, aturan CORS `PUT` Neon Storage, serta kredensial live Midtrans/Xendit).
2. **Live RAG Benchmark & OCR Corpus (`NEEDS EXTERNAL CONFIGURATION / DATASET`):** Jalankan ulang benchmark RAG pada PG16 + Jina/Gemini aktif serta `eval/ocr_benchmark.py` pada >= 15 dokumen scan Indonesia legal.
3. **Customer Discovery & 5-Org Pilot (`NEEDS FOUNDER ACTION`):** Jalankan 8–10 wawancara dan pilot 5 organisasi sesuai `docs/CUSTOMER_DISCOVERY_AND_PILOT.md` serta review hukum formal halaman kepercayaan.

---

## Ringkasan Sesi Rilis v1.0 — 7 Desember 2026

### 16. v1.0 Product Audit, Architecture & Roadmap (`docs/audit`)
- **Commit:** `93a7810` (`docs(audit): add v1.0 product audit, roadmap, technical architecture, and status matrix`)
- **Berkas Baru:** `docs/PRODUCT_AUDIT.md`, `docs/ROADMAP_V1.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/IMPLEMENTATION_STATUS.md`.

### 17. Self-Service Account Deletion, TXT Ingestion & Frontend Error Boundaries
- **Status:** `VERIFIED`
- **Commit:** `63f2082` (`feat(core): add account deletion, TXT document ingestion, and frontend error boundaries`)
- **Ringkasan:** `POST /api/v1/auth/account/delete` (verifikasi sandi, transfer kepemilikan org, anonimisasi PII, revoke sesi) + UI `/app/settings`; dukungan dokumen `.txt` UTF-8 di validator, parser, storage, dan UI `/app/documents`; error boundaries `frontend/src/app/error.tsx` & `app/error.tsx`; `test_account_deletion_and_txt_ingestion.py`.
- **Verifikasi:** Backend `79 passed, 2 skipped` (`ruff` & `mypy` 0 errors in 76 files); Frontend `15 files / 31 passed`, `next build` `26/26`, `tsc` `0`.

### 18. Regulation Library, Change Tracking & SOP Impact Monitor (`20261207_0003_v1`)
- **Status:** `VERIFIED`
- **Commit:** `a230a49` (`feat(regulations): add regulation library, change tracking, and SOP impact monitor`)
- **Ringkasan:** Penambahan 6 tabel v1.0 (`regulations`, `regulation_changes`, `compliance_analyses`, `compliance_checklist_items`, `workspace_subscriptions`, `payment_transactions` → 21 tabel total) melalui migrasi aditif `20261207_0003_v1` tanpa mengubah 15 tabel lama; katalog awal 6 regulasi inti + endpoint/UI `/app/regulations` + **Pantau Dampak SOP** (`/workspaces/{id}/regulations/impact`); `test_regulations_and_tracking.py`.
- **Verifikasi:** Backend `80 passed, 2 skipped` (`ruff` & `mypy` 0 errors in 86 files); Frontend `15 files / 31 passed`, `next build` `27/27`, `tsc` `0`.

### 19. SOP & Compliance Intelligence Workspace + Export PDF/DOCX
- **Status:** `VERIFIED`
- **Commit:** `d8deab3` (`feat(compliance): add SOP compliance analysis, checklists, and PDF/DOCX report export`)
- **Ringkasan:** Modul `compliance` (`models`, `schemas`, `service`, `exporter`, `router`), analisis kesenjangan SOP vs regulasi + alur *human review*, checklist kepatuhan lengkap, ekspor PDF/DOCX ber-disclaimer AI, halaman `/app/compliance`, dan `test_compliance_workspace.py`.
- **Verifikasi:** Backend `81 passed, 2 skipped` (`ruff` & `mypy` 0 errors in 90 files); Frontend `15 files / 31 passed`, `next build` `28/28`, `tsc` `0`.

### 20. SaaS Plans, Quotas, Midtrans/Xendit Billing & Super Admin Billing Console
- **Status:** `VERIFIED` (Sandbox & cryptographic webhook checks; live gateway activation requires owner keys)
- **Commits:** `14cea5d` (`feat(billing): add SaaS plans, quota enforcement, and Midtrans/Xendit webhook billing`), `4bb1726` (`feat(admin): add Super Admin subscription and billing overview console`), `891b6ce` (`chore(config): remove duplicate payment provider validation block`)
- **Ringkasan:**
  - Paket `FREE`, `PRO`, `TEAM`, `ENTERPRISE` (`GET /api/v1/billing/plans`), penegakan kuota backend `402 QUOTA_EXCEEDED` (dokumen, kueri AI bulanan, anggota workspace), checkout idempoten + verifikasi webhook Midtrans (`SHA-512`) & Xendit (`x-callback-token`), detail invoice, halaman `/pricing` & `/app/billing`.
  - Endpoint `GET /api/v1/ops/billing-overview` (strict `SUPER_ADMIN`) & tab `Langganan & Tagihan` di `/ops/admin`.
  - Pengujian terintegrasi: `test_billing_subscriptions_and_webhooks.py`, `test_ops_admin_billing.py`.
- **Verifikasi:** Backend `83 passed, 2 skipped` (`ruff` & `mypy` 0 errors in 95 files); Frontend `15 files / 31 passed`, `next build` `30/30`, `tsc` `0`.

### 21. Linearisasi Rantai Migrasi Branch `feat/email-verification`
- **Status:** `VERIFIED ON ISOLATED BRANCH`
- **Branch & Commit:** `feat/email-verification` @ `031a4c8` (`chore(db): chain email verification migration cleanly after v1.0 schema`)
- **Ringkasan:** Menggabungkan `main` ke `feat/email-verification` dan menyambungkan `down_revision` migrasi `20261207_0003` ke `"20261207_0003_v1"` sehingga `uv run alembic heads` menghasilkan tepat 1 head linier (`20261207_0003`).
- **Verifikasi di Branch:** Backend `84 passed, 2 skipped` (`ruff` 133 files & `mypy` 95 files 0 errors); Frontend `15 files / 31 passed`, `next build` `31/31` (termasuk `/verify-email`), `tsc` `0`.
