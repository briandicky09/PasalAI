import hashlib
import json
import shutil
import sqlite3
import uuid
from pathlib import Path
from typing import Any

import pytest
from app.modules.auth.models import User
from app.modules.chat.models import ChatMessage, ChatSession, Citation
from app.modules.documents.models import Document, DocumentChunk
from app.modules.workspaces.models import AuditLog, Workspace, WorkspaceMember
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from tests.integration.conftest import LocalFilesystemStorage, _build_sqlite_metadata


async def _create_sqlite_engine(db_path: Path, *, init_schema: bool) -> AsyncEngine:
    db_url = f"sqlite+aiosqlite:///{db_path.as_posix()}"
    engine: AsyncEngine = create_async_engine(db_url, echo=False)

    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_conn: Any, connection_record: Any) -> None:
        _ = connection_record
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    if init_schema:
        async with engine.begin() as conn:
            await conn.run_sync(_build_sqlite_metadata().create_all)
    return engine


@pytest.mark.asyncio
async def test_nonproduction_backup_and_restore_preserves_integrity(tmp_path: Path) -> None:
    source_db = tmp_path / "source.db"
    source_storage_dir = tmp_path / "source_storage"
    backup_dir = tmp_path / "backup_snapshot"
    restored_db = tmp_path / "restored.db"
    restored_storage_dir = tmp_path / "restored_storage"

    backup_dir.mkdir(parents=True, exist_ok=True)
    source_engine = await _create_sqlite_engine(source_db, init_schema=True)
    source_factory = async_sessionmaker(
        bind=source_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    storage = LocalFilesystemStorage(source_storage_dir)

    pdf_payload = b"%PDF-1.4 simulated backup policy content 2026"
    docx_payload = b"PK\x03\x04 simulated docx content 2026"
    pdf_sha = hashlib.sha256(pdf_payload).hexdigest()
    docx_sha = hashlib.sha256(docx_payload).hexdigest()

    async with source_factory() as db:
        user_a = User(
            email="backup-a@pasalai.id",
            password_hash="$argon2id$dummyhash",
            full_name="Backup User A",
            platform_role="USER",
        )
        user_b = User(
            email="backup-b@pasalai.id",
            password_hash="$argon2id$dummyhash",
            full_name="Backup User B",
            platform_role="USER",
        )
        db.add_all([user_a, user_b])
        await db.flush()

        ws_a = Workspace(
            name="Workspace Alpha",
            slug=f"ws-alpha-{uuid.uuid4().hex[:6]}",
            type="PERSONAL",
            owner_user_id=user_a.id,
        )
        ws_b = Workspace(
            name="Workspace Beta",
            slug=f"ws-beta-{uuid.uuid4().hex[:6]}",
            type="ORGANIZATION",
            owner_user_id=user_b.id,
        )
        db.add_all([ws_a, ws_b])
        await db.flush()

        db.add_all(
            [
                WorkspaceMember(workspace_id=ws_a.id, user_id=user_a.id, role="WORKSPACE_OWNER"),
                WorkspaceMember(workspace_id=ws_b.id, user_id=user_b.id, role="WORKSPACE_OWNER"),
            ]
        )

        doc_a_id = uuid.uuid4()
        doc_b_id = uuid.uuid4()
        key_a = f"workspaces/{ws_a.id}/documents/{doc_a_id}/{pdf_sha}.pdf"
        key_b = f"workspaces/{ws_b.id}/documents/{doc_b_id}/{docx_sha}.docx"
        await storage.upload_bytes(key_a, pdf_payload, content_type="application/pdf")
        await storage.upload_bytes(
            key_b,
            docx_payload,
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )

        doc_a = Document(
            id=doc_a_id,
            workspace_id=ws_a.id,
            uploaded_by_user_id=user_a.id,
            title="Regulasi Alpha",
            original_filename="alpha.pdf",
            storage_key=key_a,
            mime_type="application/pdf",
            file_size_bytes=len(pdf_payload),
            page_count=1,
            sha256_hash=pdf_sha,
            status="INDEXED",
            chunk_count=1,
        )
        doc_b = Document(
            id=doc_b_id,
            workspace_id=ws_b.id,
            uploaded_by_user_id=user_b.id,
            title="SOP Beta",
            original_filename="beta.docx",
            storage_key=key_b,
            mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            file_size_bytes=len(docx_payload),
            page_count=1,
            sha256_hash=docx_sha,
            status="INDEXED",
            chunk_count=1,
        )
        db.add_all([doc_a, doc_b])
        await db.flush()

        chunk_a = DocumentChunk(
            workspace_id=ws_a.id,
            document_id=doc_a.id,
            chunk_index=0,
            content="Isi pasal backup Alpha",
            token_count=5,
            page_start=1,
            page_end=1,
            bboxes=[],
            embedding=[0.0] * 1024,
            fts_vector="pasal backup alpha",
        )
        db.add(chunk_a)
        await db.flush()

        sess_a = ChatSession(
            workspace_id=ws_a.id,
            user_id=user_a.id,
            title="Sesi Alpha",
            scoped_document_ids=[],
        )
        db.add(sess_a)
        await db.flush()

        msg_a = ChatMessage(
            workspace_id=ws_a.id,
            session_id=sess_a.id,
            role="ASSISTANT",
            content="Jawaban terverifikasi [1].",
            answer_status="ANSWERED",
        )
        db.add(msg_a)
        await db.flush()

        cit_a = Citation(
            workspace_id=ws_a.id,
            message_id=msg_a.id,
            document_id=doc_a.id,
            chunk_id=chunk_a.id,
            citation_marker="[1]",
            page_number=1,
            source_excerpt="Isi pasal backup Alpha",
            verification_status="SUPPORTED",
            rank_order=1,
        )
        audit_a = AuditLog(
            workspace_id=ws_a.id,
            actor_user_id=user_a.id,
            action="DOCUMENT_UPLOADED",
            resource_type="document",
            resource_id=doc_a.id,
            metadata_json={"title": "Regulasi Alpha"},
        )
        db.add_all([cit_a, audit_a])
        await db.commit()

    await source_engine.dispose()

    # --- Langkah 1: Backup online SQLite + snapshot objek storage + manifest ---
    backup_db_file = backup_dir / "database.db"
    backup_storage_dir = backup_dir / "storage"
    with sqlite3.connect(source_db) as src_conn, sqlite3.connect(backup_db_file) as dst_conn:
        src_conn.backup(dst_conn)
    shutil.copytree(source_storage_dir, backup_storage_dir)

    manifest_path = backup_dir / "manifest.json"
    manifest_data = {
        "counts": {
            "users": 2,
            "workspaces": 2,
            "workspace_members": 2,
            "documents": 2,
            "document_chunks": 1,
            "chat_sessions": 1,
            "chat_messages": 1,
            "citations": 1,
            "audit_logs": 1,
        },
        "checksums": {
            key_a: pdf_sha,
            key_b: docx_sha,
        },
    }
    manifest_path.write_text(json.dumps(manifest_data), encoding="utf-8")

    # --- Langkah 2: Pulihkan snapshot ke DB & direktori storage terpisah ---
    with sqlite3.connect(backup_db_file) as bkp_conn, sqlite3.connect(restored_db) as res_conn:
        bkp_conn.backup(res_conn)
    shutil.copytree(backup_storage_dir, restored_storage_dir)

    loaded_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    restored_engine = await _create_sqlite_engine(restored_db, init_schema=False)
    restored_factory = async_sessionmaker(
        bind=restored_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
    restored_storage = LocalFilesystemStorage(restored_storage_dir)

    try:
        async with restored_factory() as db:
            model_counts = {
                "users": await db.scalar(select(func.count(User.id))),
                "workspaces": await db.scalar(select(func.count(Workspace.id))),
                "workspace_members": await db.scalar(select(func.count(WorkspaceMember.id))),
                "documents": await db.scalar(select(func.count(Document.id))),
                "document_chunks": await db.scalar(select(func.count(DocumentChunk.id))),
                "chat_sessions": await db.scalar(select(func.count(ChatSession.id))),
                "chat_messages": await db.scalar(select(func.count(ChatMessage.id))),
                "citations": await db.scalar(select(func.count(Citation.id))),
                "audit_logs": await db.scalar(select(func.count(AuditLog.id))),
            }
            assert model_counts == loaded_manifest["counts"]

            # Verifikasi integritas checksum biner dan kepemilikan tenant dokumen
            docs = list((await db.scalars(select(Document))).all())
            assert len(docs) == 2
            for doc in docs:
                raw_bytes = await restored_storage.download_bytes(doc.storage_key)
                actual_sha = hashlib.sha256(raw_bytes).hexdigest()
                assert actual_sha == doc.sha256_hash
                assert len(raw_bytes) == doc.file_size_bytes
                assert loaded_manifest["checksums"][doc.storage_key] == actual_sha

            # Verifikasi sitasi tetap merujuk ke dokumen & workspace yang sama
            cit = await db.scalar(select(Citation))
            assert cit is not None
            cit_doc = await db.get(Document, cit.document_id)
            assert cit_doc is not None
            assert cit.workspace_id == cit_doc.workspace_id
    finally:
        await restored_engine.dispose()
