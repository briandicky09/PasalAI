# 01 — Analisis Kebutuhan Fungsional & Nonfungsional

Dokumen ini merinci seluruh kebutuhan fungsional (`FR-*`) dan nonfungsional (`NFR-*`) untuk **PasalAI** berdasarkan Master Product Blueprint.

---

## 1. Batasan Cakupan MVP vs Luar Cakupan (Scope Boundary)

### 1.1 Termasuk dalam MVP (27 Item Wajib)
1. Autentikasi lengkap (registrasi, login, logout, pemulihan kata sandi, manajemen sesi, profil).
2. Personal workspace otomatis saat registrasi.
3. Organization workspace (pembuatan & pengelolaan oleh Owner).
4. RBAC berbasis peran workspace (`WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, `WORKSPACE_MEMBER`) dan peran platform (`PLATFORM_OPERATOR`, `SUPER_ADMIN`).
5. Undangan anggota workspace (kirim, terima, batalkan).
6. Unggah PDF oleh seluruh peran workspace (`OWNER`, `ADMIN`, `MEMBER`).
7. Validasi PDF dan deteksi duplikat SHA-256 per workspace.
8. Ingesti asinkron berbasis antrean (`ARQ` + `Redis`).
9. Structure-aware chunking (sadar struktur regulasi/SOP seperti BAB, Pasal, Ayat).
10. Generasi embedding multibahasa.
11. PostgreSQL + `pgvector`.
12. PostgreSQL Full-Text Search (FTS).
13. Hybrid retrieval (Vector + FTS).
14. Reciprocal Rank Fusion (RRF).
15. Cross-encoder reranking.
16. Grounded AI answer generation.
17. SSE (Server-Sent Events) streaming ke frontend.
18. Verifikasi sitasi multi-lapis.
19. Honest abstention ketika bukti tidak mencukupi.
20. Document library (daftar, pencarian, filter, status, hapus terotorisasi).
21. Antarmuka AI Assistant.
22. PDF Citation Viewer dengan navigasi halaman dan highlight/kutipan sumber.
23. Riwayat percakapan (chat history) per pengguna per workspace.
24. Public Interactive Demo terisolasi tanpa login.
25. Automated testing (Pytest, Vitest, authorization & isolation tests).
26. Docker Compose (development & staging/prod topology).
27. GitHub Actions CI (lint, typecheck, test, build).

### 1.2 Di Luar Cakupan MVP (Out-of-Scope)
Kecuali disetujui secara eksplisit pada fase berikutnya, fitur berikut **tidak** dibangun pada MVP:
- Perbandingan dokumen tingkat lanjut (*redline/diff* antar peraturan).
- Manajemen siklus hidup regulasi (*status berlaku/dicabut/diubah otomatis*).
- Sistem billing, langganan berbayar, dan payment gateway.
- Enterprise SSO (SAML / OIDC).
- Public developer API & API key management.
- OCR untuk PDF hasil pindaian gambar (*scanned image PDFs*).
- Analitik tingkat enterprise dan laporan BI kompleks.
- Format non-PDF (DOCX, XLSX, HTML, gambar) dan aplikasi mobile native.

---

## 2. Kebutuhan Fungsional (Functional Requirements)

### Module A — Autentikasi & Manajemen Akun (`FR-AUTH`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-AUTH-01** | Registrasi Akun | Pengguna dapat mendaftar menggunakan nama lengkap, email unik, dan kata sandi kuat. Registrasi secara atomik membuat akun (`platform_role = 'USER'`) sekaligus **Personal Workspace** di mana pengguna otomatis menjadi `WORKSPACE_OWNER`. |
| **FR-AUTH-02** | Login | Pengguna dapat masuk dengan email dan kata sandi. Sistem memverifikasi hash Argon2id, menerbitkan sesi persisten di DB (`sessions`) dan mengembalikan HttpOnly cookie + token CSRF. |
| **FR-AUTH-03** | Logout | Pengguna dapat mengakhiri sesi saat ini (`logout`) maupun mengakhiri seluruh sesi aktif lainnya. |
| **FR-AUTH-04** | Pemulihan Kata Sandi | Pengguna dapat meminta tautan reset kata sandi via email (token sekali pakai berumur singkat, disimpan dalam bentuk hash) dan menetapkan kata sandi baru. Seluruh sesi lama dicabut setelah reset berhasil. |
| **FR-AUTH-05** | Manajemen Sesi | Pengguna dapat melihat daftar sesi aktif (perangkat/user-agent, IP ringkas, waktu aktif terakhir) dan mencabut sesi tertentu. |
| **FR-AUTH-06** | Manajemen Profil | Pengguna dapat memperbarui nama tampilan dan mengganti kata sandi (dengan verifikasi kata sandi lama). |

### Module B — Workspace & Keanggotaan (`FR-WS`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-WS-01** | Personal Workspace Otomatis | Setiap pengguna memiliki tepat 1 Personal Workspace (`type = 'PERSONAL'`) yang dibuat otomatis saat registrasi dan tidak dapat mengundang anggota lain. |
| **FR-WS-02** | Pembuatan Organization Workspace | Setiap pengguna terautentikasi dapat membuat Organization Workspace (`type = 'ORGANIZATION'`) dengan nama dan slug/deskripsi; pembuat otomatis menjadi `WORKSPACE_OWNER`. |
| **FR-WS-03** | Perpindahan Workspace | Pengguna yang tergabung di beberapa workspace dapat melihat daftar workspace miliknya beserta perannya dan berpindah konteks workspace aktif di UI. |
| **FR-WS-04** | Undangan Anggota | `WORKSPACE_OWNER` dan `WORKSPACE_ADMIN` pada Organization Workspace dapat mengundang pengguna via email dengan peran `WORKSPACE_ADMIN` atau `WORKSPACE_MEMBER`, melihat status undangan (`PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`), dan membatalkan undangan. |
| **FR-WS-05** | Penerimaan Undangan | Pengguna penerima undangan (email cocok atau login dengan akun yang diundang) dapat menerima undangan sehingga otomatis tercatat di `workspace_members`. |
| **FR-WS-06** | Manajemen Peran & Anggota | `WORKSPACE_OWNER` dapat mengubah peran anggota (`WORKSPACE_ADMIN` ↔ `WORKSPACE_MEMBER`) dan mengeluarkan anggota. `WORKSPACE_ADMIN` dapat mengelola `WORKSPACE_MEMBER` namun **dilarang** mengubah peran, menurunkan, atau menghapus `WORKSPACE_OWNER`. |
| **FR-WS-07** | Log Aktivitas Workspace | Sistem mencatat aksi penting (unggah dokumen, hapus dokumen, undangan, perubahan peran, penghapusan/pembuatan workspace) ke `audit_logs` dan menampilkannya untuk `WORKSPACE_OWNER` / `WORKSPACE_ADMIN`. |

### Module C — Manajemen Dokumen & Ingesti (`FR-DOC`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-DOC-01** | Unggah PDF oleh Semua Peran | `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, dan `WORKSPACE_MEMBER` dapat mengunggah file PDF ke workspace terkait. |
| **FR-DOC-02** | Validasi File & Signature | Sistem memvalidasi tipe MIME, magic bytes `%PDF-`, integritas struktur PDF, proteksi enkripsi/password, ukuran maksimal (`ASM-01`: 25 MB), dan jumlah halaman maksimal (`ASM-01`: 300 halaman) sebelum menerima antrean. |
| **FR-DOC-03** | Deteksi Duplikat SHA-256 | Sistem menghitung hash SHA-256 file. Jika file identik sudah ada (dan belum dihapus) dalam **workspace yang sama**, unggahan ditolak (`409 Conflict`) dengan informasi dokumen yang sudah ada. File yang sama tetap boleh diunggah di workspace berbeda. |
| **FR-DOC-04** | Ekstraksi Metadata PDF | Sistem mengekstrak jumlah halaman, ukuran file, judul/penulis bawaan PDF (jika ada), serta mendukung metadata opsional pengguna (judul tampilan, kategori/jenis dokumen, nomor dokumen/tahun). |
| **FR-DOC-05** | Penyimpanan Objek Privat | File PDF mentah disimpan di private object storage dengan kunci terisolasi per workspace; tidak disimpan sebagai BLOB di PostgreSQL. |
| **FR-DOC-06** | Ingesti Asinkron | Proses ingesti berjalan di background worker (`ARQ`) melalui state: `QUEUED` → `PARSING` → `CHUNKING` → `EMBEDDING` → `INDEXED` (atau `FAILED`). |
| **FR-DOC-07** | Structure-Aware Chunking | Pemecahan teks mempertahankan struktur hierarki dokumen regulasi/SOP (`BAB`, `Bagian`, `Paragraf`, `Pasal`, `Ayat`, poin bernomor), nomor halaman awal-akhir, dan koordinat blok teks jika tersedia. |
| **FR-DOC-08** | Generasi Embedding & Indeks FTS | Setiap chunk menghasilkan vektor embedding multibahasa (`pgvector`) dan representasi `tsvector` untuk pencarian kata kunci Bahasa Indonesia dan penomoran pasal. |
| **FR-DOC-09** | Document Library | Pengguna workspace dapat melihat daftar dokumen lengkap dengan status pemrosesan, jumlah halaman, pengunggah, dan tanggal unggah. |
| **FR-DOC-10** | Pencarian & Filter Dokumen | Pengguna dapat mencari dokumen berdasarkan judul/isi (hybrid search) dan memfilter berdasarkan status (`INDEXED`, `FAILED`, dll.) atau kategori. |
| **FR-DOC-11** | Pemantauan Status Pemrosesan | UI menampilkan progres status real-time/polling berkala dari `QUEUED` hingga `INDEXED` atau alasan kegagalan yang ramah pengguna jika `FAILED`. |
| **FR-DOC-12** | Penanganan Kegagalan & Retry | Jika ingesti berstatus `FAILED`, `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, pengunggah dokumen (jika retry diizinkan), atau `PLATFORM_OPERATOR` dapat memicu ulang (`retry`) proses ingesti secara idempoten. |
| **FR-DOC-13** | Penghapusan Dokumen Terotorisasi | Hanya `WORKSPACE_OWNER` dan `WORKSPACE_ADMIN` yang dapat menghapus dokumen (menghapus akses chat/search, chunk, dan menjadwalkan pembersihan objek di storage). `WORKSPACE_MEMBER` tidak diizinkan menghapus. |

### Module D — AI Assistant & Retrieval (`FR-AI`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-AI-01** | Sesi Percakapan Baru | Pengguna dapat membuat sesi chat baru dalam sebuah workspace (opsional memilih cakupan seluruh dokumen terindeks atau subset dokumen tertentu). |
| **FR-AI-02** | Pertanyaan Bahasa Natural | Pengguna dapat mengajukan pertanyaan berbahasa Indonesia (dan istilah hukum/teknis umum) terkait dokumen dalam workspace. |
| **FR-AI-03** | SSE Streaming | Jawaban AI dikirim secara bertahap melalui Server-Sent Events (`stage`, `token`, `citations`, `verification`, `abstention`, `done`) agar respons terasa cepat. |
| **FR-AI-04** | Hybrid Retrieval + RRF | Setiap query mengambil kandidat dari Vector Search (`pgvector`) dan PostgreSQL Full-Text Search secara terisolasi per `workspace_id`, lalu digabung menggunakan **Reciprocal Rank Fusion (RRF)**. |
| **FR-AI-05** | Cross-Encoder Reranking | Kandidat hasil RRF diurutkan ulang menggunakan model cross-encoder multibahasa untuk memaksimalkan presisi konteks teratas. |
| **FR-AI-06** | Gate Kecukupan Bukti | Sebelum/saat generasi, sistem memeriksa skor reranker dan jumlah bukti relevan; jika di bawah ambang minimum, sistem menolak menjawab secara spekulatif. |
| **FR-AI-07** | Grounded Answer Generation | LLM menghasilkan jawaban terstruktur yang **hanya** bersumber dari potongan teks (`chunks`) yang diambil, dilengkapi penanda sitasi inline. |
| **FR-AI-08** | Verifikasi Sitasi Multi-Lapis | Sistem memverifikasi: (1) chunk ID valid & milik workspace yang sah, (2) nomor halaman & kutipan teks cocok dengan chunk asli, dan (3) klaim dalam jawaban benar-benar didukung oleh isi chunk (*claim-evidence verification*). |
| **FR-AI-09** | Honest Abstention | Untuk pertanyaan di luar cakupan dokumen atau bukti tidak cukup, sistem memberikan jawaban penolakan jujur berbahasa Indonesia yang menjelaskan keterbatasan bukti tanpa mengarang pasal/halaman. |
| **FR-AI-10** | Riwayat Percakapan (Chat History) | Pengguna dapat melihat, membuka kembali, mengganti judul, dan menghapus sesi percakapan pribadinya di dalam workspace terkait. |

### Module E — PDF Citation Viewer (`FR-PDF`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-PDF-01** | Tampilan PDF Terintegrasi | Aplikasi merender PDF langsung di browser menggunakan `PDF.js` / `react-pdf` dengan kontrol zoom dan navigasi halaman. |
| **FR-PDF-02** | Navigasi ke Halaman Sitasi | Mengklik badge sitasi pada jawaban AI langsung membuka PDF Viewer dan melompat ke `page_number` yang dikutip. |
| **FR-PDF-03** | Sorotan (Highlight) Bagian Terkait | Jika koordinat teks (`bboxes`) tersedia dan andal, viewer menyorot area teks sumber pada halaman PDF tersebut. |
| **FR-PDF-04** | Tampilan Kutipan Sumber Asli | Viewer menampilkan panel kutipan teks (*source excerpt*) asli yang diambil dari chunk DB sebagai verifikasi visual berdampingan. |
| **FR-PDF-05** | Informasi Konteks Dokumen | Viewer menampilkan judul dokumen, nama file, dan nomor halaman aktif / total halaman. |
| **FR-PDF-06** | Otorisasi Akses PDF | Akses file PDF menggunakan **short-lived presigned URL** yang hanya diterbitkan backend setelah validasi keanggotaan workspace dan hak akses dokumen. |

### Module F — Public Interactive Demo (`FR-DEMO`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-DEMO-01** | Akses Tanpa Registrasi | Pengunjung landing page dapat langsung mencoba PasalAI di rute `/demo` tanpa membuat akun atau login. |
| **FR-DEMO-02** | Dokumen Publik Pra-Muat | Sistem menyediakan beberapa dokumen regulasi/kebijakan publik Indonesia yang sudah terindeks di workspace demo khusus. |
| **FR-DEMO-03** | Contoh Pertanyaan & Out-of-Scope | UI demo menyediakan daftar pertanyaan contoh yang bisa diklik langsung, termasuk minimal 1 pertanyaan **out-of-scope** untuk mendemonstrasikan *honest abstention*. |
| **FR-DEMO-04** | Jawaban Grounded & PDF Preview | Pengunjung dapat melihat jawaban streaming, sitasi, dan membuka PDF Citation Viewer untuk dokumen demo. |
| **FR-DEMO-05** | Isolasi Ketat Data Demo | Data demo terpisah penuh dari seluruh workspace pengguna; endpoint demo tidak pernah melakukan query terhadap dokumen non-demo. |
| **FR-DEMO-06** | Rate Limit & Batas Sumber Daya | Endpoint demo menerapkan rate limit ketat berbasis IP (mis. jumlah pertanyaan per menit/jam) dan batas panjang input untuk mencegah penyalahgunaan biaya LLM. |

### Module Ops & Evaluasi (`FR-OPS` & `FR-EVAL`)
| ID | Kebutuhan | Detail Spesifikasi |
|---|---|---|
| **FR-OPS-01** | Monitoring Job Ingesti (`PLATFORM_OPERATOR`) | Operator dapat melihat daftar `ingestion_jobs`, status, durasi, kode error, dan log operasional sistem, serta melakukan retry job gagal. |
| **FR-OPS-02** | Batasan Privasi Operator | `PLATFORM_OPERATOR` **tidak** otomatis memiliki akses membaca isi dokumen privat (`document_chunks.content`), mengunduh PDF privat, atau membaca isi chat workspace pelanggan. |
| **FR-OPS-03** | Administrasi Platform (`SUPER_ADMIN`) | Super Admin dapat mengelola pengguna, workspace, konfigurasi platform, kesehatan layanan, dan menjalankan/melihat hasil evaluasi. |
| **FR-EVAL-01** | Golden Dataset & Benchmarking | Sistem menyediakan dataset evaluasi terverifikasi berisi **40 kasus** (15 faktual, 10 pemahaman, 5 perbandingan, 5 out-of-scope, 5 ambigu/bukti kurang) serta runner untuk membandingkan `Vector-only`, `Hybrid + RRF`, dan `Hybrid + RRF + Reranker`. |

---

## 3. Kebutuhan Nonfungsional (Non-Functional Requirements)

| Kategori | ID | Target / Aturan Wajib |
|---|---|---|
| **Performa** | **NFR-PERF-01** | Endpoint CRUD standar API memiliki latensi P95 `< 300 ms`. |
| **Performa** | **NFR-PERF-02** | Waktu hingga token pertama (TTFT) pada SSE chat stream P95 `< 2.5 detik` (dengan model API normal); keseluruhan retrieval + reranking P95 `< 1.5 detik`. |
| **Performa** | **NFR-PERF-03** | Proses ingesti PDF 50 halaman selesai `< 45 detik` pada worker standar. |
| **Keamanan & Isolasi** | **NFR-SEC-01** | **Zero Cross-Tenant Leakage**: setiap query SQL (termasuk `pgvector` dan FTS) wajib memfilter `workspace_id` yang telah diverifikasi di server. |
| **Keamanan & Isolasi** | **NFR-SEC-02** | Semua endpoint terautentikasi memverifikasi RBAC di backend; kontrol UI frontend hanya bersifat kosmetik/UX. |
| **Keamanan & Isolasi** | **NFR-SEC-03** | Dokumen yang diunggah diperlakukan 100% sebagai **untrusted data**, tidak pernah dieksekusi sebagai instruksi sistem (*prompt injection defense*). |
| **Keamanan & Isolasi** | **NFR-SEC-04** | Kata sandi di-hash dengan Argon2id; rahasia/API key tidak pernah diekspos ke client atau log. |
| **Keandalan AI** | **NFR-AI-01** | Sistem tidak boleh menyamakan keberadaan `chunk_id` valid dengan kebenaran faktual; verifikasi klaim dan kecukupan bukti wajib berjalan. |
| **Keandalan AI** | **NFR-AI-02** | Dilarang mengarang nomor pasal, ayat, nama regulasi, nomor halaman, atau kutipan teks. |
| **Keandalan Sistem** | **NFR-REL-01** | Worker ingesti bersifat idempoten; kegagalan sementara pada provider eksternal dicoba ulang dengan exponential backoff maksimal 3 kali. |
| **Keandalan Sistem** | **NFR-REL-02** | Pencadangan database PostgreSQL terjadwal otomatis harian di produksi. |
| **UX & Desain** | **NFR-UX-01** | Mengikuti arah visual **Harvey, Notion, Linear, Glean, Stripe**: light theme premium, latar putih & abu-abu halus, tipografi navy gelap (`Inter`), aksen biru profesional, border tipis, bayangan minimalis. |
| **UX & Desain** | **NFR-UX-02** | Seluruh teks antarmuka berbahasa Indonesia sederhana, bebas jargon teknis berlebihan, serta menyediakan **loading, empty, success, dan error state** yang jelas. |
| **UX & Desain** | **NFR-UX-03** | Aplikasi web responsif penuh untuk desktop (`≥ 1280px`), tablet (`768px–1279px`), dan mobile (`< 768px`). |
| **Observabilitas & Maintainability** | **NFR-OBS-01** | Logging terstruktur JSON dengan `request_id`, `workspace_id` (tanpa isi sensitif/PII berlebihan), serta penyimpanan `retrieval_traces` untuk auditabilitas RAG. |
| **Maintainability** | **NFR-MNT-01** | Arsitektur Modular Monolith yang bersih, tipe ketat (TypeScript strict + Python type hints/Pydantic), serta linting otomatis (Ruff, ESLint, tsc). |
