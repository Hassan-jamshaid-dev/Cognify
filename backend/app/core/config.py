from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_ttl_days: int = 7
    cors_origins: str = "http://localhost:5173"
    cookie_secure: bool = False
    cookie_samesite: str = ""
    environment: str = "development"
    ai_provider: str = "heuristic"
    ai_api_key: str = ""
    ai_base_url: str = "https://api.openai.com/v1"
    ai_model: str = "gpt-4o-mini"
    ai_timeout_seconds: float = 40

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def session_samesite(self) -> str:
        """Cross-site (Vercel → Render) needs SameSite=None + Secure; local keeps Lax."""
        explicit = self.cookie_samesite.strip().lower()
        if explicit in {"lax", "strict", "none"}:
            return explicit
        if self.cookie_secure or self.environment.lower() == "production":
            return "none"
        return "lax"


@lru_cache
def get_settings() -> Settings:
    return Settings()
