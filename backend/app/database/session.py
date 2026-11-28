from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings

_raw_url = get_settings().database_url
_base_url = _raw_url.split("?", 1)[0]
if _base_url.startswith("postgres://"):
    _base_url = "postgresql://" + _base_url[len("postgres://") :]
if _base_url.startswith("postgresql+asyncpg://"):
    ASYNC_DATABASE_URL = _base_url
elif _base_url.startswith("postgresql+psycopg://"):
    ASYNC_DATABASE_URL = "postgresql+asyncpg://" + _base_url[len("postgresql+psycopg://") :]
elif _base_url.startswith("postgresql://"):
    ASYNC_DATABASE_URL = "postgresql+asyncpg://" + _base_url[len("postgresql://") :]
else:
    ASYNC_DATABASE_URL = _base_url

engine = create_async_engine(
    ASYNC_DATABASE_URL,
    pool_pre_ping=True,
    connect_args={"ssl": "require"},
)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


def sync_database_url() -> str:
    base = ASYNC_DATABASE_URL.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
    return f"{base}?sslmode=require"


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        session.expire_on_flush = False
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
