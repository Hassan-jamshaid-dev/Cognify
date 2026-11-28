import re

from app.ai.schemas import (
    ClaimResult,
    ConceptInput,
    ConceptJudgement,
    MisconceptionInput,
)
from app.ai.text import evidence_sentence, first_match, sentences
from app.models.enums import ClaimClassification, EvidenceStatus


def judge_concepts(
    text: str,
    concepts: list[ConceptInput],
    misconceptions: list[MisconceptionInput],
    matched_misconceptions: dict[str, tuple[str, str]],
) -> list[ConceptJudgement]:
    """matched_misconceptions maps concept_key to (misconception_key, matched phrase)."""
    judgements: list[ConceptJudgement] = []
    for concept in concepts:
        strong = first_match(text, concept.strong_indicators)
        partial = first_match(text, concept.partial_indicators)
        mis = matched_misconceptions.get(concept.key)
        if strong and mis:
            status = EvidenceStatus.incomplete
            phrase = strong
            reasoning = (
                f"Some of the explanation supports {concept.name} (\"{strong}\"), and some of it fits "
                f"a different idea ({mis[0].replace('-', ' ')})."
            )
        elif strong:
            status = EvidenceStatus.demonstrated
            phrase = strong
            reasoning = f"The explanation shows {concept.name}. Supporting wording: \"{strong}\"."
        elif mis:
            status = EvidenceStatus.misconception
            phrase = mis[1]
            reasoning = f"The explanation fits a conflicting idea about {concept.name}. Matched wording: \"{phrase}\"."
        elif partial:
            status = EvidenceStatus.incomplete
            phrase = partial
            reasoning = f"The explanation is near {concept.name} (\"{partial}\") but does not yet connect the full idea."
        else:
            status = EvidenceStatus.uncertain
            phrase = None
            reasoning = f"There is not enough evidence in the explanation to classify {concept.name}."
        summary = evidence_sentence(text, phrase) if phrase else ""
        judgements.append(
            ConceptJudgement(
                concept_key=concept.key,
                status=status,
                reasoning=reasoning,
                evidence_summary=summary,
                misconception_key=mis[0] if mis and status in {EvidenceStatus.misconception, EvidenceStatus.incomplete} else None,
                matched_phrase=phrase,
            )
        )
    return judgements


def extract_claims(latest_response: str, concepts: list[ConceptInput], judgements: list[ConceptJudgement]) -> list[ClaimResult]:
    by_key = {item.concept_key: item for item in judgements}
    claims: list[ClaimResult] = []
    for sentence in sentences(latest_response):
        if len(re.findall(r"[a-z0-9]+", sentence.lower())) < 4:
            continue
        best: tuple[ConceptInput, str, ClaimClassification] | None = None
        for concept in concepts:
            judgement = by_key.get(concept.key)
            strong = first_match(sentence, concept.strong_indicators)
            partial = first_match(sentence, concept.partial_indicators)
            if strong:
                best = (concept, strong, ClaimClassification.supported)
                break
            if partial and best is None:
                classification = ClaimClassification.partial
                if judgement and judgement.status == EvidenceStatus.misconception:
                    classification = ClaimClassification.contradicted
                best = (concept, partial, classification)
        if best is None:
            continue
        concept, phrase, classification = best
        judgement = by_key.get(concept.key)
        if judgement and judgement.status == EvidenceStatus.misconception and first_match(sentence, [phrase]):
            classification = ClaimClassification.contradicted if classification != ClaimClassification.supported else classification
        claims.append(
            ClaimResult(
                text=sentence[:500],
                concept_key=concept.key,
                classification=classification,
                evidence=phrase,
            )
        )
    if not claims and latest_response.strip():
        claims.append(
            ClaimResult(
                text=latest_response.strip()[:500],
                concept_key=None,
                classification=ClaimClassification.unrelated,
                evidence="The response did not map clearly onto a concept in the model.",
            )
        )
    return claims
