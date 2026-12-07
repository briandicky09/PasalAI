# PasalAI — Production Cutover & Post-Deploy Verification Checklist

> **Status Saat Ini:** Menunggu otorisasi & kredensial pemilik proyek (**`NEEDS EXTERNAL CONFIGURATION / OWNER ACTION`**).  
> Jangan pernah memasukkan secret, token API, atau kredensial ke dalam repositori Git atau percakapan. Seluruh langkah di bawah dijalankan oleh pemilik di dashboard Vercel, Neon Console, Upstash, Resend/SMTP, serta Midtrans/Xendit.

---

## 1. Migrasi Database Neon Postgres (Urutan Wajib Zero-Downtime)

Vercel men-deploy push ke `main` secara otomatis tanpa menjalankan `alembic upgrade head`. Jalankan migrasi berikut langsung ke `DATABASE_URL` Neon Postgres oleh operator sebelum menggunakan modul v1.0 di produksi maupun sebelum merge `feat/email-verification`:

1. **Ambil snapshot/branch PITR di Neon Console** sebagai titik rollback cepat.
2. **Langkah 1 — Migrasi v1.0 di `main` (`20261128_0002 -> 20261207_0003_v1`):**
   ```powershell
   cd backend
   $env:DATABASE_URL = "postgresql+asyncpg://..."
   uv run alembic upgrade 20261207_0003_v1
   uv run alembic current
   ```
   Migrasi ini menambahkan 6 tabel aditif baru (`regulations`, `regulation_changes`, `compliance_analyses`, `compliance_checklist_items`, `workspace_subscriptions`, `payment_transactions`) beserta indeksnya tanpa mengubah tabel lama.
3. **Langkah 2 — Merge `feat/email-verification` (`031a4c8`) & jalankan migrasi `20261207_0003`:**
   Branch `feat/email-verification` sudah diselaraskan agar `down_revision = "20261207_0003_v1"` (single linear head `20261207_0003`).
   - Pastikan migrasi `20261207_0003` sudah dieksekusi di Neon **sebelum** push merge ke `main`:
   ```powershell
   git checkout feat/email-verification
   cd backend
   $env:DATABASE_URL = "postgresql+asyncpg://..."
   uv run alembic upgrade head
   uv run alembic current   # Harus menampilkan 20261207_0003 (head)
   cd ..
   git checkout main
   git pull origin main
   git merge --no-ff feat/email-verification
   git push origin main
   ```
4. **Verifikasi pasca-deploy email verification:**
   - Login akun lama (`email_verified_at IS NULL`) → tetap dapat masuk tanpa lockout dan melihat banner verifikasi non-blokir.
   - Registrasi akun test baru → cek pengiriman email verifikasi via Resend/SMTP, buka `/verify-email?token=...`, pastikan badge verifikasi terupdate dan token tidak dapat dipakai ulang.

---

## 2. Cutover Lingkungan Produksi Vercel (`APP_ENV=production` & Transactional Email)

Untuk menutup OpenAPI (`/api/docs`) di publik dan mengaktifkan email transaksional nyata:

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
   - `CORS_ORIGINS=https://pasalai.vercel.app` (pastikan tidak ada `*`, `localhost`, atau `127.0.0.1` — `Settings.validate_production_secrets()` akan menolak startup bila masih ada)
   - `FRONTEND_BASE_URL=https://pasalai.vercel.app`
   - `TRUSTED_PROXY_HEADERS=true`
   - `INGESTION_MODE=inline` (atau arahkan ke worker ARQ eksternal bila sudah di-deploy)
   - Pastikan `SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`, `S3_*`, `EMBEDDING_*`, `RERANKER_*`, dan `LLM_*` produksi terisi lengkap.

3. **Redeploy Produksi & Uji Probe:**
   - `GET https://pasalai.vercel.app/api/v1/health/live` → harus mengembalikan `"environment": "production"`.
   - `GET https://pasalai.vercel.app/api/docs` → harus mengembalikan **`404`**.
   - `GET https://pasalai.vercel.app/api/v1/health/ready` → seluruh komponen inti harus `"ok"`.

---

## 3. Konfigurasi CORS Neon Object Storage untuk Direct Presigned `PUT`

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

## 4. Aktivasi Gateway Pembayaran SaaS (Midtrans / Xendit)

Jika membiarkan `PAYMENT_PROVIDER=disabled` pada staging/production, endpoint checkout akan menolak pembuatan sesi pembayaran daring dengan `503 PAYMENT_GATEWAY_NOT_CONFIGURED` (fail-closed, tidak pernah mengaktifkan paket gratis lewat celah sandbox). Untuk mengaktifkan pembayaran nyata:

1. **Midtrans (Snap API):**
   - Set env Vercel Production:
     - `PAYMENT_PROVIDER=midtrans`
     - `MIDTRANS_SERVER_KEY=<server-key-midtrans>`
     - `MIDTRANS_IS_PRODUCTION=true` *(atau `false` untuk uji coba sandbox)*
   - Daftarkan *Payment Notification URL* pada dashboard Midtrans ke:
     `https://pasalai.vercel.app/api/v1/billing/webhooks/midtrans`
2. **Xendit (Invoice v2 API):**
   - Set env Vercel Production:
     - `PAYMENT_PROVIDER=xendit`
     - `XENDIT_SECRET_KEY=<secret-key-xendit>`
     - `XENDIT_WEBHOOK_TOKEN=<webhook-verification-token>`
   - Daftarkan *Invoice Paid / Expired Callback URL* di dashboard Xendit ke:
     `https://pasalai.vercel.app/api/v1/billing/webhooks/xendit`
3. **Verifikasi Keamanan Webhook:** Pastikan signature Midtrans (`SHA-512`) atau header `x-callback-token` Xendit diuji pada transaksi sandbox Rp 0/nominal uji dan terpantau pada tab `/ops/admin` (`Langganan & Tagihan`).

---

## 5. Uji Restore Non-Produksi Cloud (Neon PITR + Object Storage)

Melengkapi bukti terotomasi lokal (`backend/tests/integration/test_backup_restore_integrity.py` yang sudah `VERIFIED`):

1. Buat branch Neon sementara dari *timestamp* 1 jam lalu (PITR non-produksi).
2. Verifikasi `alembic current`, indeks HNSW/GIN, 21 tabel inti, dan sampel kueri pada branch tersebut.
3. Hapus branch sementara setelah verifikasi selesai dan catat hasilnya di `docs/BACKUP_RESTORE.md`.
