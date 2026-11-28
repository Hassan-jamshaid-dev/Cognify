from app.ai.engines.concept_engine import draft_concept_model
from app.ai.engines.heuristic import analyze_explanation
from app.ai.schemas import ConceptInput, MisconceptionInput
from app.demo_content import (
    AVERY_INITIAL,
    CASEY,
    JORDAN,
    NEWTON_INSTRUCTIONS,
    NEWTON_OBJECTIVES,
    QUINN,
    RILEY_FOLLOW_UP,
    RILEY_INITIAL,
    SAM_FOLLOW_UP,
    SAM_INITIAL,
)
from app.models.enums import EvidenceStatus


def _bundle():
    draft = draft_concept_model("Newton's First Law", NEWTON_OBJECTIVES, NEWTON_INSTRUCTIONS)
    concepts = [
        ConceptInput(
            key=item.key,
            name=item.name,
            description=item.description,
            expected_explanation=item.expected_explanation,
            strong_indicators=list(item.strong_indicators),
            partial_indicators=list(item.partial_indicators),
            probe_question=item.probe_question,
            probe_reason=item.probe_reason,
        )
        for item in draft.concepts
    ]
    misconceptions = [
        MisconceptionInput(
            key=item.key,
            concept_key=item.concept_key,
            name=item.name,
            description=item.description,
            indicators=list(item.indicators),
            intervention=item.intervention,
        )
        for item in draft.misconceptions
    ]
    return concepts, misconceptions


def _run(text: str, *, follow_ups: int = 0, probed: set[str] | None = None, latest: str | None = None):
    concepts, misconceptions = _bundle()
    return analyze_explanation(
        combined_text=text,
        latest_response=latest or text,
        concepts=concepts,
        misconceptions=misconceptions,
        already_probed=probed or set(),
        follow_ups_asked=follow_ups,
        max_follow_ups=1,
    )


def _statuses(result) -> dict[str, EvidenceStatus]:
    return {item.concept_key: item.status for item in result.concept_evaluations}


def test_full_explanation_does_not_need_a_follow_up():
    for text in (JORDAN, QUINN, CASEY):
        result = _run(text)
        assert result.needs_follow_up is False
        assert set(_statuses(result).values()) == {EvidenceStatus.demonstrated}


def test_sam_first_answer_targets_external_forces():
    result = _run(SAM_INITIAL)
    assert result.needs_follow_up is True
    assert result.target_concept_key == "external-forces"
    assert result.follow_up_question
    assert "seatbelt" in result.follow_up_question.lower()
    assert _statuses(result)["inertia"] == EvidenceStatus.demonstrated


def test_sam_follow_up_completes_with_external_forces_still_open():
    combined = f"{SAM_INITIAL} {SAM_FOLLOW_UP}"
    result = _run(combined, follow_ups=1, probed={"external-forces"}, latest=SAM_FOLLOW_UP)
    assert result.needs_follow_up is False
    statuses = _statuses(result)
    assert statuses["inertia"] == EvidenceStatus.demonstrated
    assert statuses["external-forces"] in {EvidenceStatus.incomplete, EvidenceStatus.uncertain}


def test_vague_answer_is_uncertain():
    result = _run(AVERY_INITIAL)
    assert all(item.status == EvidenceStatus.uncertain for item in result.concept_evaluations)


def test_misconception_text_is_classified_misconception():
    result = _run(RILEY_INITIAL)
    assert _statuses(result)["force-and-motion"] == EvidenceStatus.misconception
    combined = f"{RILEY_INITIAL} {RILEY_FOLLOW_UP}"
    later = _run(combined, follow_ups=1, probed={"external-forces"}, latest=RILEY_FOLLOW_UP)
    assert later.needs_follow_up is False
    assert _statuses(later)["force-and-motion"] == EvidenceStatus.misconception
