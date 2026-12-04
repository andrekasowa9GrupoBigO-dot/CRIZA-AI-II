"""Private local/S3-compatible object storage adapter."""
import asyncio
from pathlib import Path

from app.core.config import settings


class MediaStorageError(RuntimeError):
    pass


def _backend() -> str:
    return "s3" if settings.object_storage_endpoint.strip() else "local"


def _local_path(storage_key: str) -> Path:
    root = Path(settings.media_storage_path).resolve()
    path = (root / storage_key).resolve()
    if root not in path.parents:
        raise MediaStorageError("Chave de armazenamento inválida.")
    return path


def _s3_client():
    if not settings.object_storage_access_key or not settings.object_storage_secret_key:
        raise MediaStorageError("Credenciais do armazenamento de objectos não configuradas.")
    try:
        import boto3
        from botocore.config import Config

        return boto3.client(
            "s3",
            endpoint_url=settings.object_storage_endpoint,
            aws_access_key_id=settings.object_storage_access_key,
            aws_secret_access_key=settings.object_storage_secret_key,
            region_name=settings.object_storage_region,
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                connect_timeout=5,
                read_timeout=30,
                retries={"max_attempts": 3, "mode": "standard"},
            ),
        )
    except Exception as exc:
        raise MediaStorageError("Não foi possível inicializar o armazenamento S3.") from exc


def _put_sync(storage_key: str, content: bytes, mime_type: str) -> str:
    backend = _backend()
    if backend == "s3":
        try:
            _s3_client().put_object(
                Bucket=settings.object_storage_bucket,
                Key=storage_key,
                Body=content,
                ContentType=mime_type,
            )
        except MediaStorageError:
            raise
        except Exception as exc:
            raise MediaStorageError("Falha ao guardar o objecto no armazenamento privado.") from exc
    else:
        path = _local_path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            with path.open("xb") as handle:
                handle.write(content)
        except Exception as exc:
            raise MediaStorageError("Falha ao guardar o ficheiro no armazenamento privado local.") from exc
    return backend


def _get_sync(storage_key: str, backend: str) -> bytes:
    try:
        if backend == "s3":
            response = _s3_client().get_object(Bucket=settings.object_storage_bucket, Key=storage_key)
            content = response["Body"].read(settings.media_max_file_bytes + 1)
        else:
            path = _local_path(storage_key)
            with path.open("rb") as handle:
                content = handle.read(settings.media_max_file_bytes + 1)
        if len(content) > settings.media_max_file_bytes:
            raise MediaStorageError("O ficheiro excede o limite de tamanho configurado.")
        return content
    except MediaStorageError:
        raise
    except Exception as exc:
        raise MediaStorageError("Ficheiro privado não encontrado ou indisponível.") from exc


def _delete_sync(storage_key: str, backend: str) -> None:
    try:
        if backend == "s3":
            _s3_client().delete_object(Bucket=settings.object_storage_bucket, Key=storage_key)
        else:
            _local_path(storage_key).unlink(missing_ok=True)
    except MediaStorageError:
        raise
    except Exception as exc:
        raise MediaStorageError("Não foi possível eliminar o ficheiro privado.") from exc


async def store_object(storage_key: str, content: bytes, mime_type: str) -> str:
    return await asyncio.to_thread(_put_sync, storage_key, content, mime_type)


async def read_object(storage_key: str, backend: str) -> bytes:
    return await asyncio.to_thread(_get_sync, storage_key, backend)


async def delete_object(storage_key: str, backend: str) -> None:
    await asyncio.to_thread(_delete_sync, storage_key, backend)
