from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.models import ConversationMessage, ConversationSession
from app.db.session import get_db

router = APIRouter(prefix="/conversations", tags=["Conversations"])

@router.get("/{session_id}")
async def read_conversation(session_id: str, db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(select(ConversationSession).where(ConversationSession.external_session_id == session_id))
        session = result.scalar_one_or_none()
        if session is None:
            raise HTTPException(status_code=404, detail="Conversa não encontrada.")
        rows = await db.execute(select(ConversationMessage).where(ConversationMessage.session_id == session.id).order_by(ConversationMessage.created_at.asc()))
        return {
            "session_id": session.external_session_id,
            "created_at": session.created_at,
            "updated_at": session.updated_at,
            "messages": [{"role": m.role, "content": m.content, "agent_name": m.agent_name, "metadata": m.message_metadata, "created_at": m.created_at} for m in rows.scalars().all()],
        }
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=503, detail="Base de dados indisponível.") from exc


@router.get("/../agents/history/{session_id}", include_in_schema=False)
async def legacy_history_alias(session_id: str, limit: int = 20, db: AsyncSession = Depends(get_db)):
    """Compatibility alias retained temporarily for the existing frontend client."""
    try:
        result = await db.execute(
            select(ConversationSession).where(ConversationSession.external_session_id == session_id)
        )
        session = result.scalar_one_or_none()
        if session is None:
            return {"session_id": session_id, "messages": []}
        rows = await db.execute(
            select(ConversationMessage)
            .where(ConversationMessage.session_id == session.id)
            .order_by(ConversationMessage.created_at.asc())
            .limit(max(1, min(limit, 100)))
        )
        return {
            "session_id": session_id,
            "messages": [
                {"role": item.role, "content": item.content, "agent_name": item.agent_name, "metadata": item.message_metadata}
                for item in rows.scalars().all()
            ],
        }
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=503, detail="Base de dados indisponível.") from exc
