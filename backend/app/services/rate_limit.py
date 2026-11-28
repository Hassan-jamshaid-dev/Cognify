import time
from collections import defaultdict

from app.core.config import get_settings
from app.core.errors import AppError

WINDOW_SECONDS = 10 * 60
LIMIT = 20
_hits: dict[str, list[float]] = defaultdict(list)


def enforce_auth_rate_limit(ip: str) -> None:
    if get_settings().environment == "test":
        return
    now = time.monotonic()
    recent = [stamp for stamp in _hits.get(ip, []) if now - stamp < WINDOW_SECONDS]
    if len(recent) >= LIMIT:
        _hits[ip] = recent
        raise AppError(429, "Too many attempts. Please wait a few minutes and try again.")
    recent.append(now)
    _hits[ip] = recent
