from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.models import ConversationMessage, ConversationSession, UserAccount
from app.api.auth import current_user
from app.db.session import get_db
from app.schemas import ConversationResponse

router = APIRouter(prefix="/conversations", tags=["Conversations"])


@router.get("/{session_id}", response_model=ConversationResponse)
async def read_conversation(session_id: str, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(select(ConversationSession).where(ConversationSession.external_session_id == session_id, ConversationSession.user_id == user.id))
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
