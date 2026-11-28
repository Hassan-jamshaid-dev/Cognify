from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_user_by_email
from app.core.errors import AppError
from app.core.security import hash_password, verify_password
from app.models.tables import User
from app.schemas.dto import LoginIn, PasswordIn, ProfileIn, RegisterIn

_BCRYPT_MAX_BYTES = 72


def _check_password_length(password: str) -> None:
    if len(password.encode("utf-8")) > _BCRYPT_MAX_BYTES:
        raise AppError(422, "Use a password of at most 72 characters.")


async def register_user(db: AsyncSession, data: RegisterIn, *, is_demo: bool = False) -> User:
    email = data.email.strip().lower()
    full_name = data.full_name.strip()
    if len(full_name) < 2:
        raise AppError(422, "Enter your full name.")
    _check_password_length(data.password)
    if await get_user_by_email(db, email) is not None:
        raise AppError(409, "An account with that email already exists.")
    user = User(
        email=email,
        password_hash=await hash_password(data.password),
        full_name=full_name,
        role=data.role,
        is_demo=is_demo,
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as exc:
        raise AppError(409, "An account with that email already exists.") from exc
    return user


async def authenticate(db: AsyncSession, data: LoginIn) -> User:
    email = data.email.strip().lower()
    user = await get_user_by_email(db, email)
    if user is None or not await verify_password(data.password, user.password_hash):
        raise AppError(401, "Email or password is incorrect.")
    return user


async def update_profile(db: AsyncSession, user: User, data: ProfileIn) -> User:
    full_name = data.full_name.strip()
    if len(full_name) < 2:
        raise AppError(422, "Enter your full name.")
    user.full_name = full_name
    await db.flush()
    return user


async def change_password(db: AsyncSession, user: User, data: PasswordIn) -> None:
    if not await verify_password(data.current_password, user.password_hash):
        raise AppError(400, "Current password is incorrect.")
    _check_password_length(data.new_password)
    user.password_hash = await hash_password(data.new_password)
    await db.flush()
