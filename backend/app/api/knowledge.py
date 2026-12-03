import secrets

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db
from app.schemas import KnowledgeSearchRequest
from app.services.knowledge import KnowledgeServiceError, ingest_document, retrieve_knowledge

router = APIRouter(prefix="/knowledge", tags=["Knowledge RAG"])


async def require_ingestion_key(x_knowledge_key: str | None = Header(default=None)) -> None:
    expected = settings.knowledge_ingest_api_key
    if not expected or not x_knowledge_key or not secrets.compare_digest(x_knowledge_key, expected):
        raise HTTPException(status_code=401, detail="Chave de ingestão inválida ou não configurada.")


@router.post("/documents", dependencies=[Depends(require_ingestion_key)])
async def upload_knowledge_document(
    file: UploadFile = File(...),
    category: str = Form(default="Clínica", max_length=100),
    db: AsyncSession = Depends(get_db),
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


@router.post("/search")
async def search_knowledge(
    payload: KnowledgeSearchRequest,
    db: AsyncSession = Depends(get_db),
):
    try:
        matches = await retrieve_knowledge(db, payload.query, top_k=payload.top_k)
        return {"query": payload.query, "matches": matches, "count": len(matches)}
    except KnowledgeServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
