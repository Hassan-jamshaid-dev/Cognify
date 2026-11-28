from app.ai.schemas import ConceptInput, ConceptJudgement
from app.models.enums import EvidenceStatus


def choose_probe(
    judgements: list[ConceptJudgement],
    concepts: list[ConceptInput],
    already_probed: set[str],
    follow_ups_asked: int,
    max_follow_ups: int,
) -> tuple[ConceptInput | None, str]:
    if follow_ups_asked >= max_follow_ups:
        return None, ""
    by_key = {concept.key: concept for concept in concepts}
    demonstrated = [by_key[item.concept_key].name for item in judgements if item.status == EvidenceStatus.demonstrated and item.concept_key in by_key]

    def reason_for(concept: ConceptInput, status: EvidenceStatus) -> str:
        shown = ""
        if demonstrated:
            shown = f"The explanation already gives evidence of {', '.join(demonstrated)}. "
        if status == EvidenceStatus.incomplete:
            return shown + f"It only partly addresses {concept.name}, so another question can look for the missing connection."
        return shown + f"There is not enough evidence yet about {concept.name}."

    for status in (EvidenceStatus.uncertain, EvidenceStatus.incomplete):
        for judgement in judgements:
            if judgement.status != status or judgement.concept_key in already_probed:
                continue
            concept = by_key.get(judgement.concept_key)
            if concept is None or not concept.probe_question.strip():
                continue
            return concept, reason_for(concept, status)
    return None, ""
