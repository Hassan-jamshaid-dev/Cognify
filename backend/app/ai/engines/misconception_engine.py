from app.ai.schemas import MisconceptionHit, MisconceptionInput
from app.ai.text import evidence_sentence, first_match


def detect_misconceptions(text: str, misconceptions: list[MisconceptionInput]) -> list[MisconceptionHit]:
    hits: list[MisconceptionHit] = []
    for misconception in misconceptions:
        phrase = first_match(text, misconception.indicators)
        if not phrase:
            continue
        hits.append(
            MisconceptionHit(
                key=misconception.key,
                name=misconception.name,
                description=misconception.description,
                matched_phrase=phrase,
                intervention=misconception.intervention,
            )
        )
    return hits


def hits_for_concept(concept_key: str, hits: list[MisconceptionHit], misconceptions: list[MisconceptionInput]) -> list[MisconceptionHit]:
    linked = {item.key for item in misconceptions if item.concept_key in {None, concept_key}}
    # A misconception explicitly tied to another concept should not decide this one.
    explicit = {item.key for item in misconceptions if item.concept_key == concept_key}
    chosen = []
    for hit in hits:
        if hit.key in explicit or (hit.key in linked and any(item.key == hit.key and item.concept_key is None for item in misconceptions)):
            chosen.append(hit)
    if explicit:
        return [hit for hit in hits if hit.key in explicit]
    return chosen
