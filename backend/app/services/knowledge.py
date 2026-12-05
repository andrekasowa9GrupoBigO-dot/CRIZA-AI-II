from __future__ import annotations

from io import BytesIO
from typing import Any

from google.genai import types
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import KnowledgeChunk, KnowledgeDocument


class KnowledgeServiceError(RuntimeError):
    """Raised when knowledge ingestion or retrieval cannot be completed."""


def extract_text(filename: str, content: bytes) -> str:
    suffix = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    try:
        if suffix == "pdf":
            reader = PdfReader(BytesIO(content))
            text = "\n\n".join(page.extract_text() or "" for page in reader.pages)
        elif suffix in {"txt", "md"}:
            text = content.decode("utf-8-sig")
        else:
            raise KnowledgeServiceError("Formato não suportado. Envie PDF, TXT ou MD.")
    except KnowledgeServiceError:
        raise
    except Exception as exc:
        raise KnowledgeServiceError("Não foi possível extrair texto do documento.") from exc

    text = "\n".join(line.strip() for line in text.splitlines())
    if not text.strip():
        raise KnowledgeServiceError("O documento não contém texto extraível. PDFs digitalizados exigem OCR.")
    return text


def split_text(text: str, *, chunk_size: int = 1200, overlap: int = 180) -> list[str]:
    """Split text into bounded overlapping chunks while preserving reading order."""
    if chunk_size <= overlap or overlap < 0:
        raise ValueError("chunk_size deve ser maior que overlap.")
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        if end < len(text):
            boundary = text.rfind("\n", start + chunk_size // 2, end)
            if boundary > start:
                end = boundary
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


async def embed_texts(texts: list[str], *, task_type: str) -> list[list[float]]:
    if not settings.gemini_api_key:
        raise KnowledgeServiceError("GEMINI_API_KEY não está configurada.")
    if not texts:
        return []
    from google import genai

    client = genai.Client(api_key=settings.gemini_api_key)
    try:
        response = await client.aio.models.embed_content(
            model=settings.embedding_model,
            contents=texts,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=768,
            ),
        )
        vectors = [list(item.values or []) for item in (response.embeddings or [])]
        if len(vectors) != len(texts) or any(len(vector) != 768 for vector in vectors):
            raise KnowledgeServiceError("O serviço de embeddings devolveu vectores incompletos ou com dimensão diferente de 768.")
        return vectors
    except KnowledgeServiceError:
        raise
    except Exception as exc:
        raise KnowledgeServiceError("Falha ao gerar embeddings com o serviço Gemini.") from exc
    finally:
        await client.aio.aclose()


async def embed_text(text: str, *, task_type: str) -> list[float]:
    return (await embed_texts([text], task_type=task_type))[0]

async def ingest_document(
    db: AsyncSession, *, filename: str, content: bytes, category: str = "Clínica",
    title: str | None = None, agent_name: str = "global",
) -> dict[str, Any]:
    if len(content) > settings.knowledge_max_file_bytes:
        raise KnowledgeServiceError("O ficheiro excede o limite de 15 MB.")
    text = extract_text(filename, content)
    chunks = split_text(text)
    if not chunks:
        raise KnowledgeServiceError("Não foi possível dividir o documento em segmentos.")

    document = KnowledgeDocument(
        title=(title or filename.rsplit(".", 1)[0]),
        category=category,
        filename=filename,
        mime_type="application/pdf" if filename.lower().endswith(".pdf") else "text/plain",
        chunk_count=len(chunks),
        document_metadata={"embedding_model": settings.embedding_model, "embedding_dimensions": 768},
    )
    db.add(document)
    await db.flush()

    rows = []
    # Batch embeddings to reduce API overhead while keeping requests bounded.
    for batch_start in range(0, len(chunks), 32):
        batch = chunks[batch_start : batch_start + 32]
        vectors = await embed_texts(batch, task_type="RETRIEVAL_DOCUMENT")
        for offset, (chunk, vector) in enumerate(zip(batch, vectors)):
            index = batch_start + offset
            rows.append(
                KnowledgeChunk(
                    document_id=document.id,
                    chunk_index=index,
                    text=chunk,
                    embedding=vector,
                    agent_name=agent_name or "global",
                    chunk_metadata={"filename": filename, "category": category},
                )
            )
    db.add_all(rows)
    await db.commit()
    return {
        "document_id": str(document.id),
        "filename": filename,
        "source_title": document.title,
        "agent_name": agent_name or "global",
        "chunks": len(rows),
        "chunks_created": len(rows),
        "embedding_dimensions": 768,
    }


async def retrieve_knowledge(
    db: AsyncSession, query: str, *, top_k: int = 5,
    agent_name: str | None = None, min_similarity: float = 0.30,
) -> list[dict[str, Any]]:
    vector = await embed_text(query, task_type="RETRIEVAL_QUERY")
    distance = KnowledgeChunk.embedding.cosine_distance(vector)
    statement = (
        select(
            KnowledgeChunk.text,
            KnowledgeChunk.document_id,
            KnowledgeChunk.chunk_index,
            KnowledgeChunk.page,
            KnowledgeDocument.title,
            KnowledgeDocument.category,
            KnowledgeChunk.agent_name,
            distance.label("distance"),
        )
        .join(KnowledgeDocument, KnowledgeDocument.id == KnowledgeChunk.document_id)
        .where(KnowledgeChunk.embedding.is_not(None))
    )
    if agent_name:
        statement = statement.where(KnowledgeChunk.agent_name.in_([agent_name, "global"]))
    # Cosine distance is 1 - cosine similarity. Exclude weak matches instead
    # of presenting unrelated indexed material as supporting evidence.
    threshold = max(0.0, min(float(min_similarity), 1.0))
    statement = statement.where(distance <= (1.0 - threshold))
    statement = statement.order_by(distance).limit(max(1, min(top_k, 10)))
    result = await db.execute(statement)
    return [
        {
            "text": row.text,
            "document_id": str(row.document_id),
            "chunk_index": row.chunk_index,
            "page": row.page,
            "title": row.title,
            "category": row.category,
            "agent_name": row.agent_name,
            "similarity": round(1 - float(row.distance), 4),
        }
        for row in result
    ]
