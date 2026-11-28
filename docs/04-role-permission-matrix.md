# 04 — Role & Permission Matrix

Dokumen ini menetapkan aturan hak akses (RBAC) dan isolasi multi-tenant **PasalAI** secara lengkap di tingkat platform maupun tingkat workspace.

---

## 1. Taksonomi Peran (Role Taxonomy)

### 1.1 Peran Tingkat Platform (`users.platform_role`)
- **`USER`** (default seluruh pengguna terdaftar): Akun pengguna biasa. Tidak memiliki hak administrasi lintas workspace. Saat mendaftar, pengguna menerima 1 Personal Workspace di mana ia berperan sebagai `WORKSPACE_OWNER`. *(Catatan Blueprint: Individual User BUKAN peran otorisasi global terpisah).*
- **`PLATFORM_OPERATOR`**: Operator operasional platform. Memantau antrean dan job ingesti, menginvestigasi kegagalan pemrosesan, me-retry job gagal, dan melihat log operasional. **Tidak otomatis memiliki akses ke isi dokumen privat maupun isi percakapan pengguna.**
- **`SUPER_ADMIN`**: Administrator platform penuh. Mengelola pengguna & workspace, konfigurasi platform, kesehatan layanan, serta menjalankan/melihat modul evaluasi terotorisasi.

### 1.2 Peran Tingkat Workspace (`workspace_members.role`)
- **`WORKSPACE_OWNER`**: Kendali penuh atas workspace (informasi workspace, anggota & admin, unggah & hapus dokumen, seluruh fitur AI, siklus hidup workspace).
- **`WORKSPACE_ADMIN`**: Mengelola anggota & undangan, mengubah peran yang memenuhi syarat, mengunggah & menghapus dokumen, mengelola metadata dokumen, dan menggunakan seluruh fitur AI. **Tidak boleh menghapus atau menurunkan peran `WORKSPACE_OWNER`.**
- **`WORKSPACE_MEMBER`**: Melihat dokumen workspace yang dapat diakses, mengunggah dokumen PDF, menggunakan pencarian dokumen & AI Assistant, melihat sitasi & sumber PDF, dan mengakses riwayat percakapan pribadinya. **Tidak boleh menghapus dokumen bersama atau mengelola keanggotaan.**

### 1.3 Pengunjung Publik (`ANONYMOUS_DEMO`)
- Pengunjung tanpa sesi login yang hanya diizinkan mengakses endpoint **Public Interactive Demo** (`/api/v1/demo/*`).

---

## 2. Matriks Izin Terperinci (Permission Matrix)

Legenda: `Y` = Diizinkan | `N` = Ditolak (`403 Forbidden`) | `S` = Hanya miliknya sendiri (*Self-owned*) | `M` = Hanya metadata operasional (tanpa isi konten dokumen/chat).

### 2.1 Autentikasi, Profil & Workspace
| Kemampuan / Aksi | `ANONYMOUS` | `WORKSPACE_MEMBER` | `WORKSPACE_ADMIN` | `WORKSPACE_OWNER` | `PLATFORM_OPERATOR` | `SUPER_ADMIN` |
|---|---|---|---|---|---|---|
| Register / Login / Reset Password | Y | Y (profil) | Y (profil) | Y (profil) | Y (profil) | Y (profil) |
| Lihat & Kelola Sesi Sendiri | N | S | S | S | S | S |
| Buat Organization Workspace Baru | N | Y | Y | Y | Y | Y |
| Ubah Nama/Info Workspace Ini | N | N | N | Y | N | Y (admin) |
| Hapus Organization Workspace Ini | N | N | N | Y | N | Y (admin) |
| Hapus Personal Workspace Aktif | N | N | N | N* | N | N* |
| Lihat Daftar Workspace Saya | N | S | S | S | S | Y (semua) |

*\*Personal Workspace terikat siklus hidup akun pengguna.*

### 2.2 Keanggotaan & Undangan (Khusus `ORGANIZATION` Workspace)
| Kemampuan / Aksi | `WORKSPACE_MEMBER` | `WORKSPACE_ADMIN` | `WORKSPACE_OWNER` | `PLATFORM_OPERATOR` | `SUPER_ADMIN` |
|---|---|---|---|---|---|
| Lihat Daftar Anggota Workspace | Y | Y | Y | N | Y |
| Undang Anggota Baru (`ADMIN` / `MEMBER`) | N | Y | Y | N | N |
| Batalkan Undangan (`PENDING`) | N | Y | Y | N | N |
| Ubah Peran `MEMBER` ↔ `ADMIN` | N | Y | Y | N | N |
| Ubah Peran / Turunkan / Hapus `WORKSPACE_OWNER` | N | **N** | **N** (Owner tunggal tak bisa hapus diri tanpa transfer) | N | N |
| Keluarkan `WORKSPACE_MEMBER` | N | Y | Y | N | N |
| Keluarkan `WORKSPACE_ADMIN` | N | N (sesama Admin tidak) | Y | N | N |
| Lihat Log Aktivitas Workspace (`audit_logs`) | N | Y | Y | N | Y |

*Catatan Guardrail*: Pada **Personal Workspace** (`type = 'PERSONAL'`), fitur undangan dan penambahan anggota dinonaktifkan (`400/403`) sesuai `ASM-02`.

### 2.3 Manajemen Dokumen & Ingesti
| Kemampuan / Aksi | `ANONYMOUS` | `WORKSPACE_MEMBER` | `WORKSPACE_ADMIN` | `WORKSPACE_OWNER` | `PLATFORM_OPERATOR` | `SUPER_ADMIN` |
|---|---|---|---|---|---|---|
| Lihat Daftar & Metadata Dokumen Workspace | N (hanya demo) | Y | Y | Y | M (job metadata saja) | M (metadata) |
| **Unggah Dokumen PDF** | N | **Y** | **Y** | **Y** | N | N |
| Ubah Metadata Dokumen (Judul, Kategori, Nomor) | N | N | Y | Y | N | N |
| **Hapus Dokumen** | N | **N** | **Y** | **Y** | N | N |
| Lihat Status Pemrosesan Dokumen | N (hanya demo) | Y | Y | Y | Y (lintas sistem) | Y |
| Retry Dokumen / Job `FAILED` | N | S (milik unggahannya) / N* | Y | Y | Y | Y |
| Unduh / Lihat Biner PDF (Presigned URL) | N (hanya demo) | Y | Y | Y | **N** | **N** (tanpa keanggotaan eksplisit) |

*\*Pada MVP, `WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, dan `PLATFORM_OPERATOR` dapat me-retry dokumen gagal; `WORKSPACE_MEMBER` dapat mengajukan retry hanya untuk dokumen yang diunggahnya sendiri jika status `FAILED`.*

### 2.4 AI Assistant, Sitasi & PDF Viewer
| Kemampuan / Aksi | `ANONYMOUS` | `WORKSPACE_MEMBER` | `WORKSPACE_ADMIN` | `WORKSPACE_OWNER` | `PLATFORM_OPERATOR` | `SUPER_ADMIN` |
|---|---|---|---|---|---|---|
| Akses Public Interactive Demo (`/demo`) | Y | Y | Y | Y | Y | Y |
| Buat Chat Session & Bertanya di Workspace | N | Y | Y | Y | N | N (kecuali anggota) |
| Pencarian Hybrid Dokumen di Workspace | N | Y | Y | Y | N | N (kecuali anggota) |
| Lihat Riwayat Chat Sendiri di Workspace | N | S | S | S | N | N |
| Lihat Riwayat Chat Anggota Lain di Workspace | N | **N** | **N** | **N** | **N** | **N** |
| Lihat Sitasi & Excerpt + Buka PDF Viewer | N (hanya demo) | Y | Y | Y | **N** | N (kecuali anggota) |

### 2.5 Platform Operations & Evaluasi
| Kemampuan / Aksi | `WORKSPACE_*` | `PLATFORM_OPERATOR` | `SUPER_ADMIN` |
|---|---|---|---|
| Pantau Semua `ingestion_jobs` & Kode Error | N | Y | Y |
| Retry Job Ingesti Gagal (Tanpa Melihat Isi PDF/Chunk) | N | Y | Y |
| Lihat Health & Metrik Sistem | N | Y | Y |
| Kelola Akun Pengguna & Status Aktif/Nonaktif | N | N | Y |
| Ubah Konfigurasi Platform | N | N | Y |
| Jalankan & Lihat Detail Benchmark Evaluasi (`eval_runs`) | N | N | Y |

---

## 3. Arsitektur Penegakan Otorisasi di Backend (Anti-IDOR)

Seluruh kontrol akses ditegakkan secara berlapis di server FastAPI:

1. **Layer 1 — Session Authentication (`get_current_user`)**:
   - Mengekstrak token sesi dari HttpOnly cookie, mencocokkan SHA-256 hash di tabel `sessions` (`revoked_at IS NULL AND expires_at > now()`), memverifikasi `users.is_active = true`, serta memeriksa header `X-CSRF-Token` untuk semua metode mutasi (`POST`, `PUT`, `PATCH`, `DELETE`).
2. **Layer 2 — Workspace Membership & Role Guard (`require_workspace_role(...)`)**:
   - Mengambil `workspace_id` dari path parameter URL.
   - Memastikan workspace bukan bertipe `DEMO` untuk endpoint terautentikasi.
   - Membaca baris `workspace_members` untuk `(workspace_id, current_user.id)`. Jika tidak ditemukan → langsung tolak dengan `403 Forbidden` (atau `404` bila perlu menyamarkan eksistensi resource).
   - Memverifikasi `membership.role` termasuk dalam himpunan peran yang diizinkan pada endpoint tersebut.
3. **Layer 3 — Resource Ownership Scoping (Anti-IDOR)**:
   - Setiap query ke `documents`, `document_chunks`, `chat_sessions`, `chat_messages`, dan `citations` **wajib** menyertakan klausa `WHERE workspace_id = :workspace_id`.
   - Untuk `chat_sessions` dan `chat_messages`, query juga **wajib** menyertakan `WHERE user_id = :current_user_id` sehingga admin/owner workspace sekalipun tidak dapat mengintip percakapan pribadi anggota lain.
4. **Layer 4 — Operator Privacy Boundary**:
   - Router `/api/v1/ops/*` untuk `PLATFORM_OPERATOR` menggunakan skema Pydantic khusus (`OperatorJobSummary`) yang **hanya** mengekspose `job_id`, `document_id`, `workspace_id` (UUID), `status`, `attempt_count`, `error_code`, `error_detail_internal` (sanitized), `metrics`, dan timestamp — **tidak** pernah melakukan join ke `document_chunks.content` maupun menerbitkan `view-url` PDF.
