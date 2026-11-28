from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.security import COOKIE_NAME, create_access_token
from app.database.session import get_db
from app.models.tables import User
from app.schemas.dto import LoginIn, PasswordIn, ProfileIn, RegisterIn, UserOut
from app.services import auth_service
from app.services.rate_limit import enforce_auth_rate_limit
from app.services.serialize import user_out

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _client_ip(request: Request) -> str:
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _set_session(response: Response, user: User) -> None:
    settings = get_settings()
    secure = settings.cookie_secure or settings.session_samesite == "none"
    response.set_cookie(
        key=COOKIE_NAME,
        value=create_access_token(user.id),
        httponly=True,
        samesite=settings.session_samesite,
        secure=secure,
        path="/",
        max_age=settings.jwt_ttl_days * 24 * 60 * 60,
    )


@router.post("/register", response_model=UserOut)
async def register(
    data: RegisterIn,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    enforce_auth_rate_limit(_client_ip(request))
    user = await auth_service.register_user(db, data)
    _set_session(response, user)
    return user_out(user)


@router.post("/login", response_model=UserOut)
async def login(
    data: LoginIn,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    enforce_auth_rate_limit(_client_ip(request))
    user = await auth_service.authenticate(db, data)
    _set_session(response, user)
    return user_out(user)


@router.post("/logout")
async def logout(response: Response) -> dict[str, str]:
    settings = get_settings()
    secure = settings.cookie_secure or settings.session_samesite == "none"
    response.delete_cookie(
        key=COOKIE_NAME,
        path="/",
        httponly=True,
        samesite=settings.session_samesite,
        secure=secure,
    )
    return {"detail": "Signed out."}


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> UserOut:
    return user_out(user)


@router.patch("/me", response_model=UserOut)
async def update_me(
    data: ProfileIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    updated = await auth_service.update_profile(db, user, data)
    return user_out(updated)


@router.post("/password")
async def update_password(
    data: PasswordIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    await auth_service.change_password(db, user, data)
    return {"detail": "Password updated."}
