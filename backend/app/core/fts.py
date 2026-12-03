from sqlalchemy import ColumnElement, cast, func, literal_column
from sqlalchemy.dialects.postgresql import REGCONFIG, TSVECTOR

INDONESIAN_FTS_CONFIG = "pg_catalog.indonesian"
SIMPLE_FTS_CONFIG = "pg_catalog.simple"


def build_document_chunk_tsvector(
    content_expr: ColumnElement[str],
    article_label_expr: ColumnElement[str] | None = None,
) -> ColumnElement[TSVECTOR]:
    """Membangun ekspresi tsvector gabungan Bahasa Indonesia + simple untuk penomoran pasal.

    Menggunakan konfigurasi bawaan PostgreSQL 16 `pg_catalog.indonesian` (stemmer Snowball)
    bersama `pg_catalog.simple` agar referensi eksak seperti `Pasal 27` atau `UU 27/2022`
    tetap terindeks utuh.
    """
    indonesian_body = func.setweight(
        func.to_tsvector(cast(INDONESIAN_FTS_CONFIG, REGCONFIG), func.coalesce(content_expr, "")),
        literal_column("'B'"),
    )
    simple_body = func.setweight(
        func.to_tsvector(cast(SIMPLE_FTS_CONFIG, REGCONFIG), func.coalesce(content_expr, "")),
        literal_column("'C'"),
    )
    combined = indonesian_body.op("||")(simple_body)
    if article_label_expr is not None:
        article_vec = func.setweight(
            func.to_tsvector(
                cast(SIMPLE_FTS_CONFIG, REGCONFIG), func.coalesce(article_label_expr, "")
            ),
            literal_column("'A'"),
        )
        combined = article_vec.op("||")(combined)
    return combined


def build_indonesian_tsquery(
    query_text: str,
) -> tuple[ColumnElement[object], ColumnElement[object]]:
    """Menghasilkan pasangan tsquery (`indonesian` & `simple`) untuk hybrid FTS retrieval."""
    indo_query = func.websearch_to_tsquery(cast(INDONESIAN_FTS_CONFIG, REGCONFIG), query_text)
    simple_query = func.plainto_tsquery(cast(SIMPLE_FTS_CONFIG, REGCONFIG), query_text)
    return indo_query, simple_query
