from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import (
    AssessmentStatus,
    ClaimClassification,
    EvidenceStatus,
    RelationType,
    SubmissionStatus,
    UserRole,
)

# bcrypt accepts at most 72 bytes; reject longer passwords before hashing.
PASSWORD_MAX_BYTES = 72


def _validate_password_bytes(value: str) -> str:
    if len(value.encode("utf-8")) > PASSWORD_MAX_BYTES:
        raise ValueError(f"Password must be at most {PASSWORD_MAX_BYTES} bytes.")
    return value


class UserOut(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr
    role: UserRole
    is_demo: bool


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=PASSWORD_MAX_BYTES)
    role: UserRole

    @field_validator("password")
    @classmethod
    def password_byte_limit(cls, value: str) -> str:
        return _validate_password_bytes(value)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_BYTES)

    @field_validator("password")
    @classmethod
    def password_byte_limit(cls, value: str) -> str:
        return _validate_password_bytes(value)


class ProfileIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)


class PasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=PASSWORD_MAX_BYTES)
    new_password: str = Field(min_length=8, max_length=PASSWORD_MAX_BYTES)

    @field_validator("current_password", "new_password")
    @classmethod
    def password_byte_limit(cls, value: str) -> str:
        return _validate_password_bytes(value)


class ClassroomIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=2000)
    subject: str = Field(min_length=2, max_length=80)
    grade_level: str = Field(min_length=1, max_length=40)


class ClassroomUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    subject: str | None = Field(default=None, min_length=2, max_length=80)
    grade_level: str | None = Field(default=None, min_length=1, max_length=40)


class StudentBrief(BaseModel):
    id: UUID
    full_name: str
    email: EmailStr
    joined_at: datetime


class AssessmentBrief(BaseModel):
    id: UUID
    title: str
    status: AssessmentStatus
    topic: str
    due_date: datetime | None
    submission_count: int = 0
    updated_at: datetime


class ClassroomOut(BaseModel):
    id: UUID
    name: str
    description: str
    subject: str
    grade_level: str
    join_code: str
    archived: bool
    is_demo: bool
    student_count: int
    assessment_count: int
    created_at: datetime


class ClassroomDetail(ClassroomOut):
    students: list[StudentBrief]
    assessments: list[AssessmentBrief]


class JoinIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)


class ObjectiveIn(BaseModel):
    objectives: list[str] = Field(min_length=1, max_length=12)


class ConceptIn(BaseModel):
    key: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=2000)
    expected_explanation: str = Field(default="", max_length=2000)
    strong_indicators: list[str] = Field(default_factory=list, max_length=24)
    partial_indicators: list[str] = Field(default_factory=list, max_length=24)
    probe_question: str = Field(default="", max_length=500)
    probe_reason: str = Field(default="", max_length=500)
    objective_index: int | None = None


class RelationshipIn(BaseModel):
    from_key: str
    to_key: str
    relation: RelationType
    description: str = Field(default="", max_length=500)


class MisconceptionIn(BaseModel):
    key: str = Field(min_length=1, max_length=80)
    concept_key: str | None = None
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=2000)
    indicators: list[str] = Field(default_factory=list, max_length=24)
    intervention: str = Field(default="", max_length=2000)


class QuestionIn(BaseModel):
    prompt: str = Field(min_length=8, max_length=1000)
    concept_keys: list[str] = Field(default_factory=list)


class ConceptModelIn(BaseModel):
    concepts: list[ConceptIn] = Field(min_length=1, max_length=12)
    relationships: list[RelationshipIn] = Field(default_factory=list, max_length=24)
    misconceptions: list[MisconceptionIn] = Field(default_factory=list, max_length=12)
    questions: list[QuestionIn] = Field(min_length=1, max_length=8)
    criteria: list[str] = Field(default_factory=list, max_length=8)


class AssessmentIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=2000)
    classroom_id: UUID
    subject: str = Field(default="", max_length=80)
    topic: str = Field(min_length=2, max_length=160)
    grade_level: str = Field(default="", max_length=40)
    instructions: str = Field(default="", max_length=2000)
    due_date: datetime | None = None
    max_follow_ups: int = Field(default=1, ge=0, le=3)


class AssessmentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    classroom_id: UUID | None = None
    subject: str | None = Field(default=None, max_length=80)
    topic: str | None = Field(default=None, max_length=160)
    grade_level: str | None = Field(default=None, max_length=40)
    instructions: str | None = Field(default=None, max_length=2000)
    due_date: datetime | None = None
    max_follow_ups: int | None = Field(default=None, ge=0, le=3)
    clear_due_date: bool = False


class ConceptOut(BaseModel):
    id: UUID
    key: str
    name: str
    description: str
    expected_explanation: str
    strong_indicators: list[str]
    partial_indicators: list[str]
    probe_question: str
    probe_reason: str
    position: int
    objective_id: UUID | None


class RelationshipOut(BaseModel):
    id: UUID
    from_key: str
    to_key: str
    relation: RelationType
    description: str


class MisconceptionOut(BaseModel):
    id: UUID
    key: str
    concept_key: str | None
    name: str
    description: str
    indicators: list[str]
    intervention: str


class QuestionOut(BaseModel):
    id: UUID
    prompt: str
    position: int
    concept_keys: list[str]


class ObjectiveOut(BaseModel):
    id: UUID
    text: str
    position: int


class AssessmentOut(BaseModel):
    id: UUID
    classroom_id: UUID
    classroom_name: str
    title: str
    description: str
    subject: str
    topic: str
    grade_level: str
    instructions: str
    due_date: datetime | None
    status: AssessmentStatus
    max_follow_ups: int
    criteria: list[str]
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None
    objectives: list[ObjectiveOut]
    concepts: list[ConceptOut]
    relationships: list[RelationshipOut]
    misconceptions: list[MisconceptionOut]
    questions: list[QuestionOut]
    submission_count: int
    enrolled_count: int


class AssessmentSummary(BaseModel):
    id: UUID
    classroom_id: UUID
    classroom_name: str
    title: str
    topic: str
    status: AssessmentStatus
    due_date: datetime | None
    updated_at: datetime
    submission_count: int
    enrolled_count: int
    is_demo: bool


class GeneratedModelOut(BaseModel):
    assessment: AssessmentOut
    warning: str = ""
    provider: str


class ResponseIn(BaseModel):
    text: str = Field(min_length=2, max_length=5000)


class FeedbackItemOut(BaseModel):
    concept_name: str
    message: str


class FeedbackOut(BaseModel):
    demonstrated: list[FeedbackItemOut]
    needs_explanation: list[FeedbackItemOut]
    revisit: list[FeedbackItemOut]
    next_steps: list[str]
    closing: str


class TranscriptItem(BaseModel):
    role: str
    text: str
    pending: bool = False


class StudentQuestion(BaseModel):
    id: UUID
    prompt: str


class AssignmentSummary(BaseModel):
    assessment_id: UUID
    classroom_id: UUID
    classroom_name: str
    title: str
    topic: str
    due_date: datetime | None
    status: str
    submission_id: UUID | None
    is_demo: bool


class AssignmentDetail(BaseModel):
    assessment_id: UUID
    classroom_name: str
    title: str
    topic: str
    instructions: str
    due_date: datetime | None
    questions: list[StudentQuestion]
    submission_id: UUID | None
    submission_status: SubmissionStatus | None
    transcript: list[TranscriptItem]
    feedback: FeedbackOut | None


class SubmissionState(BaseModel):
    submission_id: UUID
    assessment_id: UUID
    title: str
    status: SubmissionStatus
    transcript: list[TranscriptItem]
    feedback: FeedbackOut | None
    warning: str = ""


class ClaimOut(BaseModel):
    id: UUID
    text: str
    concept_name: str | None
    classification: ClaimClassification
    evidence: str


class ReviewOut(BaseModel):
    corrected_status: EvidenceStatus | None
    note: str
    flagged: bool


class EvaluationOut(BaseModel):
    id: UUID
    concept_name: str
    status: EvidenceStatus
    effective_status: EvidenceStatus
    reasoning: str
    evidence_summary: str
    misconception_name: str | None
    round_number: int
    review: ReviewOut | None


class FollowUpOut(BaseModel):
    id: UUID
    prompt: str
    reason: str
    concept_name: str | None
    answer: str | None


class EvidenceOut(BaseModel):
    submission_id: UUID
    assessment_id: UUID
    assessment_title: str
    student_id: UUID
    student_name: str
    status: SubmissionStatus
    warning: str
    provider: str
    prompt_version: str
    model_name: str
    started_at: datetime
    completed_at: datetime | None
    responses: list[TranscriptItem]
    follow_ups: list[FollowUpOut]
    claims: list[ClaimOut]
    evaluations: list[EvaluationOut]
    feedback: FeedbackOut | None


class ReviewIn(BaseModel):
    flagged: bool = False
    corrected_status: EvidenceStatus | None = None
    note: str = Field(default="", max_length=2000)
    clear_correction: bool = False


class ParticipationRow(BaseModel):
    student_id: UUID
    student_name: str
    status: str
    submission_id: UUID | None
    completed_at: datetime | None


class AssessmentResults(BaseModel):
    assessment_id: UUID
    title: str
    enrolled_count: int
    started_count: int
    completed_count: int
    participants: list[ParticipationRow]


class ExampleOut(BaseModel):
    student_name: str
    quote: str
    status: EvidenceStatus
    submission_id: UUID


class ConceptInsightOut(BaseModel):
    concept_id: UUID
    concept_name: str
    description: str
    assessed_count: int
    demonstrated: int
    incomplete: int
    misconception: int
    uncertain: int
    finding: str
    intervention: str
    examples: list[ExampleOut]


class PatternOut(BaseModel):
    key: str
    name: str
    description: str
    count: int
    intervention: str
    examples: list[ExampleOut]


class InsightReport(BaseModel):
    classroom_id: UUID | None = None
    assessment_id: UUID | None = None
    headline: str | None
    detail: str | None
    focus_concept_name: str | None
    concepts: list[ConceptInsightOut]
    patterns: list[PatternOut]


class LegendItem(BaseModel):
    label: str
    demonstrated: int
    assessed: int


class KeyInsight(BaseModel):
    headline: str
    detail: str
    concept_name: str
    classroom_id: UUID | None
    assessment_id: UUID | None


class RecentResult(BaseModel):
    assessment_id: UUID
    title: str
    classroom_name: str
    occurred_at: datetime
    gap_count: int
    submission_count: int


class StudentExample(BaseModel):
    student_name: str
    quote: str
    gap_label: str
    submission_id: UUID
    assessment_id: UUID


class ActivityItem(BaseModel):
    student_name: str
    assessment_title: str
    occurred_at: datetime
    submission_id: UUID


class TeacherDashboard(BaseModel):
    full_name: str
    classroom_count: int
    student_count: int
    open_assessment_count: int
    evidence_total: int
    evidence_demonstrated: int
    focus_classroom_name: str | None
    legend: list[LegendItem]
    key_insight: KeyInsight | None
    recent_results: list[RecentResult]
    student_example: StudentExample | None
    recent_activity: list[ActivityItem]


class StudentClassroom(BaseModel):
    id: UUID
    name: str
    description: str
    subject: str
    grade_level: str
    teacher_name: str
    joined_at: datetime


class StudentDashboard(BaseModel):
    full_name: str
    classrooms: list[StudentClassroom]
    pending: list[AssignmentSummary]
    completed: list[AssignmentSummary]
    revisit: list[FeedbackItemOut]


class ProgressOut(BaseModel):
    completed: list[AssignmentSummary]
    demonstrated: list[FeedbackItemOut]
    revisit: list[FeedbackItemOut]
