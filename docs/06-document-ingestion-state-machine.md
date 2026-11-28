# 06 — Document Ingestion State Machine

Dokumen ini mendefinisikan siklus hidup lengkap pemrosesan dokumen PDF pada **PasalAI**, mulai dari gerbang validasi sinkron saat unggah hingga ingesti asinkron di **ARQ Worker**.

---

## 1. Diagram State Machine (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : "Upload valid & lolos SHA-256 dedup"

    QUEUED --> PARSING : "ARQ worker mengambil job"
    QUEUED --> FAILED : "Worker timeout / file objek tidak ditemukan"

    PARSING --> CHUNKING : "Teks, halaman & koordinat berhasil diekstrak"
    PARSING --> FAILED : "PDF korup, terenkripsi, atau scanned image-only"

    CHUNKING --> EMBEDDING : "Potongan struktur regulasi terbentuk"
    CHUNKING --> FAILED : "Tidak ada teks valid untuk di-chunk"

    EMBEDDING --> INDEXED : "Vector & tsvector tersimpan atomik ke PostgreSQL"
    EMBEDDING --> FAILED : "Error permanen atau retry API habis (3x)"

    FAILED --> QUEUED : "Retry manual oleh Owner/Admin/Operator"
    INDEXED --> [*]
```

---

## 2. Gerbang Validasi Sinkron (Sebelum Masuk State `QUEUED`)

Sebelum transaksi database membuat baris `documents` dengan status `QUEUED`, endpoint `POST /api/v1/workspaces/{workspace_id}/documents` menjalankan validasi berurutan:

1. **Otorisasi**: Memastikan pengguna adalah `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, atau `WORKSPACE_MEMBER` pada workspace tersebut.
2. **Batas Ukuran (`ASM-01`)**: Menolak file `> 25 MB` (`413 FILE_TOO_LARGE`) atau `0 byte` (`400 EMPTY_FILE`).
3. **Validasi Magic Bytes & Struktur PDF**:
   - Memeriksa header file dimulai dengan `%PDF-` (bukan sekadar ekstensi `.pdf` atau `Content-Type` palsu).
   - Membuka stream menggunakan PyMuPDF (`fitz`) untuk memverifikasi tabel xref valid, tidak terenkripsi password (`doc.needs_pass == False`), dan jumlah halaman `<= 300` (`422 PAGE_LIMIT_EXCEEDED`).
4. **Deteksi Duplikat SHA-256 Per Workspace**:
   - Menghitung `sha256_hash` dari byte file.
   - Mengecek `documents` di `workspace_id` yang sama di mana `deleted_at IS NULL`.
   - Jika sudah ada → mengembalikan `409 Conflict` beserta ID dokumen yang sudah ada.
5. **Simpan ke Private Object Storage & Enqueue**:
   - Mengunggah biner PDF ke `workspaces/{workspace_id}/documents/{document_id}/{sha256_hash}.pdf`.
   - Menyimpan record `documents (status='QUEUED')`, `ingestion_jobs (status='QUEUED')`, dan `audit_logs` dalam satu transaksi database.
   - Jika `db.commit()` gagal (misal race condition constraint unik SHA-256), file yang baru diunggah ke object storage langsung dihapus (kompensasi bersih).
   - Mengirim task `ingest_document(job_id)` ke antrean Redis ARQ.

---

## 3. Spesifikasi Detail Setiap State Pemrosesan

### 3.1 `QUEUED`
- **Pemicu Masuk**: Upload baru berhasil atau tombol Retry ditekan.
- **Aktivitas**: Menunggu worker ARQ tersedia. Jika `documents.deleted_at IS NOT NULL` saat worker mengambil job, worker membatalkan eksekusi secara aman.

### 3.2 `PARSING`
- **Engine**: PyMuPDF (`fitz`) dijalankan di worker.
- **Aktivitas**:
  - Ekstraksi teks per halaman beserta blok teks dan koordinat bounding-box ternormalisasi (`x0, y0, x1, y1` dalam rentang `0.0 - 1.0`).
  - Pembersihan noise berulang (*running header/footer* dan nomor halaman berdiri sendiri yang muncul identik di mayoritas halaman).
  - **Deteksi Scanned PDF & Dokumen Campuran (`ASM-05`)**: Klasifikasi dilakukan **per halaman** (ambang minimal `30` karakter teks bermakna per halaman):
    - Jika **0 halaman** memiliki teks bermakna (PDF pindaian total) → transisi bersih ke `FAILED` dengan kode `SCANNED_PDF_UNSUPPORTED` dan pesan Indonesia yang jelas.
    - Jika **sebagian halaman** berupa gambar pindaian dan sebagian lainnya memiliki teks (dokumen campuran, mis. lampiran scan di akhir peraturan) → **seluruh halaman berteks tetap diproses** menuju `CHUNKING` dan `INDEXED`, sedangkan nomor halaman pindaian dicatat di `documents.pdf_metadata` (`scanned_pages: [...]`, `partial_scan_warning: true`) agar pengguna mendapat pemberitahuan transparan tanpa kehilangan konten teks yang valid.

### 3.3 `CHUNKING`
- **Strategi Structure-Aware (Khusus Regulasi & SOP Indonesia)**:
  - Mengenali penanda struktur hierarki dokumen Indonesia melalui pola regex & ukuran/gaya teks:
    - `BAB [IVXLCDM]+`
    - `Bagian Kesatu / Kedua / ...`
    - `Paragraf [0-9]+`
    - `Pasal [0-9]+[A-Z]?`
    - `Ayat ([0-9]+)` serta daftar huruf `a.`, `b.` / angka `1.`, `2.`
  - Menjaga konteks hierarki di field `section_path` (contoh: `BAB III > Bagian Kedua > Pasal 14`) dan `article_label` (contoh: `Pasal 14`).
  - **Target Ukuran Chunk**: `400–650` token dengan overlap antar-chunk dalam pasal/subbagian panjang sebesar `60–80` token. Tidak memotong di tengah kalimat atau memisahkan header `Pasal X` dari ayat pertamanya jika masih muat dalam batas maksimal (`800` token).
  - Menyimpan referensi `page_start`, `page_end`, dan array `bboxes` untuk fitur sorotan di PDF Viewer.

### 3.4 `EMBEDDING`
- **Aktivitas**:
  - Mengirim teks chunk dalam batch (mis. 32–64 chunk/request) ke `EmbeddingProvider`.
  - Membangun nilai `fts_vector` PostgreSQL per chunk: kombinasi konfigurasi bawaan PostgreSQL 16 `pg_catalog.indonesian` (stemmer Snowball Bahasa Indonesia terverifikasi) dengan bobot `'A'`/`'B'` dan `pg_catalog.simple` (agar penomoran persis seperti `Pasal 27`, `UU 27/2022`, `ISO 27001` tidak hilang terpotong stemmer).
  - Menyimpan seluruh chunk ke `document_chunks` dalam transaksi atomik (terlebih dahulu menghapus chunk lama jika ini merupakan proses retry).

### 3.5 `INDEXED`
- **Aktivitas**:
  - Mengubah `documents.status = 'INDEXED'`, mengisi `chunk_count`, `indexed_at`, serta memperbarui `ingestion_jobs.status = 'INDEXED'` dan `metrics` (durasi parsing/chunking/embedding).
  - Sejak titik ini, dokumen tersedia di Document Library untuk pencarian hybrid dan tanya jawab AI Assistant.

### 3.6 `FAILED`
- **Klasifikasi Error**:
  - **Transient / Retryable** (mis. timeout jaringan ke Embedding API, HTTP 429/503 provider, gangguan sesaat DB): ARQ melakukan auto-retry hingga `max_attempts = 3` dengan *exponential backoff + jitter*. Hanya jika seluruh percobaan habis barulah status menjadi `FAILED` (`EMBEDDING_PROVIDER_UNAVAILABLE`).
  - **Permanent / Unrecoverable** (mis. `PDF_CORRUPTED`, `PDF_ENCRYPTED`, `SCANNED_PDF_UNSUPPORTED`, `EMPTY_TEXT_CONTENT`): Langsung transisi ke `FAILED` tanpa retry otomatis yang sia-sia.
- **Pemisahan Pesan Error**:
  - `documents.failure_message`: Bahasa Indonesia ramah pengguna (contoh: *"Dokumen ini tampak berupa hasil pindaian gambar tanpa lapisan teks. Saat ini PasalAI belum mendukung OCR."*).
  - `ingestion_jobs.error_detail_internal`: Ringkasan teknis untuk `PLATFORM_OPERATOR` / `SUPER_ADMIN`.

---

## 4. Penanganan Edge Cases & Idempotensi

1. **Idempotensi Retry**: Sebelum menulis chunk baru pada tahap `EMBEDDING`, worker menjalankan `DELETE FROM document_chunks WHERE document_id = :doc_id` dalam transaksi yang sama dengan `INSERT`, sehingga retry tidak pernah menghasilkan chunk ganda.
2. **Dokumen Dihapus Saat Ingesti Berjalan**: Worker memeriksa `deleted_at IS NOT NULL` sebelum setiap transisi state dan sebelum commit chunk; jika sudah dihapus, worker membatalkan sisa pekerjaan dan menghapus file objek jika belum terhapus.
3. **Konkurensi Upload Duplikat**: Jika dua request mengunggah file SHA-256 identik bersamaan di workspace yang sama, *partial unique index* `(workspace_id, sha256_hash) WHERE deleted_at IS NULL` di PostgreSQL menjamin satu berhasil dan satu gagal rapi dengan `409 Conflict`.
