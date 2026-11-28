from pydantic import BaseModel, Field

from app.models.enums import ClaimClassification, EvidenceStatus, RelationType

PROMPT_VERSION = "evidence-v1"


class ConceptInput(BaseModel):
    key: str
    name: str
    description: str = ""
    expected_explanation: str = ""
    strong_indicators: list[str] = Field(default_factory=list)
    partial_indicators: list[str] = Field(default_factory=list)
    probe_question: str = ""
    probe_reason: str = ""


class MisconceptionInput(BaseModel):
    key: str
    concept_key: str | None = None
    name: str
    description: str = ""
    indicators: list[str] = Field(default_factory=list)
    intervention: str = ""


class ClaimResult(BaseModel):
    text: str
    concept_key: str | None = None
    classification: ClaimClassification
    evidence: str


class MisconceptionHit(BaseModel):
    key: str
    name: str
    description: str
    matched_phrase: str
    intervention: str


class ConceptJudgement(BaseModel):
    concept_key: str
    status: EvidenceStatus
    reasoning: str
    evidence_summary: str
    misconception_key: str | None = None
    matched_phrase: str | None = None


class FeedbackItem(BaseModel):
    concept_name: str
    message: str


class FeedbackResult(BaseModel):
    demonstrated: list[FeedbackItem] = Field(default_factory=list)
    needs_explanation: list[FeedbackItem] = Field(default_factory=list)
    revisit: list[FeedbackItem] = Field(default_factory=list)
    next_steps: list[str] = Field(default_factory=list)
    closing: str


class AnalysisResult(BaseModel):
    claims: list[ClaimResult]
    concept_evaluations: list[ConceptJudgement]
    needs_follow_up: bool
    target_concept_key: str | None = None
    follow_up_question: str | None = None
    follow_up_reason: str | None = None
    feedback: FeedbackResult | None = None
    provider: str
    prompt_version: str = PROMPT_VERSION
    model_name: str = ""
    warning: str = ""


class GeneratedConcept(BaseModel):
    key: str
    name: str
    description: str
    expected_explanation: str
    strong_indicators: list[str]
    partial_indicators: list[str] = Field(default_factory=list)
    probe_question: str
    probe_reason: str
    objective_index: int | None = None


class GeneratedRelationship(BaseModel):
    from_key: str
    to_key: str
    relation: RelationType
    description: str = ""


class GeneratedMisconception(BaseModel):
    key: str
    concept_key: str | None = None
    name: str
    description: str
    indicators: list[str] = Field(default_factory=list)
    intervention: str


class GeneratedQuestion(BaseModel):
    prompt: str
    concept_keys: list[str] = Field(default_factory=list)


class ConceptModelDraft(BaseModel):
    concepts: list[GeneratedConcept]
    relationships: list[GeneratedRelationship] = Field(default_factory=list)
    misconceptions: list[GeneratedMisconception] = Field(default_factory=list)
    questions: list[GeneratedQuestion]
    criteria: list[str] = Field(default_factory=list)
    provider: str = "heuristic"
    prompt_version: str = "concept-model-v1"
    warning: str = ""
