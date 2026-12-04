"""Validation and processing primitives for private multimodal assets."""
import hashlib
from io import BytesIO
from pathlib import PurePosixPath

from PIL import Image
from pypdf import PdfReader

from app.core.config import settings


IMAGE_TYPES = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "image/webp": {".webp"},
}
DOCUMENT_TYPES = {
    "application/pdf": {".pdf"},
    "text/plain": {".txt"},
    "text/markdown": {".md"},
}


class MediaValidationError(ValueError):
    pass


def safe_filename(filename: str | None) -> str:
    raw = str(filename or "upload").replace("\\", "/").split("/")[-1]
    clean = "".join(char for char in raw if char.isprintable() and char not in '<>:"|?*')
    clean = clean.strip().strip(".")
    if not clean:
        clean = "upload"
    return clean[:255]


def validate_media(filename: str | None, content: bytes) -> dict:
    if not content:
        raise MediaValidationError("O ficheiro está vazio.")
    if len(content) > settings.media_max_file_bytes:
        raise MediaValidationError("O ficheiro excede o limite máximo de 15 MB.")

    safe_name = safe_filename(filename)
    suffix = PurePosixPath(safe_name.lower()).suffix
    mime_type = None
    asset_kind = None
    page_count = None
    width = height = None

    if content.startswith(b"\xff\xd8\xff"):
        mime_type, asset_kind = "image/jpeg", "image"
    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        mime_type, asset_kind = "image/png", "image"
    elif len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        mime_type, asset_kind = "image/webp", "image"
    elif content.startswith(b"%PDF-"):
        mime_type, asset_kind = "application/pdf", "document"
    elif suffix in {".txt", ".md"}:
        try:
            content.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise MediaValidationError("Documentos de texto devem estar codificados em UTF-8.") from exc
        mime_type = "text/markdown" if suffix == ".md" else "text/plain"
        asset_kind = "document"
    else:
        raise MediaValidationError("Formato não suportado. Utilize JPEG, PNG, WebP, PDF, TXT ou MD.")

    allowed_suffixes = IMAGE_TYPES.get(mime_type) or DOCUMENT_TYPES.get(mime_type)
    if suffix not in allowed_suffixes:
        raise MediaValidationError("A extensão do ficheiro não corresponde ao seu conteúdo real.")

    if asset_kind == "image":
        try:
            with Image.open(BytesIO(content)) as image:
                width, height = image.size
                if width <= 0 or height <= 0 or width * height > settings.media_max_image_pixels:
                    raise MediaValidationError("A imagem excede o limite de dimensões permitido.")
                expected_format = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}[mime_type]
                if image.format != expected_format:
                    raise MediaValidationError("O conteúdo da imagem não corresponde ao formato declarado.")
                image.verify()
        except MediaValidationError:
            raise
        except Exception as exc:
            raise MediaValidationError("A imagem está corrompida ou não é válida.") from exc

    if mime_type == "application/pdf":
        try:
            reader = PdfReader(BytesIO(content), strict=False)
            if reader.is_encrypted:
                raise MediaValidationError("PDF protegido por palavra-passe não é suportado.")
            page_count = len(reader.pages)
            if page_count < 1 or page_count > settings.media_max_pdf_pages:
                raise MediaValidationError("O PDF deve conter entre 1 e 50 páginas.")
        except MediaValidationError:
            raise
        except Exception as exc:
            raise MediaValidationError("O PDF está corrompido ou não é válido.") from exc

    return {
        "filename": safe_name,
        "mime_type": mime_type,
        "asset_kind": asset_kind,
        "size_bytes": len(content),
        "sha256": hashlib.sha256(content).hexdigest(),
        "page_count": page_count,
        "width": width,
        "height": height,
    }
