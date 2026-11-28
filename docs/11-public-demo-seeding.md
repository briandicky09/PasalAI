# Panduan Seed Data Demo Publik PasalAI

Dokumen ini menjelaskan cara mengisi contoh dokumen PDF untuk halaman **Coba Demo** (`/demo` dan endpoint `/api/v1/demo/*`) secara otomatis, aman, dan berulang (*idempotent*).

## 1. Prasyarat Sebelum Menjalankan Seed

1. **PostgreSQL + `pgvector`** berjalan dan migrasi Alembic sudah dijalankan:
   ```bash
   alembic upgrade head
   ```
2. **Object Storage (MinIO / S3)** berjalan dan bucket target (`S3_BUCKET_NAME`) sudah dibuat (otomatis dibuat oleh service `minio-init` di `docker-compose.yml`).
3. **Embedding Provider** aktif di `.env` (`EMBEDDING_PROVIDER=openai_compatible`, `EMBEDDING_BASE_URL`, `EMBEDDING_API_KEY`, `EMBEDDING_MODEL`). Skrip akan berhenti dengan pesan error yang jelas apabila `EMBEDDING_PROVIDER=unconfigured`.

## 2. Cara Menjalankan Seed

### Menggunakan Docker Compose
```bash
docker compose exec backend uv run python scripts/seed_demo.py
```

### Menjalankan Secara Lokal (Tanpa Container Backend)
```bash
cd backend
uv run python scripts/seed_demo.py
```

## 3. Apa yang Dilakukan Skrip Seed

Modul [`backend/app/modules/demo/seed.py`](../backend/app/modules/demo/seed.py) menjalankan langkah berikut:

1. Memastikan terdapat satu ruang kerja sistem khusus bertipe `DEMO` (`is_demo = true`, `slug = "public-demo"`, `owner_user_id = null`).
2. Menghasilkan dokumen PDF contoh orisinal ber-SHA-256 deterministik (aturan Pelindungan Data Pribadi & panduan Tata Kelola Arsip SOP).
3. Memvalidasi tiap PDF menggunakan `validate_pdf_bytes` dan memeriksa apakah dokumen ber-hash yang sama sudah berstatus `INDEXED` di ruang kerja `DEMO`.
4. Untuk dokumen baru (atau yang belum `INDEXED`):
   - Mengunggah file PDF ke prefix terisolasi `demo/workspaces/<workspace_id>/documents/...` di object storage privat.
   - Menjalankan `IngestionProcessor.process_job` secara penuh (ekstraksi teks per halaman, chunking sadar pasal, pembuatan vektor embedding, serta pengisian `search_vector` Indonesia).
   - Memverifikasi bahwa status akhir dokumen adalah `INDEXED` dan `chunk_count > 0`.

## 4. Jaminan Idempotency & Isolasi Keamanan

- **Aman Dijalankan Berulang Kali**: Jika skrip dijalankan ulang ketika dokumen demo sudah berstatus `INDEXED`, seluruh dokumen akan dilewati (`skipped`), tanpa membuat dokumen atau potongan duplikat.
- **Isolasi Total dari Data Pengguna**: Skrip hanya membaca dan menulis ke workspace `DEMO` (`is_demo = true`) dengan prefix key storage `demo/workspaces/...`, dan tidak pernah mengakses atau memodifikasi workspace `PERSONAL` maupun `ORGANIZATION` milik pengguna.
