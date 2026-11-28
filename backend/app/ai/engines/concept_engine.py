import re

from app.ai.prompts.evidence import CONCEPT_MODEL_SYSTEM
from app.ai.providers.llm import ProviderError, complete_json
from app.ai.schemas import (
    ConceptModelDraft,
    GeneratedConcept,
    GeneratedMisconception,
    GeneratedQuestion,
    GeneratedRelationship,
)
from app.ai.text import content_tokens
from app.core.config import get_settings
from app.models.enums import RelationType

CRITERIA = [
    "Demonstrated: the explanation gives enough evidence of the idea, in the student's own words.",
    "Incomplete: part of the idea is present, and an important connection is still missing.",
    "Misconception: the explanation fits a conflicting idea named in this model.",
    "Uncertain: the explanation does not contain enough evidence to classify the idea.",
    "Wording can vary. Do not require a single keyword, and do not treat this model as a grade.",
]


def _slug(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return (slug[:48] or "concept")


def _unique(base: str, used: set[str]) -> str:
    candidate = _slug(base)
    if candidate not in used:
        used.add(candidate)
        return candidate
    number = 2
    while f"{candidate}-{number}" in used:
        number += 1
    chosen = f"{candidate}-{number}"
    used.add(chosen)
    return chosen


def _matches_newton(topic: str, objectives: list[str]) -> bool:
    blob = f"{topic} {' '.join(objectives)}".lower()
    markers = ("newton", "inertia", "first law", "external force", "passenger")
    return any(marker in blob for marker in markers)


def _newton_model(objectives: list[str]) -> ConceptModelDraft:
    concepts = [
        GeneratedConcept(
            key="inertia",
            name="Inertia",
            description="An object keeps its state of motion until a net force changes it. A passenger continues forward when the car brakes because the passenger was already moving.",
            expected_explanation="The passenger keeps moving forward because they were already moving with the car. Nothing has changed the passenger's motion at the instant the brakes are applied.",
            strong_indicators=[
                "inertia",
                "wants to continue",
                "wants to keep",
                "keeps moving",
                "keep moving",
                "continues moving",
                "continue moving",
                "keeps going",
                "keep going",
                "already in motion",
                "same speed",
            ],
            partial_indicators=["already moving", "was moving", "still moving"],
            probe_question="Right when the car starts braking, before a seatbelt or the seat pushes on the passenger, what is the passenger's body doing? Why?",
            probe_reason="The explanation does not yet show whether the student is describing continued motion.",
            objective_index=0,
        ),
        GeneratedConcept(
            key="external-forces",
            name="External forces",
            description="A net external force is what changes the passenger's motion. A seatbelt can apply that force and slow the passenger with the car.",
            expected_explanation="The seatbelt applies an external force that changes the passenger's motion, so the passenger slows down with the car instead of continuing forward.",
            strong_indicators=[
                "external force",
                "net force",
                "unbalanced force",
                "seatbelt applies",
                "belt pulls",
                "belt applies",
                "force that changes",
                "force changes",
                "force slows",
                "applies a force",
            ],
            partial_indicators=["seatbelt", "holds them", "slows them", "slows down"],
            probe_question="What role would a seatbelt play in changing the passenger's motion when the car brakes?",
            probe_reason="The explanation does not yet show the role of an external force in changing motion.",
            objective_index=1,
        ),
        GeneratedConcept(
            key="force-and-motion",
            name="Force and motion",
            description="A continuous force is not required to keep an object moving at a steady speed when friction is negligible. Force changes motion; it is not what maintains it.",
            expected_explanation="While the car cruises at a steady speed, the passenger does not need a continuous forward force to keep moving with it. A force is involved when that motion changes.",
            strong_indicators=[
                "not required",
                "no continuous push",
                "without a continuous force",
                "does not need a force to keep",
                "force changes the",
                "changes their motion",
                "changes the passenger",
            ],
            partial_indicators=["steady speed", "constant speed"],
            probe_question="While the car is cruising at a steady speed, does something have to keep pushing the passenger forward the whole time? What makes you think that?",
            probe_reason="The explanation does not yet separate continued motion from a continuous applied force.",
            objective_index=2,
        ),
    ]
    if objectives:
        for index, concept in enumerate(concepts):
            if index < len(objectives):
                concept.objective_index = index
    return ConceptModelDraft(
        concepts=concepts,
        relationships=[
            GeneratedRelationship(
                from_key="inertia",
                to_key="external-forces",
                relation=RelationType.related,
                description="Inertia describes the motion that continues until a net external force changes it.",
            ),
            GeneratedRelationship(
                from_key="force-and-motion",
                to_key="external-forces",
                relation=RelationType.contrasts,
                description="Force is associated with a change in motion, not with the mere fact that something is moving.",
            ),
        ],
        misconceptions=[
            GeneratedMisconception(
                key="continuous-force",
                concept_key="force-and-motion",
                name="A continuous force keeps objects moving",
                description="The explanation treats motion as something that requires a continuous push, or treats the forward lurch as the pushing force throwing the passenger.",
                indicators=[
                    "force was pushing",
                    "pushing them the whole time",
                    "pushing force",
                    "force throws",
                    "runs out of force",
                    "force runs out",
                    "need a force to keep",
                    "needs a force to keep",
                    "constant force to keep",
                    "engine must keep",
                ],
                intervention=(
                    "Use a low-friction demonstration to separate 'the object is moving' from 'a net force is acting.' "
                    "Ask what force, if any, is required to keep the motion going once it has started, then contrast that with braking."
                ),
            )
        ],
        questions=[
            GeneratedQuestion(
                prompt="Why does a passenger move forward when a moving car suddenly brakes?",
                concept_keys=["inertia", "external-forces", "force-and-motion"],
            )
        ],
        criteria=CRITERIA,
        provider="heuristic",
        prompt_version="concept-model-v1",
    )


def _general_model(topic: str, objectives: list[str], instructions: str) -> ConceptModelDraft:
    used: set[str] = set()
    concepts: list[GeneratedConcept] = []
    source = objectives or [topic or "the idea"]
    for index, objective in enumerate(source):
        words = content_tokens(objective)
        pairs = [f"{words[i]} {words[i + 1]}" for i in range(max(len(words) - 1, 0))]
        strong = pairs[:8] or [word for word in words if len(word) >= 6][:4]
        partial = [word for word in words if len(word) >= 5 and word not in " ".join(strong)][:6]
        name = _title(objective)
        key = _unique(name, used)
        concepts.append(
            GeneratedConcept(
                key=key,
                name=name,
                description=objective.strip(),
                expected_explanation=(
                    f"A sufficient explanation says, in the student's own words, how {objective.strip().rstrip('.')} "
                    f"and connects it to {topic or 'the topic'}."
                ),
                strong_indicators=strong,
                partial_indicators=partial,
                probe_question=f"I want to understand your thinking about {name}. Walk through an example and explain why it happens.",
                probe_reason=f"The explanation does not yet show enough evidence about {name}.",
                objective_index=index if objectives else None,
            )
        )
    topic_label = topic.strip() or "this idea"
    question = (
        instructions.strip()
        if instructions.strip().endswith("?")
        else f"Explain {topic_label} in your own words. Say what is happening and why you think so."
    )
    return ConceptModelDraft(
        concepts=concepts,
        relationships=[],
        misconceptions=[
            GeneratedMisconception(
                key="description-without-cause",
                concept_key=concepts[0].key if concepts else None,
                name="Description without a cause",
                description=f"The explanation describes {topic_label} but does not say why it happens.",
                indicators=[],
                intervention=f"Ask students to explain why, not only what happens, when you revisit {topic_label}. Add indicator phrases here if you know a specific mix-up to watch for.",
            )
        ],
        questions=[GeneratedQuestion(prompt=question, concept_keys=[concept.key for concept in concepts])],
        criteria=CRITERIA,
        provider="heuristic",
        prompt_version="concept-model-v1",
        warning="This draft was built from your objectives. Review every concept, question, and indicator before publishing.",
    )


def _title(objective: str) -> str:
    cleaned = re.sub(r"^(students will|student will|explain|describe|understand|identify|apply)\s+", "", objective.strip(), flags=re.I)
    cleaned = cleaned[:80].strip(" .")
    if not cleaned:
        return "Concept"
    return cleaned[0].upper() + cleaned[1:]


def _normalize(draft: ConceptModelDraft) -> ConceptModelDraft:
    used: set[str] = set()
    concepts: list[GeneratedConcept] = []
    for concept in draft.concepts:
        key = _unique(concept.key or concept.name, used)
        concepts.append(concept.model_copy(update={"key": key, "probe_question": concept.probe_question or f"Tell me more about how you are thinking about {concept.name}."}))
    key_set = {concept.key for concept in concepts}
    misconceptions = []
    for item in draft.misconceptions:
        concept_key = item.concept_key if item.concept_key in key_set else (concepts[0].key if concepts else None)
        misconceptions.append(item.model_copy(update={"key": _unique(item.key or item.name, used), "concept_key": concept_key}))
    questions = draft.questions or [GeneratedQuestion(prompt="Explain your thinking in your own words.", concept_keys=list(key_set))]
    cleaned_questions = []
    for question in questions:
        keys = [key for key in question.concept_keys if key in key_set] or list(key_set)
        cleaned_questions.append(question.model_copy(update={"concept_keys": keys}))
    relationships = [
        item
        for item in draft.relationships
        if item.from_key in key_set and item.to_key in key_set and item.from_key != item.to_key
    ]
    return draft.model_copy(
        update={
            "concepts": concepts,
            "misconceptions": misconceptions,
            "questions": cleaned_questions,
            "relationships": relationships,
            "criteria": draft.criteria or CRITERIA,
        }
    )


def draft_concept_model(topic: str, objectives: list[str], instructions: str) -> ConceptModelDraft:
    if _matches_newton(topic, objectives):
        return _normalize(_newton_model(objectives))
    return _normalize(_general_model(topic, objectives, instructions))


async def generate_concept_model(topic: str, objectives: list[str], grade_level: str, instructions: str) -> ConceptModelDraft:
    settings = get_settings()
    if settings.ai_provider == "openai" and settings.ai_api_key:
        user = (
            f"Topic: {topic}\nGrade level: {grade_level}\n"
            f"Instructions: {instructions}\n"
            "Learning objectives:\n" + "\n".join(f"- {item}" for item in objectives)
        )
        try:
            raw = await complete_json(CONCEPT_MODEL_SYSTEM, user, ConceptModelDraft)
            draft = raw if isinstance(raw, ConceptModelDraft) else ConceptModelDraft.model_validate(raw)
            draft.provider = "openai"
            draft.prompt_version = "concept-model-v1"
            draft.warning = ""
            return _normalize(draft)
        except ProviderError:
            draft = draft_concept_model(topic, objectives, instructions)
            draft.provider = "heuristic-fallback"
            draft.warning = "The language model was unavailable, so this draft was built from the objectives. Review it before publishing."
            return draft
    return draft_concept_model(topic, objectives, instructions)
