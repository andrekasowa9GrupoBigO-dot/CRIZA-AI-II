from uuid import UUID

from sqlalchemy import delete, select

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import current_user
from app.core.config import settings
from app.db.session import get_db
from app.db.models import KnowledgeChunk, KnowledgeDocument, UserAccount
from app.schemas import (
    KnowledgeDeleteResponse, KnowledgeDocumentsResponse, KnowledgeSearchRequest,
    KnowledgeSearchResponse, KnowledgeUploadResponse,
)
from app.services.knowledge import KnowledgeServiceError, ingest_document, retrieve_knowledge

router = APIRouter(prefix="/knowledge", tags=["Knowledge RAG"])


@router.post("/documents", response_model=KnowledgeUploadResponse)
async def upload_knowledge_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None, max_length=300),
    category: str = Form(default="Clínica", max_length=100),
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    filename = file.filename or "documento"
    content = await file.read(settings.knowledge_max_file_bytes + 1)
    await file.close()
    try:
        return await ingest_document(
            db, filename=filename, content=content, category=category, title=title,
            owner_user_id=user.id
        )
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Falha ao processar e guardar o documento.") from exc


@router.post("/search", response_model=KnowledgeSearchResponse)
async def search_knowledge(
    payload: KnowledgeSearchRequest,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        matches = await retrieve_knowledge(db, payload.query, top_k=payload.top_k, owner_user_id=user.id)
        return {"query": payload.query, "matches": matches, "results": matches, "count": len(matches)}
    except KnowledgeServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/documents", response_model=KnowledgeDocumentsResponse)
async def list_knowledge_documents(
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await db.execute(
            select(KnowledgeDocument).where(
                (KnowledgeDocument.owner_user_id.is_(None)) |
                (KnowledgeDocument.owner_user_id == user.id)
            ).order_by(KnowledgeDocument.created_at.desc())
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


@router.delete("/documents/{doc_id}", response_model=KnowledgeDeleteResponse)
async def delete_knowledge_document(
    doc_id: UUID,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        document = await db.get(KnowledgeDocument, doc_id)
        if document is None or document.owner_user_id != user.id:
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
