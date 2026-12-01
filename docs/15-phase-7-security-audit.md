# PasalAI — Laporan Audit Keamanan Menyeluruh (Phase 7 Security Audit)

> **Cakupan & Batasan Lingkungan Audit:** Audit ini mencakup seluruh lapisan aplikasi (*backend FastAPI, sistem autentikasi & RBAC/IDOR, validasi PDF & worker ARQ, pipeline RAG & prompt injection, frontend Next.js, konfigurasi Docker/Compose/CI, serta audit dependensi npm*). Eksekusi terhadap database PostgreSQL live, Redis, MinIO, dan Docker daemon berstatus **`NOT VERIFIED`** karena Docker/daemon eksternal tidak aktif di host lokal. Alat static security Python (`bandit`, `pip-audit`, `safety`) tidak terpasang terpisah pada virtualenv, sehingga analisis statis keamanan Python diverifikasi menggunakan aturan Ruff `S` (Bandit ruleset, `pyproject.toml`) + review kode manual penuh.

---

## 1. Ringkasan Klasifikasi Temuan

| Tingkat | Ditemukan pada Audit | Diselesaikan (Phase 7) | Sisa Risiko / Catatan Terbuka |
|---|---:|---:|---|
| **CRITICAL** | 0 | 0 | 0 |
| **HIGH** | 4 | 4 | 0 pada kode aplikasi (`FH-DEP-01` dependensi `next`/`postcss` berstatus *High/Moderate npm advisory*, dijelaskan pada Bagian 3). |
| **MEDIUM** | 5 | 5 | 0 |
| **LOW** | 2 | 2 | 0 |
| **INFO** | 2 | — | Rekomendasi pemindaian image Docker & TLS proxy pada Phase 8 (di luar cakupan saat ini). |

---

## 2. Daftar Temuan & Status Mitigasi

### Temuan `HIGH`

1. **`P7-HIGH-01` — Tidak Ada HTTP Security Headers & `X-Request-ID` Tidak Divalidasi**
   - **Lokasi:** `backend/app/core/middleware.py`, `frontend/next.config.ts`
   - **Risiko:** Respons API/Frontend belum memancarkan header defensif (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, `Cache-Control: no-store` pada endpoint sensitif `/api/v1/`, `/app/*`, `/ops/*`). Selain itu, `RequestContextMiddleware` meneruskan nilai header `X-Request-ID` mentah tanpa validasi panjang/karakter (berisiko log injection / overflow kolom `AuditLog.request_id VARCHAR(64)`).
   - **Status:** **RESOLVED** (`_normalize_request_id` + header keamanan di backend & `next.config.ts`).

2. **`P7-HIGH-02` — Failsafe Produksi Tidak Memblokir `CORS_ORIGINS="*"`, Sandi DB Default, & `EMAIL_DRIVER=dev`**
   - **Lokasi:** `backend/app/core/config.py`
   - **Risiko:** Validator produksi hanya memeriksa `SECRET_KEY` dan `S3_SECRET_KEY`. Konfigurasi wildcard `CORS_ORIGINS="*"` dengan `allow_credentials=True`, sandi lokal `pasalai_local_dev_pw` pada `DATABASE_URL`, atau `EMAIL_DRIVER=dev` pada environment `production` berpotensi lolos startup.
   - **Status:** **RESOLVED** (diperketat di `Settings.validate_production_secrets`).

3. **`P7-HIGH-03` — Upload PDF Unbounded di Memori, Ekstensi Menyesatkan, & Text-Bomb Parsing**
   - **Lokasi:** `backend/app/modules/documents/router.py`, `backend/app/modules/documents/validator.py`, `backend/app/modules/documents/service.py`, `backend/app/ai/parser.py`, `backend/app/workers/ingestion_tasks.py`
   - **Risiko:** `await file.read()` membaca keseluruhan payload sebelum batas `max_upload_size_bytes` diperiksa; ekstensi non-`.pdf` (mis. `.html`/`.svg`) dengan header `%PDF-` tidak ditolak di validator; `parse_pdf_document` tidak memiliki batas total karakter hasil ekstraksi (risiko *PDF decompression/text bomb* & NUL byte `\x00`); serta worker ARQ tidak memverifikasi `doc.workspace_id == job.workspace_id` atau mensterilkan error koneksi.
   - **Status:** **RESOLVED** (streaming chunk cap `64 KiB`, `sanitize_pdf_filename`, penolakan ekstensi non-`.pdf`, `max_extracted_chars = 2_000_000`, NUL strip, dan cross-workspace guard di worker).

4. **`P7-HIGH-04` — Endpoint Mutasi & AI Tanpa Rate Limiting**
   - **Lokasi:** `backend/app/modules/auth/router.py`, `backend/app/modules/workspaces/router.py`, `backend/app/modules/documents/router.py`, `backend/app/modules/chat/router.py`
   - **Risiko:** `POST /auth/reset-password`, `POST /auth/change-password`, `POST /invitations/accept`, `POST /invitations/reject`, `POST /workspaces/{id}/documents`, `POST /workspaces/{id}/search`, dan `POST /workspaces/{id}/chat/sessions/{id}/messages` belum dilindungi pembatas frekuensi (*rate limit*), membuka peluang brute-force token, spam upload, dan abuse biaya AI.
   - **Status:** **RESOLVED** (seluruh 7 endpoint dilindungi `enforce_rate_limit` berbasis IP/scope dan mengembalikan HTTP `429` dengan header `X-RateLimit-*`).

---

### Temuan `MEDIUM`

5. **`P7-MED-01` — Timing Side-Channel pada Login & Absennya Audit Log Gagal Login**
   - **Lokasi:** `backend/app/core/security.py`, `backend/app/modules/auth/service.py`
   - **Risiko:** Ketika email tidak terdaftar (`user is None`), verifikasi Argon2id dilewati sehingga latensi respon lebih cepat dibanding email terdaftar. Selain itu percobaan login gagal belum dicatat pada `audit_logs`.
   - **Status:** **RESOLVED** (`get_dummy_password_hash()` untuk verifikasi konstan + pencatatan audit `USER_LOGIN_FAILED` tanpa menyimpan password percobaan).

6. **`P7-MED-02` — Pengerasan Prompt Injection Breakout, Budget Konteks, & Redaksi Kredensial URL/Bearer di Log**
   - **Lokasi:** `backend/app/ai/prompts.py`, `backend/app/core/logging.py`
   - **Risiko:** Pertanyaan pengguna tidak dibungkus delimiter XML terpisah (`<user_question>`) dan kontrol panjang konteks total belum dibatasi; selain itu `sanitize_error_string` untuk menyamarkan `user:pass@` di URL PostgreSQL/Redis maupun token `Bearer` pada string error belum tersedia.
   - **Status:** **RESOLVED** (`sanitize_untrusted_text`, `<user_question>`, `max_total_chars = 32_000`, serta `sanitize_error_string` diterapkan pada `_redact_value` log & `error_detail_internal`).

7. **`P7-MED-03` — Validasi Protokol URL Eksternal PDF Viewer & `rel="noopener noreferrer"`**
   - **Lokasi:** `frontend/src/lib/utils/safe-url.ts`, `frontend/src/components/pdf-viewer/pdf-citation-viewer.tsx`, `frontend/src/app/login/page.tsx`
   - **Risiko:** `pdfUrl` diteruskan langsung ke `pdfjsLib.getDocument` dan `<a href={pdfUrl}>` tanpa allowlist skema `http:`/`https:`.
   - **Status:** **RESOLVED** (`getSafeHttpUrl` + `getSafeNextPath` terpusat dan teruji).

8. **`P7-MED-04` — Container Backend & Worker Berjalan sebagai `root` serta Port DB/Redis/MinIO Terbuka ke `0.0.0.0`**
   - **Lokasi:** `infra/docker/backend.Dockerfile`, `infra/docker/worker.Dockerfile`, `docker-compose.yml`, `docker-compose.prod.yml`
   - **Risiko:** Container `backend` & `worker` dijalankan sebagai user `root`; port layanan dev (`postgres`, `redis`, `minio`, `mailpit`) mengikat semua interface (`0.0.0.0`).
   - **Status:** **RESOLVED** (`appuser` non-root di kedua Dockerfile + `HEALTHCHECK`, port dev diikat ke `127.0.0.1`, dan `security_opt: ["no-new-privileges:true"]`).

9. **`P7-MED-05` — Pertumbuhan Tak Terbatas `_memory_buckets` Saat Redis Tidak Aktif**
   - **Lokasi:** `backend/app/core/rate_limit.py`
   - **Risiko:** Fallback rate limiter berbasis memori menyimpan dictionary per IP/scope tanpa pembersihan bucket kadaluarsa.
   - **Status:** **RESOLVED** (pemangkasan bucket usang saat ukuran mencapai ambang 5000 entri).

---

### Temuan `LOW`

10. **`P7-LOW-01` — Retry Dokumen User & Admin Belum Mencatat Audit Log Lengkap / Menangani Kegagalan Antrean Secara Aman**
    - **Lokasi:** `backend/app/modules/documents/service.py`, `backend/app/modules/admin/router.py`
    - **Status:** **RESOLVED** (`DOCUMENT_RETRIED` dicatat dengan `ip_address` & `request_id`; kegagalan `enqueuer` ditangani tanpa bocor kredensial koneksi).

11. **`P7-LOW-02` — Timeout & Retry Policy Worker ARQ Belum Eksplisit**
    - **Lokasi:** `backend/app/workers/arq_app.py`
    - **Status:** **RESOLVED** (`job_timeout = 300`, `max_tries = 3`, `keep_result = 300`).

---

## 3. Catatan Dependensi & Temuan `INFO`

- **`FH-DEP-01` (`npm audit --omit=dev`):** Pada dependensi produksi frontend ditemukan **2 advisory (`1 moderate`, `1 high`)** yang bersumber dari rantai `next -> postcss <=8.5.22`, dengan rekomendasi perbaikan upstream berupa *breaking major upgrade* ke `next@16.4.6`. Tidak terdapat vulnerability berstatus **`critical`** pada dependensi produksi (`npm audit --omit=dev --audit-level=critical` lolos), dan upgrade mayor `Next.js 15 -> 16` **tidak dipaksakan** agar stabilitas App Router & build terjaga. Status ini dicatat secara jujur sebagai *known upstream dependency risk* untuk evaluasi terjadwal sebelum rilis Phase 8.
- **Alat Python Security Scanner Terpisah (`bandit`, `pip-audit`, `safety`):** Tidak terpasang pada virtualenv host lokal; aturan Ruff kategori **`S` (Bandit ruleset)** telah dijalankan dan lolos bersih pada seluruh direktori `app/` dan `tests/`.
- **`INFO-01` (Reverse Proxy & Secret Management Produksi):** TLS termination, HSTS, dan rotasi secret produksi menjadi tanggung jawab Phase 8 (*Deployment & Release*) sesuai [infra/nginx/pasalai.conf.example](../infra/nginx/pasalai.conf.example) yang telah disiapkan.
