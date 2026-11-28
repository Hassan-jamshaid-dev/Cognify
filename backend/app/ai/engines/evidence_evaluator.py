from app.ai.schemas import ConceptInput, ConceptJudgement, FeedbackItem, FeedbackResult, MisconceptionInput
from app.models.enums import EvidenceStatus


def build_feedback(
    judgements: list[ConceptJudgement],
    concepts: list[ConceptInput],
    misconceptions: list[MisconceptionInput],
) -> FeedbackResult:
    by_key = {concept.key: concept for concept in concepts}
    mis_by_key = {item.key: item for item in misconceptions}
    demonstrated: list[FeedbackItem] = []
    needs: list[FeedbackItem] = []
    revisit: list[FeedbackItem] = []
    steps: list[str] = []

    for judgement in judgements:
        concept = by_key.get(judgement.concept_key)
        if concept is None:
            continue
        if judgement.status == EvidenceStatus.demonstrated:
            demonstrated.append(
                FeedbackItem(
                    concept_name=concept.name,
                    message=f"Your explanation gives evidence of {concept.name}. {concept.description}".strip(),
                )
            )
        elif judgement.status == EvidenceStatus.incomplete:
            needs.append(
                FeedbackItem(
                    concept_name=concept.name,
                    message=f"Part of your explanation connects to {concept.name}, and an important piece is still missing. {judgement.reasoning}",
                )
            )
            revisit.append(FeedbackItem(concept_name=concept.name, message=concept.description))
            if concept.probe_question:
                steps.append(f"Revisit {concept.name}. A useful question to ask yourself: {concept.probe_question}")
        elif judgement.status == EvidenceStatus.misconception:
            mis = mis_by_key.get(judgement.misconception_key or "")
            description = mis.description if mis else judgement.reasoning
            needs.append(
                FeedbackItem(
                    concept_name=concept.name,
                    message=(
                        f"One part of the explanation fits a different idea about {concept.name}. {description} "
                        "This describes the explanation, not your ability."
                    ),
                )
            )
            revisit.append(
                FeedbackItem(
                    concept_name=concept.name,
                    message=mis.intervention if mis and mis.intervention else concept.description,
                )
            )
            steps.append(f"Look again at {concept.name} with a concrete example, then explain what changes the motion and why.")
        else:
            needs.append(
                FeedbackItem(
                    concept_name=concept.name,
                    message=f"There was not enough in the explanation to tell how you are thinking about {concept.name}.",
                )
            )
            revisit.append(FeedbackItem(concept_name=concept.name, message=concept.description or concept.name))
            if concept.probe_question:
                steps.append(f"Try explaining {concept.name} with an everyday example: {concept.probe_question}")

    if not steps and demonstrated:
        steps.append("You can use the same ideas to explain a new everyday situation in your own words.")
    if not steps:
        steps.append("When you try the idea again, describe what happens and why, using an example.")

    closing = (
        "This feedback is about the evidence in your explanation. It is not a grade, and it does not measure how capable you are."
    )
    return FeedbackResult(
        demonstrated=demonstrated,
        needs_explanation=needs,
        revisit=revisit[:3],
        next_steps=steps[:3],
        closing=closing,
    )
