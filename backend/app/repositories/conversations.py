from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from app.db.models import ConversationMessage, ConversationSession

async def save_exchange(db: AsyncSession, *, user_id: UUID, external_session_id: str, user_query: str, assistant_response: str, agents_used: list[str]) -> ConversationSession:
    result = await db.execute(
        select(ConversationSession)
        .where(
            ConversationSession.user_id == user_id,
            ConversationSession.external_session_id == external_session_id,
        )
        .with_for_update()
    )
    session = result.scalar_one_or_none()
    if session is None:
        session = ConversationSession(user_id=user_id, external_session_id=external_session_id)
        db.add(session)
        await db.flush()
    else:
        session.updated_at = func.now()
    db.add_all([
        ConversationMessage(role="user", content=user_query, session_id=session.id),
        ConversationMessage(role="assistant", content=assistant_response, session_id=session.id, message_metadata={"agents_used": agents_used}),
    ])
    await db.commit()
    await db.refresh(session)
    return session
