import secrets
from uuid import UUID

from sqlalchemy import delete, func, select

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db, get_service_db
from app.api.auth import current_user
from app.db.models import KnowledgeChunk, KnowledgeDocument
from app.schemas import (
    KnowledgeDeleteResponse, KnowledgeDocumentsResponse, KnowledgeSearchRequest,
    KnowledgeSearchResponse, KnowledgeUploadResponse,
)
from app.services.knowledge import KnowledgeServiceError, ingest_document, retrieve_knowledge

router = APIRouter(prefix="/knowledge", tags=["Knowledge RAG"])


async def require_ingestion_key(x_knowledge_key: str | None = Header(default=None)) -> None:
    expected = settings.knowledge_ingest_api_key
    if not expected or not x_knowledge_key or not secrets.compare_digest(x_knowledge_key, expected):
        raise HTTPException(status_code=401, detail="Chave de ingestão inválida ou não configurada.")


@router.post("/documents", dependencies=[Depends(require_ingestion_key)], response_model=KnowledgeUploadResponse)
async def upload_knowledge_document(
    file: UploadFile = File(...),
    category: str = Form(default="Clínica", max_length=100),
    db: AsyncSession = Depends(get_service_db),
):
    filename = file.filename or "documento"
    content = await file.read(settings.knowledge_max_file_bytes + 1)
    await file.close()
    try:
        return await ingest_document(db, filename=filename, content=content, category=category)
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Falha ao processar e guardar o documento.") from exc


@router.post("/search", response_model=KnowledgeSearchResponse)
async def search_knowledge(
    payload: KnowledgeSearchRequest,
    db: AsyncSession = Depends(get_db),
):
    try:
        matches = await retrieve_knowledge(db, payload.query, top_k=payload.top_k)
        return {"query": payload.query, "matches": matches, "results": matches, "count": len(matches)}
    except KnowledgeServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/documents", response_model=KnowledgeDocumentsResponse)
async def list_knowledge_documents(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(KnowledgeDocument).order_by(KnowledgeDocument.created_at.desc())
        )
        documents = result.scalars().all()
        return {
            "documents": [
                {
                    "id": str(item.id),
                    "document_id": str(item.id),
                    "title": item.title,
                    "filename": item.filename,
                    "category": item.category,
                    "chunk_count": item.chunk_count,
                    "created_at": item.created_at,
                    "updated_at": item.updated_at,
                }
                for item in documents
            ]
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Não foi possível listar os documentos.") from exc


@router.delete("/documents/{doc_id}", response_model=KnowledgeDeleteResponse, dependencies=[Depends(require_ingestion_key)])
async def delete_knowledge_document(doc_id: UUID, db: AsyncSession = Depends(get_service_db)):
    try:
        document = await db.get(KnowledgeDocument, doc_id)
        if document is None:
            raise HTTPException(status_code=404, detail="Documento não encontrado.")
        await db.execute(delete(KnowledgeChunk).where(KnowledgeChunk.document_id == doc_id))
        await db.delete(document)
        await db.commit()
        return {"status": "deleted", "doc_id": str(doc_id)}
    except HTTPException:
        raise
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível remover o documento.") from exc


# Compatibility API used by the current Library interface.
# All ingestion and mutation operations require a valid Supabase session.
training_router = APIRouter(prefix="/training", tags=["RAG Training"])


@training_router.post("/ingest-pdf")
async def training_ingest_pdf(
    file: UploadFile = File(...),
    agent_name: str = Form(default="global"),
    source_title: str = Form(default=""),
    _user=Depends(current_user),
    db: AsyncSession = Depends(get_service_db),
):
    filename = file.filename or "documento.pdf"
    content = await file.read(settings.knowledge_max_file_bytes + 1)
    await file.close()
    try:
        result = await ingest_document(
            db, filename=filename, content=content,
            category=agent_name or "global",
            title=source_title.strip() or filename.rsplit(".", 1)[0],
            agent_name=agent_name or "global",
        )
        return {
            "source_title": result["source_title"],
            "agent_name": result["agent_name"],
            "chunks": result["chunks"],
            "document_id": result["document_id"],
        }
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Falha ao processar e indexar o PDF.") from exc


@training_router.post("/ingest-text")
async def training_ingest_text(
    payload: dict,
    _user=Depends(current_user),
    db: AsyncSession = Depends(get_service_db),
):
    source_title = str(payload.get("source_title") or "").strip()
    content = str(payload.get("content") or "")
    agent_name = str(payload.get("agent_name") or "global")
    if not source_title or not content.strip():
        raise HTTPException(status_code=422, detail="Título e conteúdo são obrigatórios.")
    filename = source_title if source_title.lower().endswith((".txt", ".md")) else f"{source_title}.txt"
    try:
        result = await ingest_document(
            db, filename=filename, content=content.encode("utf-8"),
            category=agent_name, title=source_title, agent_name=agent_name,
        )
        return {
            "source_title": result["source_title"],
            "agent_name": result["agent_name"],
            "chunks": result["chunks"],
            "document_id": result["document_id"],
        }
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Falha ao processar e indexar o texto.") from exc


@training_router.get("/documents")
async def training_list_documents(
    _user=Depends(current_user),
    db: AsyncSession = Depends(get_service_db),
):
    try:
        result = await db.execute(select(KnowledgeDocument).order_by(KnowledgeDocument.created_at.desc()))
        documents = result.scalars().all()
        items = []
        for document in documents:
            chunk_result = await db.execute(
                select(KnowledgeChunk.text)
                .where(KnowledgeChunk.document_id == document.id)
                .order_by(KnowledgeChunk.chunk_index.asc())
            )
            chunks = list(chunk_result.scalars().all())
            items.append({
                "id": str(document.id),
                "source_title": document.title,
                "agent_name": document.category or "global",
                "preview": chunks[0][:500] if chunks else "",
                "chunks": chunks,
                "chunk_count": document.chunk_count,
                "created_at": document.created_at,
            })
        return {"documents": items}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Não foi possível listar os documentos da biblioteca.") from exc


@training_router.delete("/documents")
async def training_delete_document(
    source_title: str,
    agent_name: str = "global",
    _user=Depends(current_user),
    db: AsyncSession = Depends(get_service_db),
):
    try:
        result = await db.execute(
            select(KnowledgeDocument).where(
                KnowledgeDocument.title == source_title,
                KnowledgeDocument.category == agent_name,
            )
        )
        document = result.scalar_one_or_none()
        if document is None:
            raise HTTPException(status_code=404, detail="Documento não encontrado.")
        await db.execute(delete(KnowledgeChunk).where(KnowledgeChunk.document_id == document.id))
        await db.delete(document)
        await db.commit()
        return {"status": "deleted", "source_title": source_title, "agent_name": agent_name}
    except HTTPException:
        raise
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível remover o documento.") from exc


@training_router.get("/stats")
async def training_stats(
    _user=Depends(current_user),
    db: AsyncSession = Depends(get_service_db),
):
    document_rows = await db.execute(
        select(KnowledgeDocument.category, func.count(KnowledgeDocument.id))
        .group_by(KnowledgeDocument.category)
    )
    chunk_rows = await db.execute(
        select(KnowledgeChunk.agent_name, func.count(KnowledgeChunk.id))
        .group_by(KnowledgeChunk.agent_name)
    )

    by_agent: dict[str, dict[str, int]] = {}
    for agent_name, count in document_rows:
        key = str(agent_name or "global")
        by_agent.setdefault(key, {"documents": 0, "chunks": 0, "validated_feedback": 0})
        by_agent[key]["documents"] = int(count or 0)
    for agent_name, count in chunk_rows:
        key = str(agent_name or "global")
        by_agent.setdefault(key, {"documents": 0, "chunks": 0, "validated_feedback": 0})
        by_agent[key]["chunks"] = int(count or 0)

    global_data = by_agent.setdefault(
        "global", {"documents": 0, "chunks": 0, "validated_feedback": 0}
    )
    return {
        "documents": sum(item["documents"] for item in by_agent.values()),
        "chunks": sum(item["chunks"] for item in by_agent.values()),
        "by_agent": by_agent,
        "storage_backend": "postgres",
    }
