# PasalAI — Production Cutover & Post-Deploy Verification Checklist

> **Status Saat Ini:** Menunggu otorisasi & kredensial pemilik proyek (**`NEEDS EXTERNAL CONFIGURATION / OWNER ACTION`**).  
> Jangan pernah memasukkan secret, token API, atau kredensial ke dalam repositori Git atau percakapan. Seluruh langkah di bawah dijalankan oleh pemilik di dashboard Vercel, Neon Console, Upstash, dan Resend/SMTP.

---

## 1. Cutover Lingkungan Produksi Vercel (`APP_ENV=production` & Transactional Email)

Saat audit terakhir pada 7 Desember 2026, endpoint publik `/api/v1/health/live` pada `https://pasalai.vercel.app` masih melaporkan `environment: "staging"` dan `/api/docs` mengembalikan `200 OK`. Untuk menutup permukaan OpenAPI di publik dan mengaktifkan email transaksional nyata:

1. **Verifikasi Domain Pengirim Email (Resend atau SMTP):**
   - **Opsi A (Direkomendasikan — Resend HTTP API):**
     - Verifikasi domain DNS pengirim di Resend (SPF + DKIM).
     - Set environment variables berikut di Vercel Production:
       - `EMAIL_DRIVER=resend`
       - `RESEND_API_KEY=<kredensial-resend-produksi>`
       - `EMAIL_FROM_ADDRESS=PasalAI <noreply@domain-terverifikasi-anda>`
   - **Opsi B (SMTP Tradisional):**
     - `EMAIL_DRIVER=smtp`
     - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS=true`, `SMTP_FROM_EMAIL`

2. **Aktifkan Mode Produksi Strict di Vercel (`Production` Scope):**
   - `APP_ENV=production`
   - `CORS_ORIGINS=https://pasalai.vercel.app` (pastikan tidak ada `*`, `localhost`, atau `127.0.0.1` — `Settings.validate_production_secrets()` akan menolak startup bila masih ada!)
   - `FRONTEND_BASE_URL=https://pasalai.vercel.app`
   - `TRUSTED_PROXY_HEADERS=true`
   - `INGESTION_MODE=inline` (atau arahkan ke worker ARQ eksternal bila sudah di-deploy)
   - Pastikan `SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`, `S3_*`, `EMBEDDING_*`, `RERANKER_*`, dan `LLM_*` produksi terisi lengkap.

3. **Redeploy Produksi & Uji Probe:**
   - `GET https://pasalai.vercel.app/api/v1/health/live` → harus mengembalikan `"environment": "production"`.
   - `GET https://pasalai.vercel.app/api/docs` → harus mengembalikan **`404`** (OpenAPI dinonaktifkan pada `production`).
   - `GET https://pasalai.vercel.app/api/v1/health/ready` → seluruh layanan inti (`database`, `redis`, `storage`) harus `"ok"`.

---

## 2. Konfigurasi CORS Neon Object Storage untuk Direct Presigned `PUT`

Untuk mengizinkan unggahan berkas besar (`> 3.5 MB` hingga `25 MB`) langsung dari browser ke Neon Object Storage tanpa terkena batas body serverless Vercel Functions (`4.5 MB`), bucket S3-compatible wajib mengizinkan metode `PUT` pada aturan CORS:

```json
[
  {
    "AllowedOrigins": ["https://pasalai.vercel.app"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type", "Authorization", "x-amz-*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

> Untuk pengujian lokal dari laptop, tambahkan `"http://localhost:3000"` hanya pada bucket development/staging terpisah.

---

## 3. Urutan Aman Merge Branch Email Verification (`feat/email-verification`)

Branch `feat/email-verification` (commit `47045b8`) menambahkan 3 kolom nullable pada tabel `users` (`email_verified_at`, `email_verification_token_hash`, `email_verification_expires_at`) beserta migrasi Alembic reversible `20261207_0003`.

> **PERINGATAN ZERO-DOWNTIME:** Karena Vercel men-deploy setiap push ke `main` secara otomatis dan tidak menjalankan `alembic upgrade head` saat build, **WAJIB jalankan migrasi DB di Neon sebelum merge ke `main`**:

1. **Ambil snapshot/branch PITR di Neon Console** (titik rollback cepat bila diperlukan).
2. **Jalankan migrasi Alembic dari terminal operator ke Neon `DATABASE_URL` produksi:**
   ```powershell
   cd backend
   $env:DATABASE_URL = "postgresql+asyncpg://..."
   uv run alembic upgrade head
   uv run alembic current
   ```
   Pastikan `20261207_0003 (head)` aktif dan kolom `users.email_verified_at` ada.
3. **Merge branch ke `main` dan push:**
   ```powershell
   git checkout main
   git pull origin main
   git merge --no-ff feat/email-verification
   git push origin main
   ```
4. **Verifikasi pasca-deploy:**
   - Login akun lama (`email_verified_at IS NULL`) → tetap bisa masuk tanpa lockout, melihat banner verifikasi non-blokir.
   - Registrasi akun test baru → cek pengiriman email verifikasi via Resend/SMTP, buka `/verify-email?token=...`, pastikan badge verifikasi terupdate dan token tidak dapat dipakai ulang.

---

## 4. Uji Restore Non-Produksi Cloud (Neon PITR + Object Storage)

Melengkapi bukti terotomasi lokal (`backend/tests/integration/test_backup_restore_integrity.py` yang sudah `VERIFIED`):

1. Buat branch Neon sementara dari *timestamp* 1 jam lalu (PITR non-produksi).
2. Verifikasi `alembic current`, indeks HNSW/GIN, dan sampel kueri pada branch tersebut.
3. Hapus branch sementara setelah verifikasi selesai dan catat hasilnya di `docs/BACKUP_RESTORE.md`.
