from collections.abc import AsyncIterator

from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session

from app.core.config import settings

engine = create_async_engine(
    settings.database_url,
    connect_args={"statement_cache_size": 0},  # PgBouncer transaction-pooler compatibility.
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)
AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


@event.listens_for(Session, "after_begin")
def _apply_transaction_security_context(session, transaction, connection):
    if not session.info.get("criza_rls_enabled"):
        return

    role = session.info.get("criza_db_role", "authenticated")
    if role not in {"authenticated", "service_role"}:
        raise RuntimeError("Papel de base de dados não autorizado para CRIZA.")

    connection.exec_driver_sql(f"SET LOCAL ROLE {role}")
    user_id = session.info.get("supabase_user_id") or ""
    claims = "{}" if not user_id else (
        '{"sub":"' + user_id + '","role":"authenticated","aal":"aal1"}'
    )
    connection.execute(
        text(
            "SELECT "
            "set_config('request.jwt.claim.sub', :sub, true), "
            "set_config('request.jwt.claims', :claims, true)"
        ),
        {"sub": user_id, "claims": claims},
    )


def _configure_session_security(session: AsyncSession, role: str) -> None:
    supabase_configured = bool(settings.supabase_url and settings.supabase_anon_key)
    if not supabase_configured and settings.environment.lower() not in {"development", "test"}:
        raise RuntimeError("Supabase Auth/RLS é obrigatório fora do ambiente de desenvolvimento.")
    session.sync_session.info["criza_rls_enabled"] = supabase_configured
    session.sync_session.info["criza_db_role"] = role


async def get_db() -> AsyncIterator[AsyncSession]:
    async with AsyncSessionLocal() as session:
        _configure_session_security(session, "authenticated")
        yield session


async def get_service_db() -> AsyncIterator[AsyncSession]:
    """Elevated database session reserved for API-key protected internal jobs."""
    async with AsyncSessionLocal() as session:
        _configure_session_security(session, "service_role")
        yield session
