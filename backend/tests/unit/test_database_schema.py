import uuid

from app.core.database import prepare_asyncpg_engine_config
from app.db.models import Base
from app.db.repository import WorkspaceScopedRepository
from app.modules.documents.models import Document
from sqlalchemy.dialects import postgresql

EXPECTED_21_TABLES = {
    "users",
    "sessions",
    "workspaces",
    "workspace_members",
    "workspace_invitations",
    "documents",
    "document_chunks",
    "ingestion_jobs",
    "chat_sessions",
    "chat_messages",
    "citations",
    "retrieval_traces",
    "audit_logs",
    "eval_runs",
    "eval_case_results",
    "regulations",
    "regulation_changes",
    "compliance_analyses",
    "compliance_checklist_items",
    "workspace_subscriptions",
    "payment_transactions",
}

WORKSPACE_OWNED_TABLES = {
    "documents",
    "document_chunks",
    "ingestion_jobs",
    "chat_sessions",
    "chat_messages",
    "citations",
    "retrieval_traces",
    "compliance_analyses",
    "compliance_checklist_items",
    "workspace_subscriptions",
    "payment_transactions",
}


def test_all_21_required_tables_registered() -> None:
    assert set(Base.metadata.tables.keys()) == EXPECTED_21_TABLES


def test_workspace_owned_tables_have_explicit_workspace_id() -> None:
    for table_name in WORKSPACE_OWNED_TABLES:
        table = Base.metadata.tables[table_name]
        assert "workspace_id" in table.c, f"{table_name} wajib memiliki kolom workspace_id"
        assert table.c.workspace_id.nullable is False


def test_documents_partial_unique_sha256_index_exists() -> None:
    doc_table = Base.metadata.tables["documents"]
    index_names = {idx.name for idx in doc_table.indexes}
    assert "uq_documents_workspace_sha256_active" in index_names


def test_document_chunks_has_hnsw_and_gin_indexes() -> None:
    chunk_table = Base.metadata.tables["document_chunks"]
    index_names = {idx.name for idx in chunk_table.indexes}
    assert "ix_chunks_embedding_hnsw" in index_names
    assert "ix_chunks_fts_gin" in index_names
    assert "ix_chunks_workspace_doc_page" in index_names


def test_workspace_scoped_repository_filters_by_workspace_id() -> None:
    class DummyDocRepo(WorkspaceScopedRepository[Document]):
        model = Document

    ws_id = uuid.uuid4()
    repo = DummyDocRepo(session=None, workspace_id=ws_id)  # type: ignore[arg-type]
    stmt = repo._base_workspace_query()
    compiled = str(stmt.compile(dialect=postgresql.dialect()))
    assert "documents.workspace_id =" in compiled


def test_prepare_asyncpg_engine_config_normalizes_neon_urls() -> None:
    pooled_url, pooled_args = prepare_asyncpg_engine_config(
        "postgresql://user:pass@ep-cool-pooler.ap-southeast-1.aws.neon.tech/neondb"
        "?sslmode=require&channel_binding=require"
    )
    assert pooled_url == (
        "postgresql+asyncpg://user:pass@ep-cool-pooler.ap-southeast-1.aws.neon.tech/neondb"
    )
    assert pooled_args == {"ssl": "require", "statement_cache_size": 0}

    direct_url, direct_args = prepare_asyncpg_engine_config(
        "postgres://user:pass@ep-cool.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
    )
    assert direct_url == (
        "postgresql+asyncpg://user:pass@ep-cool.ap-southeast-1.aws.neon.tech/neondb"
    )
    assert direct_args == {"ssl": "require"}

    local_url, local_args = prepare_asyncpg_engine_config(
        "postgresql+asyncpg://pasalai:pw@localhost:5432/pasalai"
    )
    assert local_url == "postgresql+asyncpg://pasalai:pw@localhost:5432/pasalai"
    assert local_args == {}
