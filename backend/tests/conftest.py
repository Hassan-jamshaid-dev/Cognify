import os

os.environ["ENVIRONMENT"] = "test"

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.database.session import SessionLocal, engine
from app.main import app
from app.models.tables import User


async def purge_test_users() -> None:
    async with SessionLocal() as session:
        await session.execute(delete(User).where(User.email.ilike("%@test.example.com")))
        await session.commit()


@pytest.fixture(autouse=True)
async def clean_test_users():
    await purge_test_users()
    yield
    await purge_test_users()
    # Each test runs on its own event loop. Pooled asyncpg connections are bound to the
    # loop that opened them, so drop them before this loop closes.
    await engine.dispose()


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as http:
        yield http
