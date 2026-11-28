from app.core.fts import build_document_chunk_tsvector, build_indonesian_tsquery
from app.modules.documents.models import DocumentChunk
from sqlalchemy import select
from sqlalchemy.dialects import postgresql


def test_indonesian_fts_tsvector_sql_uses_pg_catalog_indonesian_and_simple() -> None:
    expr = build_document_chunk_tsvector(DocumentChunk.content, DocumentChunk.article_label)
    compiled = select(expr).compile(dialect=postgresql.dialect())
    sql_str = str(compiled)
    params = set(compiled.params.values())
    assert "to_tsvector" in sql_str
    assert "pg_catalog.indonesian" in params
    assert "pg_catalog.simple" in params


def test_indonesian_fts_tsquery_sql_generates_dual_queries() -> None:
    indo_q, simple_q = build_indonesian_tsquery("kewajiban pengendali data Pasal 27")
    compiled = select(indo_q, simple_q).compile(dialect=postgresql.dialect())
    sql_str = str(compiled)
    params = set(compiled.params.values())
    assert "websearch_to_tsquery" in sql_str
    assert "plainto_tsquery" in sql_str
    assert "pg_catalog.indonesian" in params
    assert "pg_catalog.simple" in params
