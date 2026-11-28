# 08 — Struktur Repository Frontend & Backend

Dokumen ini mendefinisikan tata letak direktori monorepo **PasalAI** serta aturan ketergantungan antar-modul agar kode tetap modular, bersih, dan mudah diuji.

---

## 1. Pohon Direktori Monorepo

```text
PasalAI/
├── docs/                                   # Dokumentasi arsitektur & spesifikasi (Phase 0)
│   ├── README.md
│   ├── 01-requirements.md
│   ├── ...
│   └── 10-risks-security-and-dependencies.md
├── frontend/                               # Next.js App Router (TypeScript)
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.ts
│   ├── vitest.config.ts
│   ├── tailwind.config.ts
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx                  # Root layout (Inter font, Indonesian metadata)
│   │   │   ├── page.tsx                    # Landing page (Harvey/Stripe-inspired)
│   │   │   ├── demo/
│   │   │   │   └── page.tsx                # Public Interactive Demo (tanpa login)
│   │   │   ├── (auth)/
│   │   │   │   ├── login/page.tsx
│   │   │   │   ├── register/page.tsx
│   │   │   │   ├── forgot-password/page.tsx
│   │   │   │   └── reset-password/page.tsx
│   │   │   ├── (app)/
│   │   │   │   ├── layout.tsx              # Authenticated shell + Workspace switcher
│   │   │   │   ├── invitations/accept/page.tsx
│   │   │   │   ├── settings/profile/page.tsx
│   │   │   │   └── w/[workspaceId]/
│   │   │   │       ├── page.tsx            # Ringkasan workspace / redirect ke AI Assistant
│   │   │   │       ├── chat/page.tsx       # AI Assistant + Split PDF Citation Viewer
│   │   │   │       ├── documents/page.tsx  # Document Library, upload, filter, retry, delete
│   │   │   │       ├── members/page.tsx    # Anggota & undangan (Organization workspace)
│   │   │   │       ├── activity/page.tsx   # Audit log workspace (Owner/Admin)
│   │   │   │       └── settings/page.tsx   # Pengaturan workspace (Owner)
│   │   │   └── (admin)/
│   │   │       ├── ops/page.tsx            # Dashboard PLATFORM_OPERATOR (jobs & health)
│   │   │       └── admin/page.tsx          # Dashboard SUPER_ADMIN (users, workspaces, eval)
│   │   ├── components/
│   │   │   ├── ui/                         # Komponen dasar shadcn/ui
│   │   │   ├── layout/                     # Sidebar, Topbar, WorkspaceSwitcher, EmptyState
│   │   │   ├── documents/                  # UploadDropzone, DocumentTable, StatusBadge
│   │   │   ├── chat/                       # ChatThread, CitationPill, AbstentionBanner
│   │   │   ├── pdf-viewer/                 # PdfCitationViewer (react-pdf/PDF.js + highlight)
│   │   │   ├── workspace/                  # InviteMemberModal, RoleSelect, CreateOrgModal
│   │   │   └── demo/                       # DemoPromptChips, DemoRateLimitNotice
│   │   ├── hooks/                          # Custom hooks (useWorkspace, useChatStream, usePdfViewer)
│   │   ├── lib/
│   │   │   ├── api/                        # Typed API client + CSRF handler
│   │   │   ├── sse/                        # EventSource/fetch-stream parser
│   │   │   ├── auth/                       # Session context & guard helpers
│   │   │   └── utils/                      # Formatters, role label Bahasa Indonesia
│   │   └── types/                          # Shared TypeScript interfaces
│   └── tests/                              # Vitest unit & component tests
├── backend/                                # FastAPI Modular Monolith + ARQ Worker
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   ├── app/
│   │   ├── main.py                         # FastAPI app factory, CORS, middlewares, routers
│   │   ├── core/
│   │   │   ├── config.py                   # Pydantic Settings (env validation)
│   │   │   ├── database.py                 # SQLAlchemy Async engine & session dependency
│   │   │   ├── redis.py                    # Redis client & ARQ pool
│   │   │   ├── storage.py                  # Private S3/MinIO client + presigned URL generator
│   │   │   ├── security.py                 # Argon2id, session token hashing, CSRF utilities
│   │   │   ├── rate_limit.py               # Redis sliding-window / fixed-window rate limiter
│   │   │   ├── email.py                    # EmailService abstraction (SMTP / Dev logger)
│   │   │   ├── logging.py                  # Structured JSON logging + request_id context
│   │   │   └── exceptions.py               # Safe error types & global exception handlers
│   │   ├── db/
│   │   │   └── base.py                     # SQLAlchemy DeclarativeBase & model registry
│   │   ├── modules/
│   │   │   ├── auth/                       # router.py, service.py, repository.py, schemas.py, models.py
│   │   │   ├── workspaces/                 # router.py, service.py, repository.py, schemas.py, models.py, rbac.py
│   │   │   ├── documents/                  # router.py, service.py, repository.py, schemas.py, models.py, validator.py
│   │   │   ├── chat/                       # router.py, service.py, repository.py, schemas.py, models.py
│   │   │   ├── demo/                       # router.py, service.py, seed.py, schemas.py
│   │   │   ├── admin/                      # router.py (ops & admin), service.py, repository.py, schemas.py
│   │   │   └── evaluation/                 # router.py, service.py, repository.py, schemas.py, models.py
│   │   ├── ai/
│   │   │   ├── embeddings.py               # BaseEmbeddingProvider + implementasi provider
│   │   │   ├── reranker.py                 # BaseRerankerProvider + implementasi provider
│   │   │   ├── llm.py                      # BaseLLMProvider + streaming & structured output
│   │   │   ├── parser.py                   # PyMuPDF text + normalized bbox + scanned detection
│   │   │   ├── chunker.py                  # Indonesian legal/SOP structure-aware chunker
│   │   │   ├── retrieval.py                # Hybrid retrieval (pgvector + FTS + RRF + rerank)
│   │   │   ├── verifier.py                 # 3-layer citation verification + entailment + abstention
│   │   │   └── prompts.py                  # Hardened system prompts (untrusted context isolation)
│   │   └── workers/
│   │       ├── arq_app.py                  # WorkerSettings (RedisSettings, cron cleanup demo)
│   │       └── ingestion_tasks.py          # State machine execution (QUEUED -> INDEXED/FAILED)
│   └── tests/
│       ├── conftest.py
│       ├── unit/
│       ├── integration/
│       └── security/                       # Cross-tenant IDOR, RBAC, prompt-injection suites
├── eval/                                   # Golden dataset & benchmarking CLI
│   ├── README.md
│   ├── dataset/
│   │   ├── docs/                           # PDF publik/sintetis untuk benchmark
│   │   └── golden_40.json                  # 40 kasus terverifikasi manual
│   └── scripts/
│       └── run_eval.py                     # Runner 3 mode (Vector, Hybrid+RRF, Hybrid+RRF+Rerank)
├── infra/
│   ├── docker/
│   │   ├── backend.Dockerfile
│   │   ├── worker.Dockerfile
│   │   └── frontend.Dockerfile
│   ├── nginx/                              # Referensi reverse proxy config (SSE buffering off)
│   └── scripts/
│       └── backup_postgres.sh              # Script backup harian terkompresi
├── .github/
│   └── workflows/
│       └── ci.yml                          # Ruff, mypy/pyright, Pytest, tsc, Vitest, Next build
├── docker-compose.yml                      # Dev stack lengkap (FE, BE, Worker, PG+pgvector, Redis, MinIO)
├── docker-compose.prod.yml                 # Production-ready compose template
├── .env.example
└── Makefile
```

---

## 2. Aturan Batas Modul (Dependency Rules)

1. **Arah Ketergantungan Backend**:
   - `router.py` hanya menangani HTTP/SSE parsing, validasi Pydantic input/output, dan dependency injection auth/RBAC.
   - `service.py` menyimpan seluruh logika bisnis, transisi state, dan orkestrasi antar modul/AI.
   - `repository.py` mengeksekusi query SQLAlchemy Async dan **wajib** menerima `workspace_id` untuk seluruh resource milik workspace.
   - Paket `app/ai/` **tidak boleh** mengimpor modul HTTP/FastAPI (`Request`, `Response`, `HTTPException`) sehingga dapat dipakai langsung oleh FastAPI, ARQ Worker, maupun script `eval/`.
2. **Arah Ketergantungan Frontend**:
   - Komponen UI di `src/components/` tidak melakukan `fetch` langsung dengan string URL mentah; seluruh komunikasi jaringan melewati client terketik di `src/lib/api/` dan `src/lib/sse/`.
   - Pengecekan peran di UI (`canDeleteDocument`, `canManageMembers`) digunakan semata-mata untuk menyembunyikan tombol yang tidak relevan; keamanan sesungguhnya tetap berada di backend.
