import uuid

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.security import COOKIE_NAME, decode_access_token
from app.database.session import get_db
from app.models.enums import UserRole
from app.models.tables import User


async def get_current_user(request: Request, db: AsyncSession = Depends(get_db)) -> User:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        header = request.headers.get("authorization", "")
        if header.lower().startswith("bearer "):
            token = header[7:].strip()
    if not token:
        raise AppError(401, "Sign in to continue.")
    user_id = decode_access_token(token)
    user = await db.get(User, user_id)
    if user is None:
        raise AppError(401, "Sign in to continue.")
    return user


async def require_teacher(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.teacher:
        raise AppError(403, "This action is only available to teachers.")
    return user


async def require_student(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.student:
        raise AppError(403, "This action is only available to students.")
    return user


async def get_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(select(User).where(User.email == email.lower()))
    return result.scalar_one_or_none()


def parse_uuid(value: str, label: str = "Record") -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise AppError(404, f"{label} not found.") from exc
