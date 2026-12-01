# PasalAI — Laporan Implementasi Security Hardening (Phase 7)

Dokumen ini merangkum seluruh penguatan keamanan aktual yang diterapkan ke dalam kode sumber PasalAI pada Phase 7 serta posisi arsitektural sebelum memasuki pengujian penerimaan akhir.

---

## 1. Penguatan Core Middleware, Konfigurasi & Logging

| Area | Implementasi Nyata | Berkas |
|---|---|---|
| **Security Headers Backend** | Menambahkan `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, serta `Cache-Control: no-store` untuk seluruh endpoint `/api/v1/`. | [middleware.py](../backend/app/core/middleware.py) |
| **Sanitasi `X-Request-ID`** | Validasi regex `^[A-Za-z0-9_.-]{1,64}$` sebelum disuntikkan ke log dan tabel `audit_logs`, mencegah CRLF/log injection dan DB truncation. | [middleware.py](../backend/app/core/middleware.py) |
| **Failsafe Konfigurasi Produksi** | `validate_production_secrets` menolak wildcard `CORS_ORIGINS="*"`, marker secret lokal (`local-ephemeral`, `dev-only`, `changeme`, dll.), sandi `pasalai_local_dev_pw` pada `DATABASE_URL` (`staging`/`production`), serta `EMAIL_DRIVER="dev"` pada `production`. | [config.py](../backend/app/core/config.py) |
| **Sanitasi Log & Error String** | Penambahan `sanitize_error_string` untuk menyamarkan kredensial URL (`://user:pass@` maupun `://:pass@`), token `Bearer`, secret inline (`password=`, `api_key=`, `token=`), dan karakter kontrol, diterapkan pada `redact_sensitive_fields` serta penyimpanan `error_detail_internal`. | [logging.py](../backend/app/core/logging.py) |

---

## 2. Autentikasi, Sesi, CSRF & Rate Limiting

1. **Verifikasi Waktu Konstan (`get_dummy_password_hash`):** Saat login gagal karena email tidak ditemukan, backend tetap mengeksekusi verifikasi Argon2id dummy sehingga tidak membocorkan informasi keberadaan akun melalui perbedaan waktu respons. (`backend/app/core/security.py`, `backend/app/modules/auth/service.py`)
2. **Audit Log Percobaan Login Gagal (`USER_LOGIN_FAILED`):** Setiap kegagalan kredensial maupun login akun non-aktif dicatat ke `audit_logs` tanpa pernah menyertakan teks sandi percobaan.
3. **Cakupan Rate Limiter Diperluas & Memory Bounded:**
   - Menambahkan pembatasan laju pada `/auth/reset-password`, `/auth/change-password`, `/invitations/accept`, `/invitations/reject`, `/workspaces/{id}/documents`, `/workspaces/{id}/search`, dan `/workspaces/{id}/chat/sessions/{id}/messages` melengkapi `/auth/register`, `/auth/login`, `/auth/forgot-password`, dan `/demo/ask`.
   - Pemangkasan bucket memori fallback otomatis saat cache fallback mencapai 5000 kunci aktif (`backend/app/core/rate_limit.py`).

---

## 3. Upload PDF, Parser, Worker ARQ & Isolasi Tenant

1. **Streaming Upload & Penolakan Awal:** Endpoint unggah membaca stream potongan `64 KiB` dan langsung menghentikan transfer dengan HTTP `413 FILE_TOO_LARGE` jika melampaui `max_upload_size_bytes`. (`backend/app/modules/documents/router.py`)
2. **Validasi Nama File & Ekstensi:** `sanitize_pdf_filename` membuang path traversal (`..`, `/`, `\`) dan karakter berbahaya, sementara `validate_pdf_bytes` menolak ekstensi non-`.pdf` sebelum memanggil parser PyMuPDF, serta membatasi panjang metadata PDF. (`backend/app/modules/documents/validator.py`, `backend/app/modules/documents/service.py`)
3. **Perlindungan PDF Decompression / Text Bomb:** `parse_pdf_document` membersihkan `\x00` dan membatasi jumlah karakter terekstrak maksimal `2_000_000` karakter (`PDF_TEXT_LIMIT_EXCEEDED`). (`backend/app/ai/parser.py`)
4. **Integritas & Isolasi Worker ARQ:** `ingest_document` memvalidasi format UUID `job_id`, memverifikasi `doc.workspace_id == job.workspace_id` (`WORKSPACE_MISMATCH`), menyamarkan `internal_detail`, serta mengunci `job_timeout = 300`, `max_tries = 3`, dan `keep_result = 300` pada `WorkerSettings`. (`backend/app/workers/ingestion_tasks.py`, `backend/app/workers/arq_app.py`)
5. **Audit Trail & Penanganan Kegagalan Antrean:** `DOCUMENT_RETRIED` dicatat untuk retry pengguna dan error enqueue pada retry dokumen/ops disamarkan tanpa mengekspos URI Redis internal. (`backend/app/modules/documents/service.py`, `backend/app/modules/admin/router.py`)

---

## 4. Keamanan Pipeline AI / RAG

- `sanitize_untrusted_text` mensterilkan karakter kontrol dan meng-escape delimiter XML pada judul dokumen, section, pertanyaan pengguna, riwayat chat, klaim, dan isi sumber.
- Pertanyaan pengguna dibungkus eksplisit dalam tag `<user_question>...</user_question>`, dengan instruksi sistem bahwa `<document_context>`, `<user_question>`, `<claim>`, dan `<source>` merupakan data tidak tepercaya yang tidak dapat menimpa aturan sistem.
- `format_document_context` memberlakukan batas anggaran total karakter (`max_total_chars = 32_000`). (`backend/app/ai/prompts.py`)

---

## 5. Frontend Next.js & Kontainer Infrastruktur

- **Next.js Security Headers (`frontend/next.config.ts`):** `poweredByHeader: false`, `Content-Security-Policy` (tanpa mengizinkan framing/`object-src`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Cache-Control: no-store` untuk rute `/app/:path*` dan `/ops/:path*`.
- **Sanitasi URL Terpusat (`frontend/src/lib/utils/safe-url.ts`):** `getSafeNextPath` mencegah *open redirect* saat login; `getSafeHttpUrl` membatasi sumber PDF Viewer dan tautan buka tab baru (`rel="noopener noreferrer"`) hanya pada skema `http:`/`https:`.
- **Docker & Compose Hardening:** Container `backend` dan `worker` berjalan sebagai `appuser` non-root dengan `UV_CACHE_DIR=/tmp/uv-cache` dan `--no-sync`; `docker-compose.yml` mengikat port layanan internal dev ke `127.0.0.1` dan menerapkan `no-new-privileges:true` pada layanan Compose dev & prod.
