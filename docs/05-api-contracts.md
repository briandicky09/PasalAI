# 05 — API Contracts (MVP)

Dokumen ini mendefinisikan kontrak API REST dan SSE untuk seluruh modul **PasalAI** pada prefix `/api/v1`.

---

## 1. Konvensi Global API

### 1.1 Autentikasi & Keamanan Transport
- **Mekanisme Sesi Browser**: HttpOnly cookie (`pasalai_session`, `SameSite=Lax`, `Secure` di produksi).
- **Proteksi CSRF**: Untuk seluruh endpoint mutasi terautentikasi (`POST`, `PUT`, `PATCH`, `DELETE`), client wajib mengirim header `X-CSRF-Token` yang nilainya diperoleh saat login/bootstrap sesi (`/auth/me` atau `/auth/csrf`).
- **Otorisasi Server-Side**: Seluruh rute `/workspaces/{workspace_id}/*` memvalidasi keanggotaan dan peran pada setiap request.

### 1.2 Format Respons & Error Aman (Safe Error Envelope)
Respons sukses mengembalikan objek JSON langsung atau `{ "items": [...], "pagination": { "page": 1, "page_size": 20, "total": 42 } }`.

Seluruh error mengembalikan format seragam (tidak pernah membocorkan stack trace, SQL query, atau kredensial):
```json
{
  "error": {
    "code": "DOCUMENT_DUPLICATE",
    "message": "Dokumen PDF yang identik sudah ada di workspace ini.",
    "details": {
      "existing_document_id": "8e1d..."
    },
    "request_id": "req_01J..."
  }
}
```

### 1.3 Rate Limiting
Header standar pada endpoint yang dibatasi: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`. Jika terlampaui → `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`).

### 1.4 Kontrak SSE Streaming (`text/event-stream`)
Digunakan oleh endpoint chat terautentikasi dan Public Interactive Demo:
- `event: stage` → `{"stage": "searching" | "reranking" | "generating" | "verifying"}`
- `event: token` → `{"delta": "Berdasarkan Pasal 5..."}`
- `event: citations` → `{"citations": [{"marker": "c1", "document_id": "...", "document_title": "...", "chunk_id": "...", "page_number": 4, "source_excerpt": "...", "bboxes": [...], "verification_status": "SUPPORTED"}]}`
- `event: verification` → `{"answer_status": "ANSWERED" | "PARTIAL" | "ABSTAINED", "supported_claims": 3, "unsupported_claims": 0}`
- `event: abstention` → `{"reason_code": "INSUFFICIENT_EVIDENCE", "message": "Maaf, dokumen di workspace ini tidak memuat informasi yang cukup..."}`
- `event: done` → `{"message_id": "...", "latency_ms": 1840}`
- `event: error` → `{"code": "AI_PROVIDER_TIMEOUT", "message": "Terjadi gangguan sementara..."}`

---

## 2. Health & System Endpoints

| Method | Path | Auth | Ringkasan |
|---|---|---|---|
| `GET` | `/api/v1/health/live` | Publik | Liveness probe proses FastAPI (`200 OK`). |
| `GET` | `/api/v1/health/ready` | Publik | Readiness probe (cek koneksi PostgreSQL, Redis, Object Storage) → `200` / `503`. |

---

## 3. Module A — Autentikasi, Profil & Sesi

| Method | Path | Auth | Request Payload | Response / Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Publik (Rate-limited) | `{"full_name", "email", "password"}` | `201`: `{user, personal_workspace, csrf_token}` + Set-Cookie sesi. `409 EMAIL_ALREADY_EXISTS`, `422`. |
| `POST` | `/api/v1/auth/login` | Publik (Rate-limited) | `{"email", "password"}` | `200`: `{user, workspaces, csrf_token}` + Set-Cookie sesi. `401 INVALID_CREDENTIALS`. |
| `POST` | `/api/v1/auth/logout` | Authenticated + CSRF | `{}` | `200`: `{"status": "logged_out"}` + Clear cookie. |
| `POST` | `/api/v1/auth/logout-all` | Authenticated + CSRF | `{}` | `200`: mencabut seluruh sesi user kecuali/termasuk sesi ini. |
| `POST` | `/api/v1/auth/forgot-password` | Publik (Rate-limited) | `{"email"}` | `202`: respons generik `"Jika email terdaftar, tautan reset telah dikirim."` (anti user-enumeration). |
| `POST` | `/api/v1/auth/reset-password` | Publik | `{"token", "new_password"}` | `200`: `{"status": "password_reset"}`. `400 INVALID_OR_EXPIRED_TOKEN`. |
| `GET` | `/api/v1/auth/me` | Authenticated | — | `200`: `{user, workspaces, csrf_token}`. |
| `PATCH` | `/api/v1/auth/profile` | Authenticated + CSRF | `{"full_name"}` | `200`: `{user}`. |
| `POST` | `/api/v1/auth/change-password` | Authenticated + CSRF | `{"current_password", "new_password"}` | `200`. `400 INVALID_CURRENT_PASSWORD`. |
| `GET` | `/api/v1/auth/sessions` | Authenticated | — | `200`: daftar sesi aktif (dengan flag `is_current`, tanpa token mentah). |
| `DELETE` | `/api/v1/auth/sessions/{session_id}` | Authenticated + CSRF | — | `204` mencabut sesi milik sendiri. `404` jika milik user lain. |

---

## 4. Module B — Workspace, Keanggotaan, Undangan & Audit Logs

| Method | Path | Auth / Role | Request Payload | Response / Status Codes |
|---|---|---|---|---|
| `GET` | `/api/v1/workspaces` | Authenticated | — | `200`: daftar workspace milik user (`PERSONAL` & `ORGANIZATION`) beserta `my_role`. |
| `POST` | `/api/v1/workspaces` | Authenticated + CSRF | `{"name", "description"?}` | `201`: membuat `ORGANIZATION` workspace baru; pembuat menjadi `WORKSPACE_OWNER`. |
| `GET` | `/api/v1/workspaces/{workspace_id}` | Any Workspace Member | — | `200`: detail workspace + peran user saat ini. `403` jika bukan anggota. |
| `PATCH` | `/api/v1/workspaces/{workspace_id}` | `WORKSPACE_OWNER` + CSRF | `{"name"?, "description"?}` | `200`: detail workspace terbarui. |
| `DELETE` | `/api/v1/workspaces/{workspace_id}` | `WORKSPACE_OWNER` + CSRF | `{"confirm_name"}` | `204` (hanya untuk `ORGANIZATION`). `400 CANNOT_DELETE_PERSONAL_WORKSPACE`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/members` | Any Workspace Member | — | `200`: daftar `{user_id, full_name, email, role, joined_at}`. |
| `PATCH` | `/api/v1/workspaces/{workspace_id}/members/{user_id}` | `OWNER` / `ADMIN` + CSRF | `{"role": "WORKSPACE_ADMIN" \| "WORKSPACE_MEMBER"}` | `200`. `403` jika `ADMIN` mencoba mengubah `WORKSPACE_OWNER` atau mempromosikan ke `OWNER`. |
| `DELETE` | `/api/v1/workspaces/{workspace_id}/members/{user_id}` | `OWNER` / `ADMIN` + CSRF | — | `204`. `403` jika `ADMIN` mencoba menghapus `OWNER` atau sesama `ADMIN`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/invitations` | `OWNER` / `ADMIN` | `?status=PENDING` | `200`: daftar undangan workspace. |
| `POST` | `/api/v1/workspaces/{workspace_id}/invitations` | `OWNER` / `ADMIN` + CSRF | `{"email", "role": "WORKSPACE_ADMIN" \| "WORKSPACE_MEMBER"}` | `201`: `{invitation}`. `400 PERSONAL_WORKSPACE_NO_INVITES`, `409 ALREADY_MEMBER_OR_INVITED`. |
| `DELETE` | `/api/v1/workspaces/{workspace_id}/invitations/{invitation_id}` | `OWNER` / `ADMIN` + CSRF | — | `204` membatalkan undangan `PENDING`. |
| `POST` | `/api/v1/invitations/accept` | Authenticated + CSRF | `{"token"}` | `200`: `{workspace, role}`. `403 INVITATION_EMAIL_MISMATCH`, `400 INVITATION_EXPIRED`. |
| `POST` | `/api/v1/invitations/reject` | Authenticated + CSRF | `{"token"}` | `200`: `{"status": "REJECTED"}`. `403 INVITATION_EMAIL_MISMATCH`, `400 INVITATION_EXPIRED`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/audit-logs` | `OWNER` / `ADMIN` | `?page=1&page_size=20&action=` | `200`: daftar log aktivitas workspace terpaginasi. |

---

## 5. Module C — Manajemen Dokumen, Ingesti & PDF Viewer

| Method | Path | Auth / Role | Request / Query | Response / Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/workspaces/{workspace_id}/documents` | **`OWNER` / `ADMIN` / `MEMBER`** + CSRF | `multipart/form-data`: `file` (PDF), `title`?, `category`?, `document_number`?, `document_year`? | `202 Accepted`: `{document}` (`status="QUEUED"`). `400 INVALID_PDF`, `413 FILE_TOO_LARGE`, `422 PAGE_LIMIT_EXCEEDED`, `409 DOCUMENT_DUPLICATE`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/documents` | Any Workspace Member | `?q=&status=&category=&page=1&page_size=20` | `200`: daftar dokumen + status ingesti. |
| `GET` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}` | Any Workspace Member | — | `200`: metadata lengkap dokumen, progres ingesti, pesan error aman bila `FAILED`. |
| `PATCH` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}` | `OWNER` / `ADMIN` + CSRF | `{"title"?, "category"?, "document_number"?, "document_year"?}` | `200`: `{document}`. |
| `DELETE` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}` | **`OWNER` / `ADMIN` ONLY** + CSRF | — | `204`. `403` jika `WORKSPACE_MEMBER`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}/status` | Any Workspace Member | — | `200`: `{status, attempt_count, failure_code, failure_message, updated_at}`. |
| `POST` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}/retry` | `OWNER` / `ADMIN` / Uploader (jika `FAILED`) + CSRF | `{}` | `202`: `{status: "QUEUED"}`. `409 DOCUMENT_NOT_RETRYABLE`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}/view-url` | Any Workspace Member | — | `200`: `{"url": "https://...", "expires_in_seconds": 120, "title": "...", "page_count": 45}`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/documents/{document_id}/chunks/{chunk_id}` | Any Workspace Member | — | `200`: `{chunk_id, page_start, page_end, section_path, article_label, content, bboxes}`. |

---

## 6. Module D — AI Assistant & Pencarian Dokumen

| Method | Path | Auth / Role | Request / Query | Response / Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/workspaces/{workspace_id}/search` | Any Workspace Member + CSRF | `{"query", "document_ids"?: [...], "limit"?: 10}` | `200`: hasil hybrid search (RRF + Rerank) dengan `chunk_id`, `document_id`, `document_title`, `page_start`, `snippet`, `score`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/chat/sessions` | Any Workspace Member | `?page=1&page_size=20` | `200`: daftar chat session milik **user saat ini** di workspace tersebut. |
| `POST` | `/api/v1/workspaces/{workspace_id}/chat/sessions` | Any Workspace Member + CSRF | `{"title"?, "scoped_document_ids"?: [...]}` | `201`: `{session}`. |
| `GET` | `/api/v1/workspaces/{workspace_id}/chat/sessions/{session_id}` | Owner Sesi di Workspace | — | `200`: `{session, messages: [...dengan citations]}`. `404` jika sesi milik user lain. |
| `PATCH` | `/api/v1/workspaces/{workspace_id}/chat/sessions/{session_id}` | Owner Sesi + CSRF | `{"title"}` | `200`: `{session}`. |
| `DELETE` | `/api/v1/workspaces/{workspace_id}/chat/sessions/{session_id}` | Owner Sesi + CSRF | — | `204`. |
| `POST` | `/api/v1/workspaces/{workspace_id}/chat/sessions/{session_id}/messages` | Owner Sesi + CSRF | `{"content": "Apa kewajiban pengendali data pribadi?"}` | `200 text/event-stream` (SSE: `stage`, `token`, `citations`, `verification`, `abstention`, `done`). |

---

## 7. Module F — Public Interactive Demo

| Method | Path | Auth | Request / Query | Response / Status Codes |
|---|---|---|---|---|
| `GET` | `/api/v1/demo/documents` | Publik | — | `200`: daftar dokumen publik pra-muat di workspace demo (`is_demo=true`). |
| `GET` | `/api/v1/demo/documents/{document_id}/view-url` | Publik | — | `200`: presigned URL berumur singkat khusus dokumen demo. `404` jika `document_id` bukan milik workspace demo. |
| `GET` | `/api/v1/demo/prompts` | Publik | — | `200`: daftar contoh pertanyaan terkurasi + minimal 1 pertanyaan *out-of-scope*. |
| `POST` | `/api/v1/demo/ask` | Publik (Strict IP Rate Limit) | `{"question", "document_ids"?: [...]}` | `200 text/event-stream` (SSE identik dengan chat RAG, hanya menargetkan workspace demo). `429 RATE_LIMIT_EXCEEDED`. |

---

## 8. Platform Operations & Super Admin

| Method | Path | Auth / Role | Ringkasan |
|---|---|---|---|
| `GET` | `/api/v1/ops/ingestion-jobs` | `PLATFORM_OPERATOR` / `SUPER_ADMIN` | Daftar job ingesti lintas workspace (`?status=FAILED&page=1`). **Tanpa** isi teks dokumen atau download PDF. |
| `GET` | `/api/v1/ops/ingestion-jobs/{job_id}` | `PLATFORM_OPERATOR` / `SUPER_ADMIN` | Detail metrik & `error_detail_internal` untuk investigasi kegagalan. |
| `POST` | `/api/v1/ops/ingestion-jobs/{job_id}/retry` | `PLATFORM_OPERATOR` / `SUPER_ADMIN` + CSRF | Memasukkan kembali job gagal ke antrean `QUEUED`. |
| `GET` | `/api/v1/ops/health-summary` | `PLATFORM_OPERATOR` / `SUPER_ADMIN` | Kedalaman antrean ARQ, status DB/Redis/Storage, tingkat kegagalan 24 jam. |
| `GET` | `/api/v1/admin/users` | `SUPER_ADMIN` | Daftar pengguna platform + status aktif. |
| `PATCH` | `/api/v1/admin/users/{user_id}` | `SUPER_ADMIN` + CSRF | Aktivasi/nonaktifkan pengguna atau ubah `platform_role`. |
| `GET` | `/api/v1/admin/workspaces` | `SUPER_ADMIN` | Daftar workspace (hanya metadata agregat: nama, tipe, jumlah dokumen/anggota). |
| `GET` | `/api/v1/admin/eval-runs` | `SUPER_ADMIN` | Daftar riwayat benchmark evaluasi (40 kasus). |
| `POST` | `/api/v1/admin/eval-runs` | `SUPER_ADMIN` + CSRF | Memicu evaluasi untuk mode `VECTOR_ONLY`, `HYBRID_RRF`, atau `HYBRID_RRF_RERANK`. |
| `GET` | `/api/v1/admin/eval-runs/{eval_run_id}` | `SUPER_ADMIN` | Detail seluruh metrik agregat & hasil per kasus (`eval_case_results`). |
