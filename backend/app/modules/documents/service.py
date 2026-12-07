import base64
import hashlib
import hmac
import json
import time
import uuid
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import (
    AppError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    PayloadTooLargeError,
)
from app.core.logging import sanitize_error_string
from app.core.security import constant_time_compare
from app.core.storage import BaseStorageService, StorageService
from app.db.base import utc_now
from app.modules.auth.models import User
from app.modules.billing.service import enforce_document_quota
from app.modules.documents.models import Document, IngestionJob
from app.modules.documents.repository import DocumentRepository
from app.modules.documents.schemas import (
    DirectUploadCompleteRequest,
    DirectUploadInitRequest,
    DirectUploadInitResponse,
    DocumentChunkDetailResponse,
    DocumentListResponse,
    DocumentPublic,
    DocumentStatusResponse,
    DocumentViewUrlResponse,
    UpdateDocumentMetadataRequest,
)
from app.modules.documents.validator import (
    ValidatedPdfFile,
    resolve_document_format,
    sanitize_document_filename,
    validate_document_bytes,
)
from app.modules.workspaces.models import Workspace
from app.modules.workspaces.rbac import WorkspaceRole, can_delete_document
from app.modules.workspaces.repository import record_audit_log
from app.modules.workspaces.schemas import PaginationMeta

_DIRECT_UPLOAD_TOKEN_TTL_SECONDS = 300


def _encode_signed_upload_token(payload: dict[str, Any], secret_key: str) -> str:
    raw_json = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    encoded_payload = base64.urlsafe_b64encode(raw_json).decode("ascii").rstrip("=")
    sig = hmac.new(
        secret_key.encode("utf-8"),
        encoded_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    return f"{encoded_payload}.{sig}"


def _decode_signed_upload_token(token: str, secret_key: str) -> dict[str, Any]:
    parts = token.strip().split(".")
    if len(parts) != 2 or not parts[0] or not parts[1]:
        raise AppError(
            code="INVALID_UPLOAD_TOKEN",
            message="Token unggahan tidak valid.",
            status_code=400,
        )
    encoded_payload, provided_sig = parts
    expected_sig = hmac.new(
        secret_key.encode("utf-8"),
        encoded_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    if not constant_time_compare(provided_sig, expected_sig):
        raise AppError(
            code="INVALID_UPLOAD_TOKEN",
            message="Tanda tangan token unggahan tidak valid.",
            status_code=400,
        )
    padded = encoded_payload + ("=" * ((4 - len(encoded_payload) % 4) % 4))
    try:
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
    except Exception as exc:
        raise AppError(
            code="INVALID_UPLOAD_TOKEN",
            message="Payload token unggahan rusak.",
            status_code=400,
        ) from exc
    if not isinstance(payload, dict):
        raise AppError(
            code="INVALID_UPLOAD_TOKEN",
            message="Payload token unggahan tidak valid.",
            status_code=400,
        )
    exp = int(payload.get("exp") or 0)
    if exp < int(time.time()):
        raise AppError(
            code="UPLOAD_TOKEN_EXPIRED",
            message="Sesi unggahan telah kedaluwarsa. Silakan ulangi proses unggah.",
            status_code=400,
        )
    return payload


JobEnqueuerFn = Callable[[UUID], Awaitable[str | None]]


def _to_document_public(doc: Document) -> DocumentPublic:
    return DocumentPublic(
        id=doc.id,
        workspace_id=doc.workspace_id,
        uploaded_by_user_id=doc.uploaded_by_user_id,
        title=doc.title,
        original_filename=doc.original_filename,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        page_count=doc.page_count,
        sha256_hash=doc.sha256_hash,
        category=doc.category,
        document_number=doc.document_number,
        document_year=doc.document_year,
        pdf_metadata=doc.pdf_metadata,
        status=doc.status,
        failure_code=doc.failure_code,
        failure_message=doc.failure_message,
        chunk_count=doc.chunk_count,
        indexed_at=doc.indexed_at,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


class DocumentService:
    """Layanan manajemen dokumen PDF, validasi, deduplikasi SHA-256, dan siklus hidup ingesti."""

    def __init__(
        self,
        *,
        db: AsyncSession,
        workspace_id: UUID,
        storage: BaseStorageService,
        settings: Settings,
        enqueuer: JobEnqueuerFn,
    ) -> None:
        self.db = db
        self.workspace_id = workspace_id
        self.storage = storage
        self.settings = settings
        self.enqueuer = enqueuer
        self.repo = DocumentRepository(db, workspace_id)

    async def upload_document(
        self,
        *,
        workspace: Workspace,
        actor: User,
        filename: str,
        content_type: str | None,
        file_bytes: bytes,
        title: str | None,
        category: str | None,
        document_number: str | None,
        document_year: int | None,
        ip_address: str | None,
        request_id: str | None,
    ) -> DocumentPublic:
        validated = validate_document_bytes(
            data=file_bytes,
            content_type=content_type,
            settings=self.settings,
            filename=filename,
        )

        existing = await self.repo.get_active_by_sha256(validated.sha256_hash)
        if existing is not None:
            raise ConflictError(
                code="DOCUMENT_DUPLICATE",
                message="Dokumen yang identik sudah ada di workspace ini.",
                details={"existing_document_id": str(existing.id)},
            )

        await enforce_document_quota(self.db, workspace.id, is_demo=workspace.is_demo)

        ext = f".{validated.source_format}"
        document_id = uuid.uuid4()
        storage_key = (
            StorageService.build_demo_document_key(
                workspace.id, document_id, validated.sha256_hash, extension=ext
            )
            if workspace.is_demo
            else StorageService.build_workspace_document_key(
                workspace.id, document_id, validated.sha256_hash, extension=ext
            )
        )

        safe_filename = sanitize_document_filename(filename, default_ext=ext)
        await self.storage.upload_bytes(
            storage_key,
            file_bytes,
            content_type=validated.mime_type,
        )

        doc = await self._persist_validated_document(
            workspace=workspace,
            actor=actor,
            document_id=document_id,
            storage_key=storage_key,
            safe_filename=safe_filename,
            validated=validated,
            title=title,
            category=category,
            document_number=document_number,
            document_year=document_year,
            ip_address=ip_address,
            request_id=request_id,
            cleanup_on_conflict=True,
        )
        return _to_document_public(doc)

    async def _persist_validated_document(
        self,
        *,
        workspace: Workspace,
        actor: User,
        document_id: UUID,
        storage_key: str,
        safe_filename: str,
        validated: ValidatedPdfFile,
        title: str | None,
        category: str | None,
        document_number: str | None,
        document_year: int | None,
        ip_address: str | None,
        request_id: str | None,
        cleanup_on_conflict: bool,
    ) -> Document:
        resolved_title = (
            title.strip()
            if title and title.strip()
            else validated.pdf_metadata.get("title") or safe_filename.rsplit(".", 1)[0]
        )[:255]

        doc = Document(
            id=document_id,
            workspace_id=workspace.id,
            uploaded_by_user_id=actor.id,
            title=resolved_title,
            original_filename=safe_filename,
            storage_key=storage_key,
            mime_type=validated.mime_type,
            file_size_bytes=validated.file_size_bytes,
            page_count=validated.page_count,
            sha256_hash=validated.sha256_hash,
            category=category.strip() if category else None,
            document_number=document_number.strip() if document_number else None,
            document_year=document_year,
            pdf_metadata=validated.pdf_metadata,
            status="QUEUED",
        )
        job = IngestionJob(
            workspace_id=workspace.id,
            document_id=document_id,
            status="QUEUED",
        )

        try:
            self.db.add(doc)
            await self.db.flush()
            self.db.add(job)
            await self.db.flush()
            record_audit_log(
                self.db,
                workspace_id=workspace.id,
                actor_user_id=actor.id,
                action="DOCUMENT_UPLOADED",
                resource_type="document",
                resource_id=doc.id,
                metadata={
                    "title": doc.title,
                    "page_count": doc.page_count,
                    "sha256_hash": doc.sha256_hash,
                },
                ip_address=ip_address,
                request_id=request_id,
            )
            await self.db.commit()
        except IntegrityError as exc:
            await self.db.rollback()
            if cleanup_on_conflict:
                await self.storage.delete_object(storage_key)
            raise ConflictError(
                code="DOCUMENT_DUPLICATE",
                message="Dokumen PDF yang identik sudah ada di workspace ini.",
            ) from exc

        try:
            arq_job_id = await self.enqueuer(job.id)
            if arq_job_id:
                job.arq_job_id = arq_job_id
                await self.db.commit()
        except Exception as exc:
            job.status = "FAILED"
            job.error_code = "QUEUE_UNAVAILABLE"
            job.error_detail_internal = sanitize_error_string(
                f"Failed to enqueue job: {type(exc).__name__}: {exc}",
                max_len=2000,
            )
            doc.status = "FAILED"
            doc.failure_code = "QUEUE_UNAVAILABLE"
            doc.failure_message = "Antrean pemrosesan sedang tidak tersedia. Gunakan tombol retry."
            await self.db.commit()

        await self.db.refresh(doc)
        return doc

    async def init_direct_upload(
        self,
        *,
        workspace: Workspace,
        actor: User,
        payload: DirectUploadInitRequest,
    ) -> DirectUploadInitResponse:
        source_format, ext, canonical_mime = resolve_document_format(
            filename=payload.filename,
            content_type=payload.content_type,
        )
        if payload.file_size_bytes > self.settings.max_upload_size_bytes:
            raise PayloadTooLargeError(
                message=(
                    f"Ukuran berkas melebihi batas maksimal {self.settings.max_upload_size_mb} MB."
                ),
                details={
                    "max_size_mb": self.settings.max_upload_size_mb,
                    "actual_bytes": payload.file_size_bytes,
                },
            )

        if payload.sha256_hash:
            existing = await self.repo.get_active_by_sha256(payload.sha256_hash.lower())
            if existing is not None:
                raise ConflictError(
                    code="DOCUMENT_DUPLICATE",
                    message="Dokumen yang identik sudah ada di workspace ini.",
                    details={"existing_document_id": str(existing.id)},
                )

        await enforce_document_quota(self.db, workspace.id, is_demo=workspace.is_demo)

        document_id = uuid.uuid4()
        safe_filename = sanitize_document_filename(payload.filename, default_ext=ext)
        upload_nonce = uuid.uuid4().hex
        prefix = "demo/" if workspace.is_demo else ""
        pending_key = f"{prefix}workspaces/{workspace.id}/uploads/{document_id}/{upload_nonce}{ext}"
        expires_in = _DIRECT_UPLOAD_TOKEN_TTL_SECONDS
        token = _encode_signed_upload_token(
            {
                "document_id": str(document_id),
                "workspace_id": str(workspace.id),
                "actor_user_id": str(actor.id),
                "storage_key": pending_key,
                "filename": safe_filename,
                "content_type": canonical_mime,
                "source_format": source_format,
                "file_size_bytes": payload.file_size_bytes,
                "exp": int(time.time()) + expires_in,
            },
            self.settings.secret_key,
        )
        presigned_put_url = await self.storage.generate_presigned_upload_url(
            pending_key,
            content_type=canonical_mime,
            ttl_seconds=expires_in,
        )
        return DirectUploadInitResponse(
            upload_token=token,
            upload_url=presigned_put_url,
            method="PUT",
            headers={"Content-Type": canonical_mime},
            expires_in_seconds=expires_in,
            max_size_bytes=self.settings.max_upload_size_bytes,
        )

    def _verify_upload_token_ownership(
        self,
        *,
        token: str,
        workspace: Workspace,
        actor: User,
    ) -> dict[str, Any]:
        payload = _decode_signed_upload_token(token, self.settings.secret_key)
        if str(payload.get("workspace_id")) != str(workspace.id):
            raise ForbiddenError("Token unggahan tidak cocok dengan workspace aktif.")
        if str(payload.get("actor_user_id")) != str(actor.id):
            raise ForbiddenError("Token unggahan hanya dapat digunakan oleh pengunggah asli.")
        return payload

    async def complete_direct_upload(
        self,
        *,
        workspace: Workspace,
        actor: User,
        payload: DirectUploadCompleteRequest,
        ip_address: str | None,
        request_id: str | None,
    ) -> DocumentPublic:
        token_data = self._verify_upload_token_ownership(
            token=payload.upload_token,
            workspace=workspace,
            actor=actor,
        )
        storage_key = str(token_data["storage_key"])
        document_id = UUID(str(token_data["document_id"]))
        token_mime = str(token_data.get("content_type") or "application/pdf")
        safe_filename = sanitize_document_filename(str(token_data["filename"]))

        try:
            file_bytes = await self.storage.download_bytes(storage_key)
        except Exception as exc:
            raise NotFoundError(
                "Berkas unggahan tidak ditemukan di penyimpanan. Silakan unggah ulang."
            ) from exc

        try:
            validated = validate_document_bytes(
                data=file_bytes,
                content_type=token_mime,
                settings=self.settings,
                filename=safe_filename,
            )
            existing = await self.repo.get_active_by_sha256(validated.sha256_hash)
            if existing is not None:
                raise ConflictError(
                    code="DOCUMENT_DUPLICATE",
                    message="Dokumen yang identik sudah ada di workspace ini.",
                    details={"existing_document_id": str(existing.id)},
                )
            await enforce_document_quota(self.db, workspace.id, is_demo=workspace.is_demo)
        except Exception:
            await self.storage.delete_object(storage_key)
            raise

        ext = f".{validated.source_format}"
        final_key = (
            StorageService.build_demo_document_key(
                workspace.id, document_id, validated.sha256_hash, extension=ext
            )
            if workspace.is_demo
            else StorageService.build_workspace_document_key(
                workspace.id, document_id, validated.sha256_hash, extension=ext
            )
        )
        try:
            await self.storage.upload_bytes(final_key, file_bytes, content_type=validated.mime_type)
        finally:
            await self.storage.delete_object(storage_key)

        doc = await self._persist_validated_document(
            workspace=workspace,
            actor=actor,
            document_id=document_id,
            storage_key=final_key,
            safe_filename=safe_filename,
            validated=validated,
            title=payload.title,
            category=payload.category,
            document_number=payload.document_number,
            document_year=payload.document_year,
            ip_address=ip_address,
            request_id=request_id,
            cleanup_on_conflict=True,
        )
        return _to_document_public(doc)

    async def abort_direct_upload(
        self,
        *,
        workspace: Workspace,
        actor: User,
        upload_token: str,
    ) -> None:
        token_data = self._verify_upload_token_ownership(
            token=upload_token,
            workspace=workspace,
            actor=actor,
        )
        await self.storage.delete_object(str(token_data["storage_key"]))

    async def list_documents(
        self,
        *,
        page: int,
        page_size: int,
        q: str | None = None,
        status_filter: str | None = None,
        category: str | None = None,
    ) -> DocumentListResponse:
        docs, total = await self.repo.list_active_documents(
            page=page,
            page_size=page_size,
            q=q,
            status_filter=status_filter,
            category=category,
        )
        return DocumentListResponse(
            items=[_to_document_public(d) for d in docs],
            pagination=PaginationMeta(page=page, page_size=page_size, total=total),
        )

    async def get_document(self, document_id: UUID) -> DocumentPublic:
        doc = await self.repo.get_active_by_id(document_id)
        if doc is None:
            raise NotFoundError("Dokumen tidak ditemukan.")
        return _to_document_public(doc)

    async def update_metadata(
        self,
        document_id: UUID,
        payload: UpdateDocumentMetadataRequest,
        *,
        actor: User,
        ip_address: str | None,
        request_id: str | None,
    ) -> DocumentPublic:
        doc = await self.repo.get_active_by_id(document_id)
        if doc is None:
            raise NotFoundError("Dokumen tidak ditemukan.")

        if payload.title is not None:
            doc.title = payload.title.strip()
        if payload.category is not None:
            doc.category = payload.category.strip() or None
        if payload.document_number is not None:
            doc.document_number = payload.document_number.strip() or None
        if payload.document_year is not None:
            doc.document_year = payload.document_year

        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="DOCUMENT_METADATA_UPDATED",
            resource_type="document",
            resource_id=doc.id,
            metadata={"title": doc.title},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.db.refresh(doc)
        return _to_document_public(doc)

    async def get_status(self, document_id: UUID) -> DocumentStatusResponse:
        doc = await self.repo.get_active_by_id(document_id)
        if doc is None:
            raise NotFoundError("Dokumen tidak ditemukan.")
        job = await self.repo.get_latest_ingestion_job(document_id)
        return DocumentStatusResponse(
            document_id=doc.id,
            status=doc.status,
            attempt_count=job.attempt_count if job else 0,
            max_attempts=job.max_attempts if job else 3,
            failure_code=doc.failure_code,
            failure_message=doc.failure_message,
            updated_at=doc.updated_at,
        )

    async def retry_ingestion(
        self,
        document_id: UUID,
        *,
        actor: User,
        actor_role: WorkspaceRole,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> DocumentStatusResponse:
        doc = await self.repo.get_active_by_id(document_id)
        if doc is None:
            raise NotFoundError("Dokumen tidak ditemukan.")
        if actor_role == WorkspaceRole.WORKSPACE_MEMBER and doc.uploaded_by_user_id != actor.id:
            raise ForbiddenError(
                "Member hanya dapat mengulang pemrosesan dokumen yang diunggahnya."
            )
        if doc.status != "FAILED":
            raise ConflictError(
                code="DOCUMENT_NOT_RETRYABLE",
                message="Hanya dokumen berstatus FAILED yang dapat diproses ulang.",
            )

        doc.status = "QUEUED"
        doc.failure_code = None
        doc.failure_message = None
        new_job = IngestionJob(
            workspace_id=self.workspace_id,
            document_id=doc.id,
            status="QUEUED",
        )
        self.db.add(new_job)
        await self.db.flush()
        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="DOCUMENT_RETRIED",
            resource_type="document",
            resource_id=doc.id,
            metadata={"job_id": str(new_job.id), "title": doc.title},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()

        try:
            arq_job_id = await self.enqueuer(new_job.id)
            if arq_job_id:
                new_job.arq_job_id = arq_job_id
                await self.db.commit()
        except Exception as exc:
            new_job.status = "FAILED"
            new_job.error_code = "QUEUE_UNAVAILABLE"
            new_job.error_detail_internal = sanitize_error_string(
                f"Failed to enqueue retry job: {type(exc).__name__}: {exc}",
                max_len=2000,
            )
            doc.status = "FAILED"
            doc.failure_code = "QUEUE_UNAVAILABLE"
            doc.failure_message = "Antrean pemrosesan sedang tidak tersedia. Silakan coba lagi."
            await self.db.commit()

        await self.db.refresh(doc)
        return DocumentStatusResponse(
            document_id=doc.id,
            status=doc.status,
            attempt_count=new_job.attempt_count,
            max_attempts=new_job.max_attempts,
            failure_code=doc.failure_code,
            failure_message=doc.failure_message,
            updated_at=doc.updated_at,
        )

    async def get_view_url(self, document_id: UUID) -> DocumentViewUrlResponse:
        doc = await self.repo.get_active_by_id(document_id)
        if doc is None:
            raise NotFoundError("Dokumen tidak ditemukan.")
        ttl = self.settings.presigned_url_ttl_seconds
        url = await self.storage.generate_presigned_download_url(doc.storage_key, ttl_seconds=ttl)
        return DocumentViewUrlResponse(
            url=url,
            expires_in_seconds=ttl,
            title=doc.title,
            page_count=doc.page_count,
        )

    async def get_chunk_detail(
        self,
        document_id: UUID,
        chunk_id: UUID,
    ) -> DocumentChunkDetailResponse:
        result = await self.repo.get_chunk_with_document(document_id, chunk_id)
        if result is None:
            raise NotFoundError("Potongan dokumen tidak ditemukan.")
        chunk, doc = result
        return DocumentChunkDetailResponse(
            chunk_id=chunk.id,
            document_id=doc.id,
            document_title=doc.title,
            page_start=chunk.page_start,
            page_end=chunk.page_end,
            section_path=chunk.section_path,
            article_label=chunk.article_label,
            content=chunk.content,
            bboxes=chunk.bboxes,
        )

    async def delete_document(
        self,
        document_id: UUID,
        *,
        actor: User,
        actor_role: WorkspaceRole,
        ip_address: str | None,
        request_id: str | None,
    ) -> None:
        if not can_delete_document(actor_role):
            raise ForbiddenError("Hanya Owner atau Admin workspace yang dapat menghapus dokumen.")

        doc = await self.repo.get_active_by_id(document_id)
        if doc is None:
            raise NotFoundError("Dokumen tidak ditemukan.")

        storage_key = doc.storage_key
        await self.repo.delete_document_chunks(doc.id)
        doc.deleted_at = utc_now()
        doc.chunk_count = 0

        record_audit_log(
            self.db,
            workspace_id=self.workspace_id,
            actor_user_id=actor.id,
            action="DOCUMENT_DELETED",
            resource_type="document",
            resource_id=doc.id,
            metadata={"title": doc.title, "sha256_hash": doc.sha256_hash},
            ip_address=ip_address,
            request_id=request_id,
        )
        await self.db.commit()
        await self.storage.delete_object(storage_key)
