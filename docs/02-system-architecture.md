# 02 — System Architecture

Dokumen ini menjelaskan arsitektur tingkat tinggi **PasalAI** menggunakan pendekatan **Modular Monolith (FastAPI)** + **Asynchronous Worker (ARQ)** + **Next.js App Router**, tanpa memecah sistem menjadi microservice yang tidak diperlukan pada tahap MVP.

---

## 1. Diagram Arsitektur Sistem (High-Level Architecture)

```mermaid
flowchart TB
    subgraph Client["Browser Pengguna (Responsive Web App)"]
        UI["Next.js App Router (TypeScript + Tailwind + shadcn/ui)"]
        PDFJS["PDF.js / react-pdf Citation Viewer"]
    end

    subgraph Edge["Reverse Proxy / Edge TLS"]
        Proxy["HTTPS Ingress + SSE Buffering Disabled"]
    end

    subgraph Backend["FastAPI Modular Monolith (Python)"]
        MW["Middleware: Auth Session + CSRF + Rate Limit + Request ID"]
        Guard["RBAC & Workspace Isolation Guard"]
        ModAuth["Auth & Profile Module"]
        ModWS["Workspace & Membership Module"]
        ModDoc["Documents & Library Module"]
        ModChat["AI Assistant & Hybrid RAG Module"]
        ModDemo["Public Demo Module"]
        ModOps["Admin, Ops & Evaluation Module"]
    end

    subgraph Async["Asynchronous Processing"]
        Redis["Redis (ARQ Queue + Rate Limit + Cache)"]
        Worker["ARQ Worker (Parser + Legal Chunker + Embedder)"]
    end

    subgraph Data["Data & Private Storage"]
        PG["PostgreSQL 16 + pgvector + FTS (tsvector/GIN)"]
        Obj["Private Object Storage (MinIO / S3-compatible)"]
    end

    subgraph AI["AI Provider Abstraction Layer"]
        EmbedAPI["Multilingual Embedding Model"]
        RerankAPI["Cross-Encoder Reranker"]
        LLMAPI["LLM Provider (Generation + Claim Verification)"]
    end

    UI -->|"HTTPS REST & SSE"| Proxy
    PDFJS -->|"Presigned URL Download (Read-Only)"| Obj
    Proxy --> MW
    MW --> Guard
    Guard --> ModAuth
    Guard --> ModWS
    Guard --> ModDoc
    Guard --> ModChat
    MW --> ModDemo
    Guard --> ModOps

    ModAuth --> PG
    ModWS --> PG
    ModDoc --> PG
    ModDoc -->|"Put/Delete Object & Sign URL"| Obj
    ModDoc -->|"Enqueue Ingestion Job"| Redis
    ModChat -->|"Hybrid Search (Vector + FTS)"| PG
    ModChat -->|"Embed Query"| EmbedAPI
    ModChat -->|"Rerank Chunks"| RerankAPI
    ModChat -->|"Stream & Verify"| LLMAPI
    ModDemo --> PG
    ModDemo --> Redis
    ModDemo --> EmbedAPI
    ModDemo --> RerankAPI
    ModDemo --> LLMAPI
    ModOps --> PG
    ModOps -->|"Retry Failed Job"| Redis

    Redis --> Worker
    Worker -->|"Download Raw PDF"| Obj
    Worker -->|"Batch Embed Chunks"| EmbedAPI
    Worker -->|"Write Chunks, Vectors, Status"| PG
```

---

## 2. Alasan Keputusan Arsitektur (Modular Monolith)

1. **Keselarasan dengan Blueprint**: Menghindari *unnecessary microservices* yang menambah kompleksitas jaringan, sinkronisasi skema, dan beban operasional.
2. **Isolasi Domain yang Tegas**: Setiap domain (`auth`, `workspaces`, `documents`, `chat`, `demo`, `admin`, `evaluation`) dipisahkan dalam paket modul dengan batas `router → service → repository`.
3. **Pemisahan Beban Kerja Berat**: Proses CPU/I/O berat (ekstraksi teks PDF, chunking struktur hukum, pemanggilan batch embedding) dipindahkan ke **ARQ Worker** agar endpoint HTTP tetap responsif (`< 300 ms`).
4. **Kesiapan Skala**: Jika di masa depan beban ingesti meningkat, kontainer `worker` dapat diskalakan horizontal secara independen cukup dengan menambah replika ARQ worker tanpa mengubah arsitektur aplikasi.

---

## 3. Alur Sekuens Utama (Sequence Diagrams)

### 3.1 Alur Unggah Dokumen & Ingesti Asinkron
```mermaid
sequenceDiagram
    actor U as "Workspace User (Owner/Admin/Member)"
    participant FE as "Next.js Frontend"
    participant API as "FastAPI Documents API"
    participant S3 as "Private Object Storage"
    participant DB as "PostgreSQL"
    participant Q as "Redis (ARQ)"
    participant W as "ARQ Worker"
    participant EMB as "Embedding Provider"

    U->>FE: "Pilih file PDF & klik Unggah"
    FE->>API: "POST /api/v1/workspaces/{ws_id}/documents (multipart + CSRF)"
    API->>API: "Verifikasi Auth, Role Workspace, Magic Bytes PDF, Limit"
    API->>API: "Hitung SHA-256"
    API->>DB: "Cek duplikat (workspace_id, sha256_hash)"
    alt "File duplikat di workspace ini"
        API-->>FE: "409 Conflict (Dokumen sudah ada)"
    else "File valid & unik"
        API->>S3: "Upload PDF ke private key workspace"
        API->>DB: "Insert documents (QUEUED) & ingestion_jobs (QUEUED) + audit_logs"
        API->>Q: "Enqueue ingest_document(job_id)"
        API-->>FE: "202 Accepted (document_id, status=QUEUED)"
        Q->>W: "Ambil job"
        W->>DB: "Update status -> PARSING"
        W->>S3: "Stream PDF"
        W->>W: "Ekstrak teks, halaman, koordinat blok"
        W->>DB: "Update status -> CHUNKING"
        W->>W: "Structure-aware chunking (BAB/Pasal/Ayat)"
        W->>DB: "Update status -> EMBEDDING"
        W->>EMB: "Batch generate embeddings"
        W->>DB: "Simpan document_chunks (vector + tsvector) & status -> INDEXED"
    end
```

### 3.2 Alur Tanya Jawab AI Assistant (Hybrid RAG + Verifikasi + SSE)
```mermaid
sequenceDiagram
    actor U as "Workspace Member/Admin/Owner"
    participant FE as "Next.js Chat UI"
    participant API as "FastAPI Chat/RAG Service"
    participant EMB as "Embedding Model"
    participant DB as "PostgreSQL + pgvector"
    participant RR as "Cross-Encoder Reranker"
    participant LLM as "LLM Provider"

    U->>FE: "Kirim pertanyaan bahasa Indonesia"
    FE->>API: "POST /api/v1/workspaces/{ws_id}/chat/sessions/{id}/messages (SSE)"
    API->>API: "Validasi sesi, RBAC workspace, & sanitasi input"
    API-->>FE: "SSE event: stage (searching)"
    API->>EMB: "Generate query embedding"
    par "Hybrid Retrieval (Workspace-Isolated)"
        API->>DB: "Vector search top-30 (WHERE workspace_id = ws_id)"
    and
        API->>DB: "PostgreSQL FTS search top-30 (WHERE workspace_id = ws_id)"
    end
    API->>API: "Reciprocal Rank Fusion (RRF) -> top-20"
    API-->>FE: "SSE event: stage (reranking)"
    API->>RR: "Rerank top-20 -> top-6 di atas threshold"
    alt "Bukti tidak mencukupi (Gate gagal)"
        API->>DB: "Simpan chat_message (ABSTAINED) & retrieval_trace"
        API-->>FE: "SSE event: abstention + done"
    else "Bukti memadai"
        API-->>FE: "SSE event: stage (generating)"
        API->>LLM: "Stream grounded answer + struktur sitasi"
        loop "Token streaming"
            API-->>FE: "SSE event: token"
        end
        API-->>FE: "SSE event: stage (verifying)"
        API->>API: "Cek validitas chunk_id, halaman, kutipan asli"
        API->>LLM: "Verifikasi kesesuaian klaim terhadap chunk (entailment)"
        API->>DB: "Simpan chat_message, citations, retrieval_traces"
        API-->>FE: "SSE event: citations & verification"
        API-->>FE: "SSE event: done"
    end
```

### 3.3 Alur Membuka Sitasi di PDF Citation Viewer
```mermaid
sequenceDiagram
    actor U as "Pengguna"
    participant FE as "Chat & PDF Viewer UI"
    participant API as "FastAPI Documents API"
    participant DB as "PostgreSQL"
    participant S3 as "Private Object Storage"

    U->>FE: "Klik sitasi [Pasal 12, Hal. 8]"
    FE->>API: "GET /api/v1/workspaces/{ws_id}/documents/{doc_id}/view-url"
    API->>DB: "Verifikasi keanggotaan workspace & keberadaan dokumen"
    API->>S3: "Generate short-lived Presigned GET URL (TTL 120s)"
    API-->>FE: "200 OK (signed_url, metadata)"
    FE->>S3: "Ambil PDF langsung via signed_url (tanpa membebani API)"
    FE->>FE: "Render halaman 8 & sorot bounding box + tampilkan kutipan asli"
```

---

## 4. Arsitektur Isolasi Multi-Tenant & Public Demo

1. **Isolasi Data Terautentikasi**:
   - Seluruh tabel milik workspace membawa `workspace_id` secara eksplisit.
   - Setiap request ke `/api/v1/workspaces/{workspace_id}/*` melewati dependency `require_workspace_member` yang memverifikasi baris di `workspace_members` untuk `current_user.id` dan `workspace_id`.
   - Repository layer mewajibkan parameter `workspace_id: UUID` di tanda tangan fungsi sehingga mustahil melakukan query lintas workspace tanpa sengaja.
2. **Isolasi Public Interactive Demo**:
   - Workspace demo ditandai `type = 'DEMO'` dan `is_demo = true`.
   - Endpoint publik `/api/v1/demo/*` hanya melakukan query terhadap workspace dengan `is_demo = true`, sedangkan endpoint terautentikasi secara eksplisit memfilter `type IN ('PERSONAL', 'ORGANIZATION')`.
   - Pengguna terautentikasi tidak terdaftar di `workspace_members` milik workspace demo dan pengunjung demo tidak memiliki `session` maupun akses ke `/api/v1/workspaces/*`.

---

## 5. Topologi Deployment & Operasional

| Lingkungan | Komponen | Catatan Konfigurasi |
|---|---|---|
| **Local Development (Docker Compose)** | `frontend` (Next.js), `backend` (Uvicorn/FastAPI), `worker` (ARQ), `postgres` (pgvector/pg16), `redis` (Redis 7), `minio` (S3-compatible), `mailpit` (SMTP tester) | Satu perintah `docker compose up` menjalankan seluruh stack secara reproduktif. |
| **Production MVP** | Reverse Proxy (TLS + `proxy_buffering off` untuk SSE) → `frontend` + `backend` + `worker` + Managed/Dedicated PostgreSQL (`pgvector`) + Redis + Private S3/R2 Bucket | Backup otomatis `pg_dump`/snapshot harian ke storage terpisah; rahasia disuntikkan melalui environment/secret manager. |
