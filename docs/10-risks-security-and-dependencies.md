# 10 — Risiko Teknis, Risiko Keamanan & Dependensi

Dokumen ini mengidentifikasi risiko teknis, risiko keamanan (termasuk risiko spesifik aplikasi AI/LLM), strategi mitigasi, serta stack dependensi stabil yang terkunci untuk **PasalAI**.

---

## 1. Matriks Risiko Teknis (Technical Risks)

| ID | Risiko | Dampak | Kemungkinan | Mitigasi Konkret |
|---|---|---|---|---|
| **TR-01** | **Layout PDF Regulasi Kompleks** (multi-kolom, tabel panjang, header/footer berulang, lampiran) | Ekstraksi teks teracak menurunkan kualitas chunk & sitasi | Tinggi | Gunakan PyMuPDF mode blok/koordinat berurutan (*reading-order sort*), hapus running header/footer repetitif, dan simpan `bboxes` per blok. |
| **TR-02** | **PDF Hasil Scan Murni / Campuran** (OCR di luar MVP) | Dokumen kosong terindeks atau dokumen campuran kehilangan halaman teks | Tinggi | Evaluasi **per halaman** di tahap `PARSING`: jika 0 halaman berteks → `FAILED` (`SCANNED_PDF_UNSUPPORTED`); jika campuran → tetap indeks seluruh halaman berteks dan catat `scanned_pages` + `partial_scan_warning` di `pdf_metadata`. |
| **TR-03** | **Anggaran Latensi RAG** (Embed + Hybrid + Rerank + Stream + Claim Verification) | TTFT lambat atau timeout koneksi SSE | Sedang | Jalankan Vector & FTS paralel (`asyncio.gather`), stream token terlebih dahulu lalu verifikasi klaim dengan verifier cepat/ringkas, serta matikan buffering proxy SSE. |
| **TR-04** | **Selektivitas HNSW `pgvector` pada Filter `workspace_id`** | Workspace kecil mendapat kandidat sedikit saat top-K indeks global didominasi tenant lain | Sedang | Gunakan `pgvector >= 0.7` dengan `hnsw.iterative_scan = relaxed_order` (jika tersedia) atau `ef_search` yang memadai serta fallback exact/filtered scan untuk workspace kecil. |
| **TR-05** | **Istilah Hukum & Penomoran Eksak** (`Pasal 27A`, `UU 11/2008`) terlewat oleh embedding semantik | Pertanyaan pasal spesifik meleset | Sedang | Kombinasikan semantic vector search dengan PostgreSQL FTS dual-config (`indonesian` + `simple`) dan RRF sehingga kecocokan token persis ikut terangkat. |
| **TR-06** | **Konsumsi Memori ARQ Worker pada PDF Besar** | Worker crash (OOM) saat memproses file ratusan halaman | Rendah–Sedang | Terapkan batas 25 MB & 300 halaman (`ASM-01`), proses PDF halaman per halaman dengan `doc.close()` eksplisit, serta batasi konkurensi job per worker. |
| **TR-07** | **Ketergantungan Provider AI Eksternal** (Rate limit 429 / downtime) | Ingesti atau chat gagal sesaat | Sedang | Bungkus semua provider di balik interface abstrak (`BaseEmbeddingProvider`, `BaseRerankerProvider`, `BaseLLMProvider`) dengan retry exponential backoff dan dukungan fallback model. |

---

## 2. Matriks Risiko Keamanan (Security & AI Reliability Risks)

| ID | Risiko Keamanan | Mitigasi Wajib |
|---|---|---|
| **SR-01** | **Cross-Tenant IDOR** (mengakses dokumen, chunk, sitasi, atau chat workspace lain) | Dependency RBAC `require_workspace_role` di setiap endpoint + filter wajib `workspace_id` pada semua query repository + suite uji IDOR otomatis. |
| **SR-02** | **Prompt Injection via Dokumen PDF** (teks tersembunyi di PDF memerintahkan LLM membocorkan instruksi atau mengarang jawaban) | Bungkus konteks dengan delimiter `<document_context>`, deklarasi *untrusted data* di system prompt, output terstruktur, serta verifikasi sitasi pasca-generasi. |
| **SR-03** | **Upload Berbahaya / PDF Bomb / File Palsu** | Validasi magic bytes `%PDF-`, batas ukuran 25 MB, batas 300 halaman, simpan di bucket privat non-eksekusi, jangan pernah merender PDF via HTML inline server (hanya via PDF.js di browser). |
| **SR-04** | **Kebocoran Presigned URL** | TTL URL singkat (`120 detik`), `Content-Disposition: inline`, hanya diterbitkan setelah validasi otorisasi workspace. |
| **SR-05** | **Penyalahgunaan Public Interactive Demo** (spam token LLM / DoS) | Rate limit ketat berbasis IP di Redis (`X-RateLimit-*`), batas panjang pertanyaan, max output token ketat, dan zero akses ke workspace pengguna. |
| **SR-06** | **Pembajakan Sesi & Serangan CSRF** | HttpOnly + SameSite=Lax + Secure cookie (token di-hash SHA-256 di DB) ditambah validasi `X-CSRF-Token` pada seluruh metode mutasi. |
| **SR-07** | **Privilege Escalation** (`ADMIN` menurunkan `OWNER`, `MEMBER` menghapus dokumen, `OPERATOR` membaca isi privat) | Penegakan aturan matriks izin di service & router; skema response `/ops/*` terpisah dan tidak pernah menyertakan teks dokumen atau URL unduh PDF. |
| **SR-08** | **Kebocoran Rahasia & Error Verbose** | Secret hanya via environment variables; global exception handler mengembalikan kode error aman + `request_id` tanpa stack trace; filter field sensitif di structured logger. |
| **SR-09** | **Kehilangan Data** | Backup PostgreSQL terotomasi harian (`pg_dump` terkompresi) ke storage terpisah + retensi teruji. |

---

## 3. Dependensi & Stack Teknologi Terkunci

### 3.1 Frontend (`/frontend`)
| Paket / Teknologi | Versi Target Stabil | Fungsi |
|---|---|---|
| **Next.js (App Router)** | `15.x` (LTS stabil) | Framework React SSR/CSR & routing web app responsif |
| **React & React DOM** | `19.x` (sesuai Next 15) | UI library |
| **TypeScript** | `5.x` (`strict: true`) | Type safety statis |
| **Tailwind CSS** | `3.4.x` / `4.x` | Utility-first styling sesuai arah desain Harvey/Linear/Stripe |
| **shadcn/ui + Radix UI + Lucide Icons** | Stabil terbaru | Komponen UI aksesibel, tipis, dan konsisten |
| **Framer Motion** | `11.x` / `12.x` | Mikro-animasi halus pada transisi panel & sitasi |
| **react-pdf / pdfjs-dist** | Stabil terkompatibel | Rendering PDF di browser & navigasi halaman sitasi |
| **Vitest + Testing Library** | `2.x` / `3.x` | Automated unit & component tests |

### 3.2 Backend & Worker (`/backend`)
| Paket / Teknologi | Versi Target Stabil | Fungsi |
|---|---|---|
| **Python** | `3.12+` (Docker: `3.12-slim`; teruji di `3.13`) | Runtime backend & worker |
| **FastAPI** | `0.115.x` | Web API async + SSE (`StreamingResponse`) |
| **Pydantic & pydantic-settings** | `2.x` | Validasi skema request/response & env config |
| **SQLAlchemy (Async) + asyncpg** | `2.0.x` + `0.30.x` | ORM async & driver PostgreSQL performa tinggi |
| **Alembic** | `1.14.x` | Migrasi skema database terkontrol |
| **pgvector (Python client)** | `0.3.x` | Integrasi tipe `Vector` pada SQLAlchemy |
| **ARQ + redis-py** | `0.26.x` + `5.x` | Antrean tugas ingesti asinkron berbasis Redis |
| **PyMuPDF (`pymupdf`)** | `1.25.x` | Parsing PDF cepat + ekstraksi halaman & koordinat teks |
| **argon2-cffi** | `23.x` | Hashing kata sandi Argon2id |
| **boto3 / aioboto3** | Stabil terbaru | Klien private object storage S3/MinIO & presigned URL |
| **httpx** | `0.27.x` / `0.28.x` | Klien HTTP async untuk provider AI & pengujian |
| **pytest + pytest-asyncio + ruff + mypy** | Stabil terbaru | Testing, linting, formatting, dan static type checking |

### 3.3 Data, AI & Infrastruktur
| Komponen | Versi / Pilihan | Catatan Implementasi |
|---|---|---|
| **Database** | `pgvector/pgvector:pg16` | PostgreSQL 16 dengan ekstensi `vector` dan `pgcrypto` |
| **Cache & Queue** | `redis:7-alpine` | ARQ broker + rate limit counters |
| **Object Storage** | `minio/minio` (dev) / AWS S3 atau R2 (prod) | Private bucket, akses eksternal eksklusif via presigned URL |
| **Embedding Model** | Abstraksi `BaseEmbeddingProvider` (rekomendasi: multilingual seperti `BAAI/bge-m3` via API/self-hosted atau `text-embedding-3-large` / `embed-multilingual-v3.0`) | Mendukung Bahasa Indonesia + istilah hukum; dimensi vektor terkunci di konfigurasi & migrasi DB |
| **Cross-Encoder Reranker** | Abstraksi `BaseRerankerProvider` (rekomendasi: `BAAI/bge-reranker-v2-m3` atau Cohere Rerank Multilingual) | Diperlukan untuk ketepatan konteks pada teks regulasi Bahasa Indonesia |
| **LLM Generator & Verifier** | Abstraksi `BaseLLMProvider` (OpenAI / Gemini / Anthropic / OpenAI-compatible) | Mendukung streaming token + structured JSON output untuk sitasi & verifikasi |
| **Containerization & CI** | Docker Compose v2 + GitHub Actions | Lingkungan dev & produksi konsisten serta validasi otomatis di setiap PR |
