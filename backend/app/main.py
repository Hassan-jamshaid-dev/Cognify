from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import assessments, auth, classrooms, health, insights, student, submissions
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import COOKIE_NAME, CSRF_HEADER, CSRF_VALUE

UNSAFE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Cognify", redirect_slashes=False)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def require_cookie_csrf(request: Request, call_next):
        # Cookie sessions are vulnerable to CSRF when SameSite=None. Require a
        # custom header on mutating requests that already carry the session cookie.
        # Bearer-only clients (tests, tooling) skip this path when no cookie is set.
        if request.method in UNSAFE_METHODS and request.cookies.get(COOKIE_NAME):
            if request.headers.get(CSRF_HEADER, "").lower() != CSRF_VALUE:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Missing request verification header."},
                )
        return await call_next(request)

    @app.exception_handler(AppError)
    async def handle_app_error(_request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(classrooms.router)
    app.include_router(assessments.router)
    app.include_router(student.router)
    app.include_router(submissions.router)
    app.include_router(insights.router)
    return app


app = create_app()
