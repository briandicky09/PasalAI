# PasalAI — Backup, Recovery & Rollback Runbook

> **Status Dokumen:** Draf Prosedur Operasional Standar. Prosedur pemulihan (*restore*) pada lingkungan non-produksi wajib dijalankan dan dicatat hasilnya sebelum menyatakan kesiapan produksi komersial penuh.

---

## 1. Komponen State Kritis & Lokasi Penyimpanan

1. **PostgreSQL + `pgvector` (Neon Postgres di Cloud / `pg16` di Docker lokal):**
   - Menyimpan 15 tabel relasional: akun pengguna, sesi, workspace, keanggotaan, log audit, metadata dokumen, potongan teks + `Vector(1024)` + `TSVECTOR`, sesi chat, sitasi, jejak retrieval, dan hasil evaluasi.
2. **S3-Compatible Object Storage (Neon Object Storage / MinIO):**
   - Menyimpan biner PDF asli pada key `workspaces/{workspace_id}/documents/{document_id}/{sha256}.pdf` dan `demo/workspaces/...`.
3. **Redis (Upstash Redis / Redis 7 lokal):**
   - State epemeral untuk *rate limiting* dan antrean job ARQ + heartbeat worker. Kehilangan data Redis tidak merusak data persisten (antrean gagal/tertunda dapat dipicu ulang melalui endpoint retry ingesti).

---

## 2. Strategi Backup

### A. Database PostgreSQL
- **Produksi Cloud (Neon):** Memanfaatkan *Point-in-Time Recovery (PITR)* / cabang (*branch*) instant Neon sebelum setiap migrasi skema Alembic besar.
- **Lokal / VPS Docker Compose:** Jadwalkan `pg_dump` terkompresi harian ke penyimpanan objek terenkripsi di luar host utama:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges \
    -f "pasalai_backup_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Retensi Rekomendasi:** Backup harian 7 hari, mingguan 4 minggu (sesuaikan dengan anggaran dan ketentuan kontrak B2B bila sudah aktif).

### B. Object Storage (PDF Binaries)
- Aktifkan *bucket versioning* atau sinkronisasi berkala (`aws s3 sync` / `mc mirror`) ke bucket sekunder read-only untuk melindungi dari penghapusan tidak sengaja.
- Pastikan key antara database (`documents.storage_key`) dan object storage tetap sinkron: hanya hapus permanen berkas yang sudah dikonfirmasi tidak lagi memiliki baris `documents` aktif.

---

## 3. Prosedur Uji Restore Non-Produksi (Wajib Sebelum Label Verified)

> Backup yang belum pernah diuji restore **tidak boleh** dianggap terverifikasi.

1. **Siapkan database & bucket staging/non-produksi kosong** (jangan pernah menimpa database produksi secara langsung).
2. **Pulihkan snapshot database:**
   - Pada Neon: buat *branch* dari *timestamp* sebelum titik uji, atau pulihkan dump via:
     ```bash
     pg_restore --clean --if-exists --no-owner --no-privileges \
       -d "$NONPROD_DATABASE_URL" pasalai_backup_YYYYMMDD.dump
     ```
3. **Jalankan verifikasi skema & indeks:**
   ```bash
   cd backend
   DATABASE_URL="$NONPROD_DATABASE_URL" uv run alembic current
   ```
   Pastikan ekstensi `vector` dan `pgcrypto`, indeks `ix_chunks_embedding_hnsw`, serta `ix_chunks_fts_gin` tetap utuh.
4. **Uji konsistensi aplikasi:**
   - Jalankan `GET /api/v1/health/ready` mengarah ke DB hasil restore.
   - Uji login akun demo/uji, buka 1 sesi chat lama, klik sitasi PDF, dan pastikan `presigned view-url` membuka berkas PDF yang cocok.
5. **Catat bukti uji restore** (tanggal, waktu RTO, operator, hasil verifikasi) pada log rilis.

---

## 4. Prosedur Rollback Deployment

1. **Rollback Aplikasi (Vercel / Container):**
   - Melalui dashboard/CLI Vercel, lakukan *promote/rollback* ke deployment stabil sebelumnya jika error rate 5xx meningkat pasca-rilis.
2. **Rollback Migrasi Database (Alembic):**
   - Seluruh migrasi baru wajib menyediakan fungsi `downgrade()` yang aman dan non-destruktif terhadap data lama bila memungkinkan.
   - Bila terpaksa mundur 1 revisi sebelum ada penulisan skema baru:
     ```bash
     cd backend && uv run alembic downgrade -1
     ```
   - Jika sudah ada penulisan data penting setelah migrasi, prioritaskan *forward hotfix* atau pemulihan dari snapshot/branch pra-migrasi dibanding `downgrade` paksa.

---

## 5. Bukti Verifikasi Otomatis Non-Produksi (2026-12-07)

| Komponen / Lingkungan | Status | Detail Verifikasi |
| :--- | :--- | :--- |
| **Non-Production Backup & Restore Suite** | **VERIFIED (Automated)** | Uji integrasi `backend/tests/integration/test_backup_restore_integrity.py` memvalidasi *online database snapshot* (`sqlite3.Connection.backup`) + snapshot *object storage* + pemulihan ke DB & direktori bersih: jumlah baris 9 tabel inti, integritas FK/tenant `workspace_id`, ukuran berkas, dan checksum SHA-256 objek biner cocok 100%. |
| **Neon Postgres PITR Restore (Cloud)** | **NEEDS OWNER EXECUTION** | Pembuatan cabang (*branch*) PITR dari Neon Console / CLI serta uji pemulihan ke branch staging memerlukan kredensial & otorisasi pemilik proyek. |
| **Neon Object Storage / S3 Cross-Bucket Sync** | **NEEDS OWNER EXECUTION** | Verifikasi *bucket versioning* dan `aws s3 sync` / replikasi bucket produksi memerlukan kredensial bucket produksi. |
