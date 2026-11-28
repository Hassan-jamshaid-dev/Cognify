import re

from app.ai.engines.evidence_evaluator import build_feedback
from app.ai.engines.misconception_engine import detect_misconceptions
from app.ai.engines.probe_generator import choose_probe
from app.ai.engines.response_analyzer import extract_claims, judge_concepts
from app.ai.schemas import AnalysisResult, ConceptInput, MisconceptionInput
from app.ai.schemas import PROMPT_VERSION


def analyze_explanation(
    *,
    combined_text: str,
    latest_response: str,
    concepts: list[ConceptInput],
    misconceptions: list[MisconceptionInput],
    already_probed: set[str],
    follow_ups_asked: int,
    max_follow_ups: int,
) -> AnalysisResult:
    hits = detect_misconceptions(combined_text, misconceptions)
    linked: dict[str, tuple[str, str]] = {}
    for hit in hits:
        owners = [item.concept_key for item in misconceptions if item.key == hit.key and item.concept_key]
        if not owners:
            owners = [concept.key for concept in concepts]
        for key in owners:
            linked.setdefault(key, (hit.key, hit.matched_phrase))
    judgements = judge_concepts(combined_text, concepts, misconceptions, linked)
    claims = extract_claims(latest_response, concepts, judgements)
    concept, reason = choose_probe(judgements, concepts, already_probed, follow_ups_asked, max_follow_ups)
    warning = ""
    if any(item.status.value == "uncertain" for item in judgements):
        warning = "Some concepts did not have enough evidence for a firm classification."
    feedback = None
    if concept is None:
        feedback = build_feedback(judgements, concepts, misconceptions)
    return AnalysisResult(
        claims=claims,
        concept_evaluations=judgements,
        needs_follow_up=concept is not None,
        target_concept_key=concept.key if concept else None,
        follow_up_question=concept.probe_question if concept else None,
        follow_up_reason=reason or None,
        feedback=feedback,
        provider="heuristic",
        prompt_version=PROMPT_VERSION,
        model_name="explainback-evidence-heuristic",
        warning=warning,
    )


def grade_number(grade: str) -> int | None:
    match = re.search(r"\d+", grade or "")
    return int(match.group()) if match else None
