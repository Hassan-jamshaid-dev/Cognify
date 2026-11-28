import logging

from pydantic import BaseModel, Field

from app.ai.engines.concept_engine import generate_concept_model
from app.ai.engines.evidence_evaluator import build_feedback
from app.ai.engines.heuristic import analyze_explanation
from app.ai.prompts.evidence import EVIDENCE_SYSTEM
from app.ai.providers.llm import ProviderError, complete_json
from app.ai.schemas import PROMPT_VERSION, AnalysisResult, ClaimResult, ConceptInput, ConceptJudgement, MisconceptionInput
from app.core.config import get_settings
from app.models.enums import EvidenceStatus

logger = logging.getLogger(__name__)


class _LLMAnalysis(BaseModel):
    claims: list[ClaimResult] = Field(default_factory=list)
    concept_evaluations: list[ConceptJudgement] = Field(default_factory=list)
    needs_follow_up: bool = False
    target_concept_key: str | None = None
    follow_up_question: str | None = None
    follow_up_reason: str | None = None


def _sanitize(raw: _LLMAnalysis, concepts: list[ConceptInput], misconceptions: list[MisconceptionInput], follow_ups_asked: int, max_follow_ups: int, already_probed: set[str]) -> AnalysisResult:
    valid = {concept.key: concept for concept in concepts}
    evaluations: list[ConceptJudgement] = []
    seen: set[str] = set()
    for item in raw.concept_evaluations:
        if item.concept_key not in valid or item.concept_key in seen:
            continue
        seen.add(item.concept_key)
        mis_key = item.misconception_key if any(mis.key == item.misconception_key for mis in misconceptions) else None
        evaluations.append(item.model_copy(update={"misconception_key": mis_key}))
    for concept in concepts:
        if concept.key not in seen:
            evaluations.append(
                ConceptJudgement(
                    concept_key=concept.key,
                    status=EvidenceStatus.uncertain,
                    reasoning=f"The analysis did not return evidence for {concept.name}, so this stays uncertain.",
                    evidence_summary="",
                )
            )
    claims = [claim for claim in raw.claims if claim.concept_key is None or claim.concept_key in valid]
    target = raw.target_concept_key if raw.target_concept_key in valid else None
    needs = bool(raw.needs_follow_up and target and follow_ups_asked < max_follow_ups and target not in already_probed)
    question = raw.follow_up_question.strip() if raw.follow_up_question else ""
    if needs and not question:
        question = valid[target].probe_question
    if needs and not question:
        needs = False
    warning = ""
    if any(item.status == EvidenceStatus.uncertain for item in evaluations):
        warning = "Some concepts did not have enough evidence for a firm classification."
    feedback = None if needs else build_feedback(evaluations, concepts, misconceptions)
    settings = get_settings()
    return AnalysisResult(
        claims=claims,
        concept_evaluations=evaluations,
        needs_follow_up=needs,
        target_concept_key=target if needs else None,
        follow_up_question=question if needs else None,
        follow_up_reason=raw.follow_up_reason if needs else None,
        feedback=feedback,
        provider="openai",
        prompt_version=PROMPT_VERSION,
        model_name=settings.ai_model,
        warning=warning,
    )


async def analyze_response(
    *,
    combined_text: str,
    latest_response: str,
    concepts: list[ConceptInput],
    misconceptions: list[MisconceptionInput],
    already_probed: set[str],
    follow_ups_asked: int,
    max_follow_ups: int,
    grade_level: str,
    original_question: str,
) -> AnalysisResult:
    settings = get_settings()
    if settings.ai_provider == "openai" and settings.ai_api_key:
        user = {
            "grade_level": grade_level,
            "original_question": original_question,
            "follow_ups_already_asked": follow_ups_asked,
            "max_follow_ups": max_follow_ups,
            "concepts_already_probed": sorted(already_probed),
            "concepts": [concept.model_dump() for concept in concepts],
            "misconceptions": [item.model_dump() for item in misconceptions],
            "full_explanation_so_far": combined_text,
            "latest_response": latest_response,
        }
        try:
            import json

            raw = await complete_json(EVIDENCE_SYSTEM, json.dumps(user), _LLMAnalysis)
            if isinstance(raw, _LLMAnalysis):
                return _sanitize(raw, concepts, misconceptions, follow_ups_asked, max_follow_ups, already_probed)
        except ProviderError:
            logger.warning("Falling back to the heuristic evidence check.")
            result = analyze_explanation(
                combined_text=combined_text,
                latest_response=latest_response,
                concepts=concepts,
                misconceptions=misconceptions,
                already_probed=already_probed,
                follow_ups_asked=follow_ups_asked,
                max_follow_ups=max_follow_ups,
            )
            result.provider = "heuristic-fallback"
            extra = "The language model was unavailable, so a rules-based evidence check was used."
            result.warning = f"{extra} {result.warning}".strip()
            return result
    return analyze_explanation(
        combined_text=combined_text,
        latest_response=latest_response,
        concepts=concepts,
        misconceptions=misconceptions,
        already_probed=already_probed,
        follow_ups_asked=follow_ups_asked,
        max_follow_ups=max_follow_ups,
    )


__all__ = ["analyze_response", "generate_concept_model"]
