# PasalAI — Dokumentasi Arsitektur & Spesifikasi Teknis (Phase 0)

> **Understand Every Document. Verify Every Answer.**
> Platform Intelijen Regulasi & Dokumen berbasis Grounded AI untuk individu dan organisasi di Indonesia.

Dokumen ini merupakan **Baseline Arsitektur & Spesifikasi Teknis Resmi (Phase 0)** untuk membangun **PasalAI** sebagai aplikasi web SaaS responsif yang andal, aman, terukur, dan terverifikasi. Seluruh isi folder `/docs` disusun secara ketat mengikuti **Master Product Blueprint — PasalAI** tanpa mengubah satu pun keputusan produk yang telah ditetapkan.

---

## 1. Indeks Dokumentasi

| No | Dokumen | Ringkasan Isi |
|---|---|---|
| 00 | [README.md](./README.md) | Ringkasan eksekutif, indeks dokumen, keputusan produk terkunci, dan daftar asumsi (`ASM-01` s.d. `ASM-10`). |
| 01 | [01-requirements.md](./01-requirements.md) | Batasan cakupan MVP, kebutuhan fungsional (`FR-*`) per modul, kebutuhan nonfungsional (`NFR-*`), serta standar UX/UI. |
| 02 | [02-system-architecture.md](./02-system-architecture.md) | Diagram arsitektur sistem (Modular Monolith + ARQ Worker), diagram sekuens utama, isolasi multi-tenant, dan topologi deployment. |
| 03 | [03-erd.md](./03-erd.md) | Entity Relationship Diagram (`erDiagram`), definisi lengkap 15 tabel relasional PostgreSQL + `pgvector`, indeks, dan konvensi object storage. |
| 04 | [04-role-permission-matrix.md](./04-role-permission-matrix.md) | Taksonomi peran platform & workspace, matriks izin lintas 8 domain, aturan guardrails, dan arsitektur penegakan RBAC/IDOR di backend. |
| 05 | [05-api-contracts.md](./05-api-contracts.md) | Konvensi global REST & SSE (`/api/v1`), skema error aman, serta kontrak lengkap endpoint seluruh modul MVP dan ops/admin. |
| 06 | [06-document-ingestion-state-machine.md](./06-document-ingestion-state-machine.md) | State machine ingesti dokumen (`QUEUED` → `PARSING` → `CHUNKING` → `EMBEDDING` → `INDEXED` / `FAILED`), validasi upload, chunking legal Indonesia, dan edge cases. |
| 07 | [07-ai-rag-pipeline.md](./07-ai-rag-pipeline.md) | Arsitektur Hybrid RAG (Vector + PostgreSQL FTS + RRF + Cross-Encoder Reranker), Gate Kecukupan Bukti, Verifikasi Sitasi Multi-Lapis, Abstention, dan Evaluasi 40 kasus. |
| 08 | [08-repository-structure.md](./08-repository-structure.md) | Struktur monorepo (`/frontend`, `/backend`, `/eval`, `/infra`, `/docs`), batas ketergantungan antar-modul, dan tata kelola konfigurasi. |
| 09 | [09-testing-and-acceptance-criteria.md](./09-testing-and-acceptance-criteria.md) | Strategi pengujian berlapis (Pytest, Vitest, IDOR matrix, Eval suite), pipeline GitHub Actions CI, dan Acceptance Criteria (Given/When/Then) MVP. |
| 10 | [10-risks-security-and-dependencies.md](./10-risks-security-and-dependencies.md) | Matriks risiko teknis, risiko keamanan (termasuk LLM/RAG security), rencana mitigasi, dan daftar dependensi stabil yang terkunci. |
| 18 | [18-pre-release-storage-baseline.md](./18-pre-release-storage-baseline.md) | Baseline penggunaan SSD lokal, repositori, cache global, dan strategi hemat ruang sebelum verifikasi pra-rilis. |
| 19 | [19-pre-release-verification-report.md](./19-pre-release-verification-report.md) | Laporan lengkap verifikasi pra-rilis Phase 0–7 (kualitas kode, audit keamanan dependensi, Playwright E2E, CI cloud-first, AI, cleanup, dan gerbang akhir). |
| 20 | [20-pre-release-risk-register.md](./20-pre-release-risk-register.md) | Register risiko pra-rilis, blocker yang tersisa sebelum Phase 8, mitigasi, dan pemilik keputusan. |

---

## 2. Keputusan Produk Terkunci (Immutable Product Decisions)

Seluruh rancangan di folder `/docs` mematuhi keputusan final berikut dan **tidak boleh diubah tanpa otorisasi eksplisit**:

| Aspek | Keputusan Final |
|---|---|
| **Target Pengguna** | Pengguna individu dan organisasi. |
| **Arsitektur Workspace** | Hybrid **Personal Workspace** (otomatis dibuat saat registrasi, user menjadi `WORKSPACE_OWNER`) dan **Organization Workspace** (dibuat & dikelola oleh Owner). |
| **Peran Global vs Workspace** | Pengguna individu adalah akun normal dengan personal workspace otomatis. **Individual User** tidak diimplementasikan sebagai global authorization role terpisah. |
| **Multi-Workspace Membership** | Satu pengguna dapat tergabung di banyak workspace dengan peran berbeda (`WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, `WORKSPACE_MEMBER`). |
| **Hak Unggah Dokumen** | `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, dan `WORKSPACE_MEMBER` **semuanya dapat mengunggah PDF**. |
| **Hak Hapus Dokumen** | Hanya `WORKSPACE_OWNER` dan `WORKSPACE_ADMIN` yang dapat menghapus dokumen. |
| **Isolasi Dokumen** | Setiap dokumen dimiliki oleh tepat satu workspace. Isolasi wajib ditegakkan di backend & database. |
| **Penyimpanan Biner PDF** | Disimpan di private S3-compatible object storage, bukan sebagai BLOB besar di PostgreSQL. |
| **Bahasa Utama** | Bahasa Indonesia (UI menggunakan bahasa yang sederhana, jelas, dan menghindari jargon teknis yang tidak perlu). |
| **Format Dokumen Awal** | PDF (tanpa OCR pada MVP). |
| **Platform** | Aplikasi Web Responsif saja (Next.js App Router). |
| **Karakteristik AI Inti** | Ingesti andal, hybrid retrieval, grounded answer generation, sitasi terverifikasi, dan **honest abstention** (bukan chatbot generik). |

---

## 3. Daftar Asumsi Terdokumentasi (Assumptions Register)

Status di bawah membedakan secara tegas antara status implementasi kode (`IMPLEMENTED`), verifikasi teknis (`VERIFIED` / `NOT VERIFIED`), dan konfirmasi keputusan produk oleh pemilik produk (`PENDING CONFIRMATION` vs `Disetujui`):

| ID | Asumsi yang Diterapkan | Alasan & Dampak Teknis | Status |
|---|---|---|---|
| **ASM-01** | **Batas Ukuran & Halaman PDF MVP**: Maksimal **25 MB** per file (`max_upload_size_mb = 25`) dan **300 halaman** per dokumen (`max_pdf_pages = 300`, dapat dikonfigurasi lewat env). | Melindungi worker dari OOM dan menjaga waktu ingesti tetap responsif pada arsitektur single-node/small cluster MVP. | `IMPLEMENTED` · `VERIFIED` (unit/integrasi) · Konfirmasi angka produk: `PENDING CONFIRMATION` |
| **ASM-02** | **Personal Workspace Bersifat Single-Member**: Personal workspace tidak mendukung undangan anggota lain (`workspace_invitations` dan penambahan member hanya aktif untuk `ORGANIZATION` workspace). | Memisahkan ruang kerja pribadi dan kolaborasi tim secara jelas tanpa kerumitan transfer kepemilikan personal workspace. | `IMPLEMENTED` · `VERIFIED` (integrasi RBAC/WS) · Konfirmasi kebijakan produk: `PENDING CONFIRMATION` |
| **ASM-03** | **Mekanisme Sesi Browser**: Menggunakan **HttpOnly, Secure (staging/prod), SameSite=Lax session cookie** (`pasalai_session`, hash SHA-256 token di tabel `sessions`) + proteksi **CSRF token** (`X-CSRF-Token` HMAC-SHA256) untuk mutasi. | Memberikan keamanan lebih baik terhadap XSS dibanding menyimpan JWT di `localStorage`, sekaligus mendukung pencabutan sesi instan. | `IMPLEMENTED` · `VERIFIED` (unit/integrasi/Playwright E2E) · Konfirmasi keamanan/produk: `PENDING CONFIRMATION` |
| **ASM-04** | **Hashing Password**: Menggunakan **Argon2id** (`argon2-cffi`, `time_cost=3`, `memory_cost=65536`, `parallelism=4`). | Standar industri modern yang tahan serangan GPU/ASIC. | `IMPLEMENTED` · `VERIFIED` (unit/integrasi/Playwright E2E) · Konfirmasi standar: `PENDING CONFIRMATION` |
| **ASM-05** | **PDF Hasil Scan (Murni vs Campuran)**: Karena OCR berada di luar cakupan MVP, deteksi dilakukan **per halaman** (`>= 30` karakter teks bermakna/halaman). Jika **0 halaman** memiliki teks → gagal bersih di tahap `PARSING` (`SCANNED_PDF_UNSUPPORTED`) dengan pesan Indonesia yang jelas. Jika **dokumen campuran** (sebagian halaman teks, sebagian halaman scan gambar) → seluruh halaman berteks tetap diindeks sampai `INDEXED`, sementara daftar halaman scan dicatat di `pdf_metadata.scanned_pages` (`partial_scan_warning = true`) agar UI menampilkan peringatan non-pemblokir tanpa kehilangan konten teks yang valid. | Mencegah dokumen scan total terindeks kosong, sekaligus menjaga halaman berteks pada dokumen campuran (mis. peraturan berlampiran pindaian tanda tangan/tabel) tetap dapat dicari dan disitasi. | Disetujui + Disesuaikan (`IMPLEMENTED` · `VERIFIED`) |
| **ASM-06** | **Object Storage Lokal vs Produksi**: Menggunakan **MinIO** (S3-compatible) pada Docker Compose lokal dan **AWS S3 / Cloudflare R2 / S3-compatible private bucket** di produksi dengan **presigned URL** berumur singkat (`120` detik). | API konsisten (`boto3`) antara lingkungan lokal dan produksi tanpa menyimpan file PDF di disk container API atau DB. | Disetujui (`IMPLEMENTED` · Live MinIO `NOT VERIFIED` lokal; diwiring ke GitHub Actions CI) |
| **ASM-07** | **Provider AI & Konfigurasi FTS PostgreSQL**: Menggunakan abstraksi provider untuk Embedding, Reranker, dan LLM (mendukung API terkelola atau endpoint OpenAI-compatible/self-hosted) dengan dimensi vektor default `1024`. PostgreSQL 16 memakai `pg_catalog.indonesian` + `pg_catalog.simple`. | Memungkinkan Docker Compose berjalan tanpa mewajibkan GPU lokal dan memisahkan test deterministik dari provider produksi. | Disetujui (`IMPLEMENTED` · `local_retrieval_benchmark` `VERIFIED`; live PG16+pgvector & API AI eksternal `NOT VERIFIED` lokal) |
| **ASM-08** | **Isolasi Public Interactive Demo**: Menggunakan workspace sistem khusus bertipe `DEMO`, router publik terpisah (`/api/v1/demo/*`), tanpa login, rate-limited per IP, serta percakapan tidak menautkan data workspace pengguna lain. | Menjamin zero data leakage dari workspace terautentikasi dan membatasi biaya token lewat rate limit berbasis IP. | `IMPLEMENTED` · `VERIFIED` (integrasi/Vitest/security) · Konfirmasi kebijakan produk: `PENDING CONFIRMATION` |
| **ASM-09** | **Highlight Koordinat PDF Viewer**: Selama `PARSING`, koordinat bounding box per blok teks dinormalisasi (`0..1` relatif terhadap halaman) dan disimpan sebagai metadata chunk; PDF Viewer melompat ke halaman target dan menampilkan panel kutipan sumber (*source excerpt*) yang tersorot. | Memenuhi ketentuan: *"Highlight cited passages where reliable text coordinates are available"* tanpa merusak UX pada PDF regulasi yang kompleks. | `IMPLEMENTED` · `VERIFIED` (Vitest/Playwright E2E navigasi halaman PDF) · Konfirmasi UX produk: `PENDING CONFIRMATION` |
| **ASM-10** | **Pengiriman Email MVP (Reset Password & Undangan)**: Menggunakan abstraksi `EmailService` dengan driver **SMTP** di produksi (`app_env=production` memblokir `email_driver=dev`) dan **Dev/Mailpit** di lingkungan lokal/CI; undangan workspace juga menyediakan tautan penerimaan langsung di UI. | Memastikan alur reset password dan undangan workspace dapat diuji di CI maupun produksi tanpa ketergantungan SaaS email tunggal. | `IMPLEMENTED` · Live SMTP/Mailpit `NOT VERIFIED` lokal (diwiring ke GitHub Actions CI) · Konfirmasi produk: `PENDING CONFIRMATION` |
