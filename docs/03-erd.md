# 03 — Entity Relationship Diagram (ERD) & Skema Database

Dokumen ini mendefinisikan model data relasional **PasalAI** di **PostgreSQL 16 + `pgvector`**. Seluruh **15 domain tabel wajib** pada Master Product Blueprint dimodelkan secara ternormalisasi dengan jalur kepemilikan workspace yang tegas.

---

## 1. Entity Relationship Diagram (`erDiagram`)

```mermaid
erDiagram
    users ||--o{ sessions : "memiliki"
    users ||--o{ workspaces : "memiliki_sebagai_owner"
    users ||--o{ workspace_members : "tergabung"
    users ||--o{ workspace_invitations : "mengundang"
    users ||--o{ documents : "mengunggah"
    users ||--o{ chat_sessions : "membuat"
    users ||--o{ audit_logs : "melakukan"
    users ||--o{ eval_runs : "menjalankan"

    workspaces ||--o{ workspace_members : "beranggotakan"
    workspaces ||--o{ workspace_invitations : "mengirim"
    workspaces ||--o{ documents : "memiliki"
    workspaces ||--o{ document_chunks : "mengisolasi"
    workspaces ||--o{ ingestion_jobs : "mengisolasi"
    workspaces ||--o{ chat_sessions : "memiliki"
    workspaces ||--o{ chat_messages : "mengisolasi"
    workspaces ||--o{ citations : "mengisolasi"
    workspaces ||--o{ retrieval_traces : "mengisolasi"
    workspaces ||--o{ audit_logs : "mencatat"

    documents ||--o{ document_chunks : "dipecah_menjadi"
    documents ||--o{ ingestion_jobs : "diproses_oleh"
    documents ||--o{ citations : "dirujuk_oleh"

    chat_sessions ||--o{ chat_messages : "berisi"
    chat_messages ||--o{ citations : "menyertakan"
    chat_messages ||--o| retrieval_traces : "menghasilkan"
    document_chunks ||--o{ citations : "sumber_kutipan"

    eval_runs ||--o{ eval_case_results : "berisi"
```

---

## 2. Definisi Detail 15 Tabel Inti

### 2.1 Autentikasi & Pengguna

#### 1. `users`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `email` | `varchar(255)` | NOT NULL, UNIQUE (disimpan lowercase) |
| `full_name` | `varchar(150)` | NOT NULL |
| `password_hash` | `text` | NOT NULL (Argon2id) |
| `platform_role` | `varchar(32)` | NOT NULL, default `'USER'` (`USER`, `PLATFORM_OPERATOR`, `SUPER_ADMIN`) |
| `is_active` | `boolean` | NOT NULL, default `true` |
| `password_reset_token_hash` | `text` | NULLABLE |
| `password_reset_expires_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` |

#### 2. `sessions`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `user_id` | `uuid` | FK → `users(id)` `ON DELETE CASCADE`, NOT NULL |
| `token_hash` | `varchar(128)` | NOT NULL, UNIQUE (SHA-256 dari token cookie) |
| `csrf_token_hash` | `varchar(128)` | NOT NULL |
| `user_agent` | `varchar(512)` | NULLABLE |
| `ip_address` | `varchar(64)` | NULLABLE |
| `expires_at` | `timestamptz` | NOT NULL |
| `last_seen_at` | `timestamptz` | NOT NULL |
| `revoked_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL |

---

### 2.2 Workspace, Keanggotaan & Undangan

#### 3. `workspaces`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `varchar(120)` | NOT NULL |
| `slug` | `varchar(140)` | NOT NULL, UNIQUE |
| `type` | `varchar(24)` | NOT NULL (`PERSONAL`, `ORGANIZATION`, `DEMO`) |
| `owner_user_id` | `uuid` | FK → `users(id)`, NULLABLE (hanya NULL untuk `DEMO` system workspace) |
| `is_demo` | `boolean` | NOT NULL, default `false` |
| `description` | `text` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL |
| `updated_at` | `timestamptz` | NOT NULL |

*Constraint Khusus*:
- Partial Unique Index: `UNIQUE (owner_user_id) WHERE type = 'PERSONAL'` — menjamin 1 pengguna hanya memiliki tepat 1 Personal Workspace.
- Check Constraint: `CHECK (is_demo = (type = 'DEMO'))` dan `CHECK (type IN ('PERSONAL', 'ORGANIZATION', 'DEMO'))` — menjamin konsistensi isolasi workspace demo terhadap workspace pengguna.

#### 4. `workspace_members`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `user_id` | `uuid` | FK → `users(id)` `ON DELETE CASCADE`, NOT NULL |
| `role` | `varchar(32)` | NOT NULL (`WORKSPACE_OWNER`, `WORKSPACE_ADMIN`, `WORKSPACE_MEMBER`) |
| `joined_at` | `timestamptz` | NOT NULL |

*Constraint Khusus*: `UNIQUE (workspace_id, user_id)`.

#### 5. `workspace_invitations`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `invited_email` | `varchar(255)` | NOT NULL (lowercase) |
| `role` | `varchar(32)` | NOT NULL (`WORKSPACE_ADMIN` atau `WORKSPACE_MEMBER`) |
| `token_hash` | `varchar(128)` | NOT NULL, UNIQUE |
| `invited_by_user_id` | `uuid` | FK → `users(id)`, NOT NULL |
| `status` | `varchar(24)` | NOT NULL (`PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`, `EXPIRED`) |
| `expires_at` | `timestamptz` | NOT NULL |
| `accepted_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL |

*Constraint Khusus*: Partial Unique Index `UNIQUE (workspace_id, invited_email) WHERE status = 'PENDING'`.

---

### 2.3 Dokumen, Chunks & Ingesti

#### 6. `documents`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `uploaded_by_user_id` | `uuid` | FK → `users(id)`, NULLABLE (NULL untuk dokumen seed demo) |
| `title` | `varchar(255)` | NOT NULL |
| `original_filename` | `varchar(255)` | NOT NULL |
| `storage_key` | `varchar(512)` | NOT NULL (key di private object storage) |
| `mime_type` | `varchar(100)` | NOT NULL (`application/pdf`) |
| `file_size_bytes` | `bigint` | NOT NULL |
| `page_count` | `integer` | NOT NULL |
| `sha256_hash` | `char(64)` | NOT NULL |
| `category` | `varchar(64)` | NULLABLE (mis. `regulasi`, `sop`, `kebijakan`, `kontrak`) |
| `document_number` | `varchar(120)` | NULLABLE (mis. `UU No. 27 Tahun 2022`) |
| `document_year` | `integer` | NULLABLE |
| `pdf_metadata` | `jsonb` | NOT NULL, default `'{}'` (termasuk `scanned_pages`, `partial_scan_warning` untuk PDF campuran) |
| `status` | `varchar(24)` | NOT NULL (`QUEUED`, `PARSING`, `CHUNKING`, `EMBEDDING`, `INDEXED`, `FAILED`) |
| `failure_code` | `varchar(64)` | NULLABLE |
| `failure_message` | `text` | NULLABLE (pesan aman untuk pengguna) |
| `chunk_count` | `integer` | NOT NULL, default `0` |
| `indexed_at` | `timestamptz` | NULLABLE |
| `deleted_at` | `timestamptz` | NULLABLE (soft-delete sebelum pembersihan async) |
| `created_at` | `timestamptz` | NOT NULL |
| `updated_at` | `timestamptz` | NOT NULL |

*Constraint & Indeks Khusus*:
- Partial Unique Index: `UNIQUE (workspace_id, sha256_hash) WHERE deleted_at IS NULL` — menjamin deteksi duplikat SHA-256 per workspace secara atomik.
- Composite Index: `(workspace_id, status, created_at DESC) WHERE deleted_at IS NULL`.

#### 7. `document_chunks`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `document_id` | `uuid` | FK → `documents(id)` `ON DELETE CASCADE`, NOT NULL |
| `chunk_index` | `integer` | NOT NULL |
| `content` | `text` | NOT NULL |
| `token_count` | `integer` | NOT NULL |
| `page_start` | `integer` | NOT NULL |
| `page_end` | `integer` | NOT NULL |
| `section_path` | `varchar(512)` | NULLABLE (mis. `BAB II > Bagian Kesatu > Pasal 5`) |
| `article_label` | `varchar(128)` | NULLABLE (mis. `Pasal 5 Ayat (1)`) |
| `bboxes` | `jsonb` | NOT NULL, default `'[]'` (koordinat ternormalisasi per halaman untuk PDF highlight) |
| `embedding` | `vector(1024)` | NOT NULL (dimensi disesuaikan konfigurasi model embedding) |
| `fts_vector` | `tsvector` | NOT NULL (gabungan `pg_catalog.indonesian` + `pg_catalog.simple` untuk nomor pasal) |
| `created_at` | `timestamptz` | NOT NULL |

*Indeks Khusus*:
- `UNIQUE (document_id, chunk_index)`.
- Vector Index: `CREATE INDEX ix_chunks_embedding_hnsw ON document_chunks USING hnsw (embedding vector_cosine_ops);`
- FTS Index: `CREATE INDEX ix_chunks_fts_gin ON document_chunks USING gin (fts_vector);`
- Tenant Filter Index: `CREATE INDEX ix_chunks_workspace_doc ON document_chunks (workspace_id, document_id, page_start);`

#### 8. `ingestion_jobs`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `document_id` | `uuid` | FK → `documents(id)` `ON DELETE CASCADE`, NOT NULL |
| `arq_job_id` | `varchar(128)` | NULLABLE |
| `status` | `varchar(24)` | NOT NULL (`QUEUED`, `PARSING`, `CHUNKING`, `EMBEDDING`, `INDEXED`, `FAILED`) |
| `attempt_count` | `integer` | NOT NULL, default `0` |
| `max_attempts` | `integer` | NOT NULL, default `3` |
| `error_code` | `varchar(64)` | NULLABLE |
| `error_detail_internal` | `text` | NULLABLE (khusus `PLATFORM_OPERATOR` / `SUPER_ADMIN`, tidak dikirim ke user biasa) |
| `metrics` | `jsonb` | NOT NULL, default `'{}'` (durasi per tahap, jumlah karakter, token embedding) |
| `started_at` | `timestamptz` | NULLABLE |
| `finished_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL |
| `updated_at` | `timestamptz` | NOT NULL |

---

### 2.4 AI Assistant, Sitasi & Trace

#### 9. `chat_sessions`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `user_id` | `uuid` | FK → `users(id)` `ON DELETE CASCADE`, NULLABLE (NULL khusus untuk `DEMO`) |
| `title` | `varchar(200)` | NOT NULL |
| `scoped_document_ids` | `jsonb` | NOT NULL, default `'[]'` (daftar `document_id` filter opsional) |
| `is_demo` | `boolean` | NOT NULL, default `false` |
| `created_at` | `timestamptz` | NOT NULL |
| `updated_at` | `timestamptz` | NOT NULL |

*Indeks*: `(workspace_id, user_id, updated_at DESC)`.

#### 10. `chat_messages`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `session_id` | `uuid` | FK → `chat_sessions(id)` `ON DELETE CASCADE`, NOT NULL |
| `role` | `varchar(16)` | NOT NULL (`USER`, `ASSISTANT`) |
| `content` | `text` | NOT NULL |
| `answer_status` | `varchar(24)` | NULLABLE (`ANSWERED`, `PARTIAL`, `ABSTAINED`, `ERROR`) |
| `abstention_reason` | `text` | NULLABLE |
| `model_name` | `varchar(100)` | NULLABLE |
| `token_usage` | `jsonb` | NOT NULL, default `'{}'` |
| `latency_ms` | `integer` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL |

#### 11. `citations`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `message_id` | `uuid` | FK → `chat_messages(id)` `ON DELETE CASCADE`, NOT NULL |
| `document_id` | `uuid` | FK → `documents(id)` `ON DELETE CASCADE`, NOT NULL |
| `chunk_id` | `uuid` | FK → `document_chunks(id)` `ON DELETE CASCADE`, NOT NULL |
| `citation_marker` | `varchar(16)` | NOT NULL (mis. `c1`, `c2`) |
| `page_number` | `integer` | NOT NULL |
| `source_excerpt` | `text` | NOT NULL (kutipan terverifikasi dari chunk asli) |
| `claim_text` | `text` | NULLABLE (klaim spesifik yang didukung) |
| `verification_status` | `varchar(32)` | NOT NULL (`SUPPORTED`, `PARTIALLY_SUPPORTED`, `UNSUPPORTED`) |
| `verification_reason` | `text` | NULLABLE |
| `rank_order` | `integer` | NOT NULL |
| `created_at` | `timestamptz` | NOT NULL |

#### 12. `retrieval_traces`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE CASCADE`, NOT NULL |
| `message_id` | `uuid` | FK → `chat_messages(id)` `ON DELETE CASCADE`, NOT NULL, UNIQUE |
| `original_query` | `text` | NOT NULL |
| `rewritten_query` | `text` | NULLABLE |
| `retrieval_mode` | `varchar(32)` | NOT NULL (default `HYBRID_RRF_RERANK`) |
| `vector_candidates` | `jsonb` | NOT NULL, default `'[]'` (array `{chunk_id, rank, score}`) |
| `fts_candidates` | `jsonb` | NOT NULL, default `'[]'` |
| `rrf_candidates` | `jsonb` | NOT NULL, default `'[]'` |
| `reranked_candidates` | `jsonb` | NOT NULL, default `'[]'` |
| `evidence_gate_passed` | `boolean` | NOT NULL |
| `top_rerank_score` | `double precision` | NULLABLE |
| `timings_ms` | `jsonb` | NOT NULL, default `'{}'` |
| `created_at` | `timestamptz` | NOT NULL |

---

### 2.5 Audit Log & Evaluasi AI

#### 13. `audit_logs`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `workspace_id` | `uuid` | FK → `workspaces(id)` `ON DELETE SET NULL`, NULLABLE (NULL untuk event level platform) |
| `actor_user_id` | `uuid` | FK → `users(id)` `ON DELETE SET NULL`, NULLABLE |
| `action` | `varchar(64)` | NOT NULL (mis. `DOCUMENT_UPLOADED`, `DOCUMENT_DELETED`, `MEMBER_ROLE_CHANGED`) |
| `resource_type` | `varchar(48)` | NOT NULL |
| `resource_id` | `uuid` | NULLABLE |
| `metadata` | `jsonb` | NOT NULL, default `'{}'` (dilarang menyimpan password, token, atau isi penuh dokumen) |
| `ip_address` | `varchar(64)` | NULLABLE |
| `request_id` | `varchar(64)` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL |

*Indeks*: `(workspace_id, created_at DESC)` dan `(actor_user_id, created_at DESC)`.

#### 14. `eval_runs`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `triggered_by_user_id` | `uuid` | FK → `users(id)` `ON DELETE SET NULL`, NULLABLE |
| `dataset_version` | `varchar(64)` | NOT NULL |
| `retrieval_mode` | `varchar(32)` | NOT NULL (`VECTOR_ONLY`, `HYBRID_RRF`, `HYBRID_RRF_RERANK`) |
| `config_snapshot` | `jsonb` | NOT NULL, default `'{}'` |
| `summary_metrics` | `jsonb` | NOT NULL, default `'{}'` (Recall@5, MRR, Context Precision, Context Recall, Faithfulness, Citation Support Rate, Abstention Accuracy, P50/P95, Estimated Cost) |
| `status` | `varchar(24)` | NOT NULL (`RUNNING`, `COMPLETED`, `FAILED`) |
| `started_at` | `timestamptz` | NOT NULL |
| `finished_at` | `timestamptz` | NULLABLE |

#### 15. `eval_case_results`
| Kolom | Tipe PostgreSQL | Keterangan / Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `eval_run_id` | `uuid` | FK → `eval_runs(id)` `ON DELETE CASCADE`, NOT NULL |
| `case_key` | `varchar(64)` | NOT NULL (mis. `CASE-01` .. `CASE-40`) |
| `category` | `varchar(32)` | NOT NULL (`FACTUAL`, `COMPREHENSION`, `COMPARISON`, `OUT_OF_SCOPE`, `AMBIGUOUS`) |
| `query_text` | `text` | NOT NULL |
| `expected_behavior` | `varchar(32)` | NOT NULL (`ANSWER`, `ABSTAIN`) |
| `actual_behavior` | `varchar(32)` | NOT NULL (`ANSWERED`, `PARTIAL`, `ABSTAINED`, `ERROR`) |
| `recall_at_5` | `double precision` | NULLABLE |
| `mrr` | `double precision` | NULLABLE |
| `context_precision` | `double precision` | NULLABLE |
| `context_recall` | `double precision` | NULLABLE |
| `answer_faithfulness` | `double precision` | NULLABLE |
| `citation_support_rate` | `double precision` | NULLABLE |
| `abstention_correct` | `boolean` | NULLABLE |
| `latency_ms` | `integer` | NOT NULL |
| `estimated_cost_usd` | `numeric(10, 6)` | NULLABLE |
| `details` | `jsonb` | NOT NULL, default `'{}'` |
| `created_at` | `timestamptz` | NOT NULL |

---

## 3. Konvensi Penyimpanan Objek Biner & Retensi

1. **Format Object Key**:
   - Workspace terautentikasi: `workspaces/{workspace_id}/documents/{document_id}/{sha256_hash}.pdf`
   - Public Demo: `demo/workspaces/{workspace_id}/documents/{document_id}/{sha256_hash}.pdf`
2. **Kebijakan Penghapusan Dokumen**:
   - Saat Owner/Admin menghapus dokumen, `documents.deleted_at` diisi secara transaksional (sehingga langsung hilang dari Document Library, search, dan RAG).
   - Background task menghapus baris `document_chunks` dan objek PDF di S3/MinIO secara bersih.
3. **Isolasi Data Demo**:
   - Sesi demo publik disimpan dengan `is_demo = true` dan `user_id IS NULL`, serta dibersihkan secara berkala (TTL 24 jam) oleh scheduled job agar tidak membengkakkan database.
