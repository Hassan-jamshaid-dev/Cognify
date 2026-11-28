import json
import logging

import httpx
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class ProviderError(Exception):
    pass


async def complete_json(system: str, user: str, model_cls: type[BaseModel]) -> BaseModel:
    settings = get_settings()
    if not settings.ai_api_key:
        raise ProviderError("No AI API key is configured.")
    payload = {
        "model": settings.ai_model,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }
    url = settings.ai_base_url.rstrip("/") + "/chat/completions"
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(
                url,
                headers={"Authorization": f"Bearer {settings.ai_api_key}"},
                json=payload,
            )
            response.raise_for_status()
            body = response.json()
            content = body["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            return model_cls.model_validate(parsed)
    except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError, ValidationError, TypeError) as exc:
        logger.warning("Language model request failed: %s", exc.__class__.__name__)
        raise ProviderError("The language model did not return usable structured output.") from exc
