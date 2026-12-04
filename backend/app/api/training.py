"""Authenticated training, RAG ingestion and agent feedback endpoints."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import current_user
from app.core.config import settings
from app.db.models import (
    AgentFeedback, ConversationSession, KnowledgeChunk, KnowledgeDocument, UserAccount,
)
from app.db.session import get_db
from app.services.knowledge import KnowledgeServiceError, ingest_document


router = APIRouter(prefix="/training", tags=["Agent Training"])


class TextIngestionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    agent_name: str = Field(default="global", min_length=1, max_length=100)
    source_title: str = Field(min_length=1, max_length=300)
    content: str = Field(min_length=1, max_length=200000)


class AgentFeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    session_id: str = Field(default="default", max_length=255)
    agent_name: str = Field(default="global", min_length=1, max_length=100)
    user_query: str = Field(min_length=1, max_length=20000)
    agent_response: str = Field(min_length=1, max_length=40000)
    rating: int = Field(ge=-1, le=1)
    corrected_response: str | None = Field(default=None, max_length=40000)

    @field_validator("rating")
    @classmethod
    def validate_rating(cls, value):
        if value not in (-1, 1):
            raise ValueError("A classificação deve ser -1 ou 1.")
        return value


def _document_scope(user: UserAccount):
    return or_(KnowledgeDocument.owner_user_id.is_(None), KnowledgeDocument.owner_user_id == user.id)


@router.get("/stats")
async def training_stats(
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    document_count = await db.scalar(
        select(func.count(KnowledgeDocument.id)).where(_document_scope(user))
    )
    chunk_count = await db.scalar(
        select(func.count(KnowledgeChunk.id))
        .join(KnowledgeDocument, KnowledgeDocument.id == KnowledgeChunk.document_id)
        .where(_document_scope(user))
    )
    feedback_count = await db.scalar(
        select(func.count(AgentFeedback.id)).where(AgentFeedback.owner_user_id == user.id)
    )
    return {
        "documents": int(document_count or 0),
        "chunks": int(chunk_count or 0),
        "feedback": int(feedback_count or 0),
    }


@router.post("/ingest-text", status_code=201)
async def ingest_text(
    payload: TextIngestionRequest,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    filename = f"{payload.source_title.strip()}.txt"
    try:
        result = await ingest_document(
            db,
            filename=filename,
            title=payload.source_title,
            content=payload.content.encode("utf-8"),
            category="Formação",
            owner_user_id=user.id,
            agent_name=payload.agent_name,
        )
        return {**result, "agent_name": payload.agent_name}
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível indexar o texto.") from exc


@router.post("/ingest-pdf", status_code=201)
async def ingest_pdf(
    file: UploadFile = File(...),
    agent_name: str = Form(default="global", max_length=100),
    source_title: str | None = Form(default=None, max_length=300),
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    filename = file.filename or "documento.pdf"
    content = await file.read(settings.knowledge_max_file_bytes + 1)
    await file.close()
    try:
        result = await ingest_document(
            db,
            filename=filename,
            title=source_title,
            content=content,
            category="Formação",
            owner_user_id=user.id,
            agent_name=agent_name,
        )
        return {**result, "agent_name": agent_name}
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível indexar o PDF.") from exc


@router.get("/documents")
async def list_training_documents(
    agent_name: str | None = Query(default=None, max_length=100),
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    statement = select(KnowledgeDocument).where(_document_scope(user))
    if agent_name:
        statement = statement.where(
            KnowledgeDocument.id.in_(
                select(KnowledgeChunk.document_id).where(KnowledgeChunk.agent_name == agent_name)
            )
        )
    result = await db.execute(statement.order_by(KnowledgeDocument.created_at.desc()))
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
            for item in result.scalars().all()
        ]
    }


@router.delete("/documents")
async def delete_training_document(
    source_title: str = Query(min_length=1, max_length=300),
    agent_name: str | None = Query(default=None, max_length=100),
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    statement = select(KnowledgeDocument).where(
        KnowledgeDocument.owner_user_id == user.id,
        KnowledgeDocument.title == source_title,
    )
    if agent_name:
        statement = statement.where(
            KnowledgeDocument.id.in_(
                select(KnowledgeChunk.document_id).where(KnowledgeChunk.agent_name == agent_name)
            )
        )
    result = await db.execute(statement)
    documents = result.scalars().all()
    if not documents:
        raise HTTPException(status_code=404, detail="Documento de formação não encontrado.")
    ids = [item.id for item in documents]
    await db.execute(delete(KnowledgeChunk).where(KnowledgeChunk.document_id.in_(ids)))
    for item in documents:
        await db.delete(item)
    await db.commit()
    return {"status": "deleted", "removed": len(ids), "source_title": source_title}


@router.post("/feedback", status_code=201)
async def submit_agent_feedback(
    payload: AgentFeedbackRequest,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.rating not in (-1, 1):
        raise HTTPException(status_code=422, detail="A classificação deve ser -1 ou 1.")
    session_id: UUID | None = None
    if payload.session_id and payload.session_id != "default":
        result = await db.execute(
            select(ConversationSession).where(
                ConversationSession.external_session_id == payload.session_id,
                ConversationSession.user_id == user.id,
            )
        )
        session = result.scalar_one_or_none()
        if session is None:
            raise HTTPException(status_code=404, detail="Sessão de conversa não encontrada.")
        session_id = session.id
    feedback = AgentFeedback(
        session_id=session_id,
        owner_user_id=user.id,
        agent_name=payload.agent_name,
        user_query=payload.user_query,
        agent_response=payload.agent_response,
        corrected_response=payload.corrected_response,
        rating=payload.rating,
    )
    db.add(feedback)
    await db.commit()
    return {"ok": True, "feedback_id": str(feedback.id)}
