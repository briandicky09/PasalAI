import asyncio
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol
from uuid import UUID

import boto3
from botocore.client import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import Settings, get_settings

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client


@dataclass(slots=True)
class StorageHealthStatus:
    connected: bool
    bucket_accessible: bool
    detail: str | None = None


class BaseStorageService(Protocol):
    """Kontrak penyimpanan objek privat untuk biner PDF."""

    async def check_health(self) -> StorageHealthStatus: ...

    async def upload_bytes(
        self,
        storage_key: str,
        data: bytes,
        content_type: str = "application/pdf",
    ) -> None: ...

    async def download_bytes(self, storage_key: str) -> bytes: ...

    async def delete_object(self, storage_key: str) -> None: ...

    async def generate_presigned_download_url(
        self,
        storage_key: str,
        ttl_seconds: int | None = None,
    ) -> str: ...

    async def generate_presigned_upload_url(
        self,
        storage_key: str,
        *,
        content_type: str = "application/pdf",
        ttl_seconds: int = 300,
    ) -> str: ...


class StorageService:
    """Layanan private object storage (MinIO/S3-compatible) untuk file PDF terisolasi."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    @staticmethod
    def build_workspace_document_key(
        workspace_id: UUID,
        document_id: UUID,
        sha256_hash: str,
        extension: str = ".pdf",
    ) -> str:
        ext = extension if extension.startswith(".") else f".{extension}"
        return f"workspaces/{workspace_id}/documents/{document_id}/{sha256_hash}{ext}"

    @staticmethod
    def build_demo_document_key(
        workspace_id: UUID,
        document_id: UUID,
        sha256_hash: str,
        extension: str = ".pdf",
    ) -> str:
        ext = extension if extension.startswith(".") else f".{extension}"
        return f"demo/workspaces/{workspace_id}/documents/{document_id}/{sha256_hash}{ext}"

    def _create_client(self, *, use_public_endpoint: bool = False) -> "S3Client":
        endpoint_url = (
            self._settings.s3_public_endpoint_url
            if use_public_endpoint
            else self._settings.s3_endpoint_url
        )
        return boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            aws_access_key_id=self._settings.s3_access_key,
            aws_secret_access_key=self._settings.s3_secret_key,
            region_name=self._settings.s3_region,
            use_ssl=self._settings.s3_use_ssl,
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        )

    def _head_bucket_sync(self) -> None:
        client = self._create_client()
        client.head_bucket(Bucket=self._settings.s3_bucket_name)

    async def check_health(self) -> StorageHealthStatus:
        if not self._settings.s3_access_key or not self._settings.s3_secret_key:
            return StorageHealthStatus(
                connected=False,
                bucket_accessible=False,
                detail=(
                    "Kredensial object storage (S3_ACCESS_KEY/S3_SECRET_KEY) belum dikonfigurasi."
                ),
            )
        try:
            await asyncio.to_thread(self._head_bucket_sync)
            return StorageHealthStatus(connected=True, bucket_accessible=True, detail="ok")
        except (BotoCoreError, ClientError, OSError) as exc:
            return StorageHealthStatus(
                connected=False,
                bucket_accessible=False,
                detail=f"Object storage tidak terjangkau: {type(exc).__name__}",
            )

    def _upload_bytes_sync(self, storage_key: str, data: bytes, content_type: str) -> None:
        client = self._create_client()
        client.put_object(
            Bucket=self._settings.s3_bucket_name,
            Key=storage_key,
            Body=data,
            ContentType=content_type,
        )

    async def upload_bytes(
        self,
        storage_key: str,
        data: bytes,
        content_type: str = "application/pdf",
    ) -> None:
        await asyncio.to_thread(self._upload_bytes_sync, storage_key, data, content_type)

    def _download_bytes_sync(self, storage_key: str) -> bytes:
        client = self._create_client()
        resp = client.get_object(Bucket=self._settings.s3_bucket_name, Key=storage_key)
        return resp["Body"].read()

    async def download_bytes(self, storage_key: str) -> bytes:
        return await asyncio.to_thread(self._download_bytes_sync, storage_key)

    def _delete_object_sync(self, storage_key: str) -> None:
        client = self._create_client()
        client.delete_object(Bucket=self._settings.s3_bucket_name, Key=storage_key)

    async def delete_object(self, storage_key: str) -> None:
        await asyncio.to_thread(self._delete_object_sync, storage_key)

    def _generate_presigned_get_sync(self, storage_key: str, ttl_seconds: int) -> str:
        client = self._create_client(use_public_endpoint=True)
        lowered = storage_key.lower()
        if lowered.endswith(".docx"):
            content_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            disposition = "attachment"
        elif lowered.endswith(".xlsx"):
            content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disposition = "attachment"
        elif lowered.endswith(".txt"):
            content_type = "text/plain; charset=utf-8"
            disposition = "attachment"
        else:
            content_type = "application/pdf"
            disposition = "inline"
        return client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self._settings.s3_bucket_name,
                "Key": storage_key,
                "ResponseContentDisposition": disposition,
                "ResponseContentType": content_type,
            },
            ExpiresIn=ttl_seconds,
        )

    async def generate_presigned_download_url(
        self,
        storage_key: str,
        ttl_seconds: int | None = None,
    ) -> str:
        ttl = ttl_seconds or self._settings.presigned_url_ttl_seconds
        return await asyncio.to_thread(self._generate_presigned_get_sync, storage_key, ttl)

    def _generate_presigned_put_sync(
        self,
        storage_key: str,
        content_type: str,
        ttl_seconds: int,
    ) -> str:
        client = self._create_client(use_public_endpoint=True)
        return client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": self._settings.s3_bucket_name,
                "Key": storage_key,
                "ContentType": content_type,
            },
            ExpiresIn=ttl_seconds,
        )

    async def generate_presigned_upload_url(
        self,
        storage_key: str,
        *,
        content_type: str = "application/pdf",
        ttl_seconds: int = 300,
    ) -> str:
        return await asyncio.to_thread(
            self._generate_presigned_put_sync,
            storage_key,
            content_type,
            ttl_seconds,
        )
