from collections.abc import AsyncIterator

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings


# Vercel runs the API as serverless functions. Supabase's transaction pooler
# owns connection multiplexing, so the application must not retain its own
# pool of server connections between invocations.
database_url = make_url(settings.database_url)
if database_url.drivername == "postgresql+asyncpg":
    # Supabase transaction pooling does not provide session affinity for
    # prepared statements. Disable both SQLAlchemy's and asyncpg's caches.
    database_url = database_url.update_query_dict(
        {"prepared_statement_cache_size": "0"}
    )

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
