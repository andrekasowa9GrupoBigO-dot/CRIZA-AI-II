from collections.abc import AsyncIterator

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings


# Vercel runs the API as serverless functions. Require Supabase's transaction
# pooler in hosted environments; never silently fall back to localhost.
database_url = make_url(settings.database_url)
hosted_environment = settings.environment.strip().lower() in {
    "production", "preview", "staging"
}
if hosted_environment:
    if (
        database_url.drivername != "postgresql+asyncpg"
        or not database_url.host
        or not database_url.host.endswith(".pooler.supabase.com")
        or database_url.port != 6543
    ):
        raise RuntimeError(
            "Hosted CRIZA AI deployments require the Supabase Transaction Pooler "
            "URL (postgresql+asyncpg, pooler.supabase.com, port 6543)."
        )

# Supabase transaction pooling does not provide session affinity for prepared
# statements. Disable SQLAlchemy's cache and asyncpg's statement cache.
if database_url.drivername == "postgresql+asyncpg":
    database_url = database_url.update_query_dict(
        {"prepared_statement_cache_size": "0"}
    )

# Supavisor owns connection multiplexing; do not retain a second application
# pool across short-lived serverless invocations.
engine = create_async_engine(
    database_url,
    poolclass=NullPool,
    connect_args={"statement_cache_size": 0},
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncIterator[AsyncSession]:
    async with AsyncSessionLocal() as session:
        yield session
