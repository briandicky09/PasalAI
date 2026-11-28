# 09 — Testing Strategy, CI/CD & Acceptance Criteria

Dokumen ini menetapkan strategi pengujian menyeluruh (**Pytest**, **Vitest**, **Authorization/IDOR Suite**, **AI Evaluation Suite**), pipeline **GitHub Actions CI**, serta **Acceptance Criteria** untuk seluruh modul dan **Definition of MVP Complete**.

---

## 1. Piramida Pengujian (Testing Strategy)

### 1.1 Backend Unit Tests (`pytest tests/unit`)
Menguji logika domain secara cepat tanpa ketergantungan jaringan eksternal (menggunakan fake/mock provider):
- **State Machine & Validator**: Validasi magic bytes `%PDF-`, deteksi file korup/terenkripsi, batas ukuran/halaman, serta transisi valid `QUEUED → PARSING → CHUNKING → EMBEDDING → INDEXED / FAILED`.
- **Indonesian Legal Chunker**: Memastikan struktur `BAB`, `Pasal`, `Ayat` tidak terpotong sembarangan, `section_path` akurat, dan overlap token konsisten.
- **RRF & Evidence Gate**: Verifikasi perhitungan skor Reciprocal Rank Fusion ($k=60$) dan penolakan otomatis (*abstention*) ketika skor reranker di bawah ambang batas.
- **Citation Verifier**: Memastikan `chunk_id` fiktif dibuang, `page_number` & `source_excerpt` disinkronkan dari DB, dan klaim `UNSUPPORTED` memicu downgrade ke `ABSTAINED`.
- **RBAC Policy Helpers**: Uji unit seluruh aturan izin peran workspace dan platform.

### 1.2 Backend Integration Tests (`pytest tests/integration`)
Dijalankan melawan **PostgreSQL + `pgvector`**, **Redis**, dan **MinIO/S3 test bucket** nyata (dengan AI provider test double deterministik):
- Registrasi atomik membuat user + Personal Workspace + `WORKSPACE_OWNER`.
- Pembuatan Organization Workspace, undangan email, penerimaan undangan, dan pemblokiran undangan pada Personal Workspace.
- Unggah PDF oleh `OWNER`, `ADMIN`, dan `MEMBER` + penolakan duplikat SHA-256 (`409`) di workspace sama + pengizinan file sama di workspace berbeda.
- Eksekusi worker ARQ end-to-end hingga status `INDEXED` dan retry setelah `FAILED`.
- Hybrid Retrieval (Vector + FTS + RRF) dan streaming SSE chat + penyimpanan `citations` & `retrieval_traces`.
- Public Demo endpoint terpisah, tanpa login, dan rate-limited (`429`).

### 1.3 Security & Tenant Isolation Matrix (`pytest tests/security`)
Suite wajib sebelum rilis setiap fitur baru:
| Skenario Uji | Aktor | Target | Hasil Wajib |
|---|---|---|---|
| **IDOR Dokumen Lintas Workspace** | Anggota WS A | `GET /workspaces/{wsB}/documents/{docB}` | `403 Forbidden` |
| **IDOR View URL PDF Lintas Workspace** | Anggota WS A | `GET /workspaces/{wsB}/documents/{docB}/view-url` | `403 Forbidden` |
| **Kebocoran Retrieval RAG** | Anggota WS A | Query chat di WS A dengan kata kunci unik dokumen WS B | `0` chunk WS B terambil; AI abstention |
| **Penghapusan oleh Member** | `WORKSPACE_MEMBER` | `DELETE /workspaces/{ws}/documents/{doc}` | `403 Forbidden` |
| **Admin Menurunkan Owner** | `WORKSPACE_ADMIN` | `PATCH /workspaces/{ws}/members/{ownerId}` | `403 Forbidden` |
| **Privasi Chat Antar Anggota** | `WORKSPACE_OWNER` | `GET /workspaces/{ws}/chat/sessions/{memberSessionId}` | `404 Not Found` / `403` |
| **Operator Mengakses Isi Privat** | `PLATFORM_OPERATOR` | `GET /workspaces/{ws}/documents/{id}/view-url` & `/ops/*` | `403` untuk isi privat; `/ops/*` bebas teks chunk |
| **Demo Leakage Check** | Pengunjung Demo | `POST /demo/ask` dengan pertanyaan tentang dokumen privat | Hanya mencari workspace demo; abstention |
| **Mutasi Tanpa CSRF Token** | User Login | `POST` / `DELETE` dengan cookie sah tanpa `X-CSRF-Token` | `403 CSRF_VALIDATION_FAILED` |

### 1.4 Frontend Tests (`vitest`)
- Pengujian rendering bersyarat berdasarkan peran (tombol Hapus hanya tampil bagi Owner/Admin; tombol Undang tidak muncul di Personal Workspace).
- Pengujian seluruh state UI: **loading**, **empty**, **success**, dan **error** dalam Bahasa Indonesia yang bersih.
- Pengujian parser SSE client (`stage`, `token`, `citations`, `verification`, `abstention`, `done`).
- Pengujian interaksi klik badge sitasi memicu navigasi halaman pada komponen PDF Viewer.

### 1.5 AI Quality Regression Suite (`eval/`)
- Dijalankan secara terpisah (manual/nightly atau sebelum milestone release) menggunakan 40 kasus golden dataset untuk memverifikasi tidak ada regresi pada `Recall@5`, `Citation Support Rate`, dan `Abstention Accuracy`.

---

## 2. GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)

Setiap Pull Request dan push ke `main` menjalankan job paralel berikut:
1. **`backend-quality`**: `ruff check`, `ruff format --check`, dan static type check (`mypy` / `pyright`).
2. **`backend-test`**: Menjalankan service container `pgvector/pgvector:pg16` dan `redis:7-alpine`, menjalankan `alembic upgrade head`, lalu mengeksekusi `pytest tests/unit tests/integration tests/security`.
3. **`frontend-quality-and-test`**: `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm test` (Vitest), dan `npm run build` (Next.js production build check).
4. **`docker-compose-validate`**: `docker compose config --quiet` untuk memastikan konfigurasi kontainer selalu valid.

---

## 3. Acceptance Criteria Per Modul & Definition of MVP Complete

### 3.1 Kriteria Penerimaan Fitur Inti (Given / When / Then)
- **AC-AUTH-01 (Registrasi & Personal Workspace)**:
  - *Given* pengunjung baru mengisi form registrasi valid, *When* ia mengirimkan form, *Then* akun dibuat, sesi cookie aktif diterbitkan, dan 1 Personal Workspace otomatis tersedia dengan pengguna tersebut sebagai `WORKSPACE_OWNER`.
- **AC-WS-01 (Organization & RBAC)**:
  - *Given* pengguna membuat Organization Workspace dan mengundang Pengguna B sebagai `WORKSPACE_MEMBER` serta Pengguna C sebagai `WORKSPACE_ADMIN`, *When* C mencoba menurunkan peran Owner, *Then* backend menolak dengan `403`; *When* B mengunggah PDF, *Then* unggahan diterima; *When* B mencoba menghapus PDF, *Then* backend menolak dengan `403`.
- **AC-DOC-01 (Deduplikasi & Ingesti Asinkron)**:
  - *Given* PDF valid diunggah ke Workspace X, *When* proses berjalan, *Then* API segera mengembalikan `202` (`QUEUED`), worker memproses `PARSING → CHUNKING → EMBEDDING → INDEXED`, dan jika file identik (SHA-256 sama) diunggah ulang ke Workspace X, API menolak dengan `409 Conflict`.
- **AC-AI-01 (Grounded Answer, Streaming & Verifikasi Sitasi)**:
  - *Given* dokumen regulasi telah berstatus `INDEXED`, *When* anggota workspace menanyakan klausul spesifik, *Then* jawaban di-stream via SSE, setiap sitasi merujuk `chunk_id` valid milik workspace tersebut, klaim terverifikasi `SUPPORTED`, dan klik sitasi membuka PDF Viewer tepat pada halaman terkait serta menampilkan kutipan sumber.
- **AC-AI-02 (Honest Abstention)**:
  - *Given* pertanyaan di luar isi dokumen workspace atau bukti terlalu lemah, *When* pipeline RAG dijalankan, *Then* evidence gate atau verifier memicu respons `ABSTAINED` dalam Bahasa Indonesia yang jujur tanpa mengarang nomor pasal atau halaman.
- **AC-DEMO-01 (Public Interactive Demo)**:
  - *Given* pengunjung belum login membuka `/demo`, *When* ia memilih contoh pertanyaan terdukung maupun pertanyaan *out-of-scope*, *Then* sistem menampilkan jawaban grounded bersitasi untuk pertanyaan terdukung, melakukan abstention untuk pertanyaan *out-of-scope*, tidak pernah mengakses workspace privat mana pun, dan menerapkan batas rate limit IP.

### 3.2 Checklist Definition of MVP Complete (Blueprint Section 14)
1. [ ] Pengguna dapat mendaftar dan langsung memperoleh Personal Workspace.
2. [ ] Pengguna dapat membuat Organization Workspace.
3. [ ] Peran `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, dan `WORKSPACE_MEMBER` berfungsi tepat.
4. [ ] Baik Admin maupun Member dapat mengunggah dokumen PDF.
5. [ ] Dokumen diproses secara asinkron (`QUEUED → PARSING → CHUNKING → EMBEDDING → INDEXED / FAILED`).
6. [ ] Dokumen dapat dicari melalui hybrid retrieval (Vector + FTS + RRF + Reranker).
7. [ ] Pengguna dapat mengajukan pertanyaan atas dokumen terotorisasi.
8. [ ] Jawaban AI di-stream ke frontend via SSE.
9. [ ] Jawaban menyertakan sitasi yang terverifikasi secara multi-lapis.
10. [ ] Mengklik sitasi menavigasi PDF Viewer ke halaman yang tepat.
11. [ ] Pertanyaan yang tidak didukung bukti memicu *honest abstention*.
12. [ ] Isolasi workspace lulus seluruh pengujian otorisasi & anti-IDOR.
13. [ ] Aplikasi web responsif di desktop, tablet, dan mobile.
14. [ ] Seluruh automated test (Pytest, Vitest, CI) lulus hijau.
15. [ ] Public interactive demo berjalan tanpa mengekspos data privat.
16. [ ] Aplikasi dapat di-deploy dan diakses melalui URL live.
