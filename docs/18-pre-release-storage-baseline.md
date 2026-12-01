# 18 — Pre-Release Storage Baseline & Optimization Inventory

> **Tanggal Pengukuran:** 2026-12-01 (sebelum menjalankan audit dependensi dan Playwright E2E)  
> **Lingkungan Host:** Windows 10 Pro 64-bit · Intel Core i5 Gen-10 · RAM 16 GB · SSD `237.83 GB` (`C:\` satu-satunya drive data)

---

## 1. Kapasitas SSD & Ruang Kosong Awal

| Metrik Volume `C:\` | Nilai Teramati | Persentase |
|---|---:|---:|
| **Total Kapasitas Partisi `C:\` (NTFS)** | `237.83 GB` | `100.00%` |
| **Ruang Terpakai (*Baseline* Awal Tugas)** | `132.27 GB` | `55.62%` |
| **Ruang Kosong Tersedia (*Available*)** | **`105.56 GB`** | **`44.38%`** |

*(Catatan: `130.89 GB` -> `132.27 GB` dibanding laporan pembersihan sebelumnya mencerminkan pertumbuhan normal cache/log sesi pengembangan lokal.)*

---

## 2. Ukuran Direktori Proyek & Artefak PasalAI

| Path | Ukuran | Jumlah Berkas | Keterangan |
|---|---:|---:|---|
| `C:\Users\Thinkpad\Downloads\PasalAI` (total repositori) | **`745.69 MB`** | `35,007` | Mencakup source code, `.git`, `.venv`, `node_modules`, `eval` |
| `C:\Users\Thinkpad\Downloads\PasalAI\frontend\node_modules` | **`532.56 MB`** | `27,452` | Dependensi Next.js / React / Vitest / `pdfjs-dist` (**Dilindungi**) |
| `C:\Users\Thinkpad\Downloads\PasalAI\backend\.venv` | **`168.72 MB`** | `6,503` | Virtual environment Python 3.13 + PyMuPDF + SQLAlchemy (**Dilindungi**) |
| `C:\Users\Thinkpad\Downloads\PasalAI\backend\.mypy_cache` | **`25.00 MB`** | `3` | Cache type-check strict `mypy` |
| `C:\Users\Thinkpad\Downloads\PasalAI\eval\results` | **`0.71 MB`** | `13` | Hasil benchmark 40 kasus (`eval_runs.sqlite` + JSON/MD) (**Dilindungi**) |
| `C:\Users\Thinkpad\Downloads\PasalAI\backend\.pytest_cache` | **`0.01 MB`** | `5` | Cache Pytest |
| `C:\Users\Thinkpad\Downloads\PasalAI\backend\.ruff_cache` | **`0.01 MB`** | `19` | Cache Ruff linter |
| `C:\Users\Thinkpad\Downloads\PasalAI\frontend\.next` | **`0.00 MB` (`MISSING`)** | `0` | Belum ada build output pada awal tugas ini |

---

## 3. Docker, Database Lokal & Browser Sistem

| Komponen | Status | Ukuran Teramati | Implikasi Strategi |
|---|---|---:|---|
| **Docker CLI / Images / Containers / Volumes** | **NOT INSTALLED** | `0 MB` | Tidak ada image/container/volume Docker di mesin lokal. Verifikasi compose & container diprioritaskan ke **GitHub Actions** (**cloud-first**). |
| **`postgresql-x64-16` (Lokal Windows)** | Service berjalan (`Running`) | `1,028.76 MB` (app files di `Program Files\PostgreSQL\16`) | Ekstensi `vector*` (`pgvector`) **tidak ditemukan** di `C:\Program Files\PostgreSQL\16\share\extension\`. Karena `pgvector` tidak terpasang, live `pgvector` test dijalankan via **GitHub Actions (`pgvector/pgvector:pg16`)**. |
| **`redis-server` (Lokal Windows)** | **NOT FOUND** | `0 MB` | Verifikasi Redis & ARQ dijalankan via **GitHub Actions**. |
| **Playwright Cache (`AppData\Local\ms-playwright`)** | **`MISSING`** | `0 MB` | **Hindari download `~350 MB` Chromium Playwright lokal** — `playwright.config.ts` dikonfigurasi menggunakan `Google Chrome` yang sudah terinstal (`C:\Program Files\Google\Chrome\Application\chrome.exe`, `4.51 MB` launcher + biner existing di `Program Files\Google\Chrome`). |

---

## 4. Cache Paket Global (Dilindungi — Tidak Dihapus)

| Lokasi | Ukuran | Jumlah Berkas | Kebijakan |
|---|---:|---:|---|
| `C:\Users\Thinkpad\AppData\Local\uv` | **`955.38 MB`** | `29,327` | Cache wheel & archive Python `uv` — dilindungi untuk menghindari unduhan ulang. |
| `C:\Users\Thinkpad\AppData\Local\npm-cache` | **`811.73 MB`** | `6,608` | Cache tarballs npm — dilindungi untuk pemasangan cepat `@playwright/test` & `overrides`. |

---

## 5. Peluang Optimasi Hemat Ruang Selama Pre-Release Verification

1. **Hindari Unduhan Browser Ganda:** Memakai Google Chrome lokal yang sudah terpasang (`executablePath` di `playwright.config.ts`) mencegah penambahan `~350 MB` di `AppData\Local\ms-playwright`.
2. **Hindari Unduhan Model AI Lokal:** Tidak mengunduh `BAAI/bge-m3` (`~2.2 GB`), reranker (`~1.1–2.2 GB`), maupun Ollama/GGUF ke SSD lokal.
3. **Cloud-First CI Stack:** Mengalihkan container `postgres` (`pgvector`), `redis`, `minio`, `mailpit`, dan build image Docker penuh ke runner **GitHub Actions**.
4. **Cleanup Terkendali Pasca-Verifikasi:** Menghapus hanya direktori/berkas sementara yang dibuat tugas ini (`frontend/test-results`, temporary SQLite E2E dir, temporary export audit requirements) dan memastikan tidak ada file temp tertinggal.
