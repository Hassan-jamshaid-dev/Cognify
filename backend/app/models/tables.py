from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.enums import (
    AssessmentStatus,
    ClaimClassification,
    EvidenceStatus,
    RelationType,
    SubmissionStatus,
    UserRole,
)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def pg_enum(enum_cls, name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=True,
        values_callable=lambda items: [item.value for item in items],
    )


EVIDENCE_STATUS = pg_enum(EvidenceStatus, "evidence_status")


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[UserRole] = mapped_column(pg_enum(UserRole, "user_role"))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    taught_classrooms: Mapped[list[Classroom]] = relationship(back_populates="teacher", lazy="raise")
    enrollments: Mapped[list[ClassroomEnrollment]] = relationship(back_populates="student", lazy="raise")


class Classroom(Base):
    __tablename__ = "classrooms"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    teacher_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    subject: Mapped[str] = mapped_column(String(80))
    grade_level: Mapped[str] = mapped_column(String(40))
    join_code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    archived: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    teacher: Mapped[User] = relationship(back_populates="taught_classrooms", lazy="raise")
    enrollments: Mapped[list[ClassroomEnrollment]] = relationship(
        back_populates="classroom", cascade="all, delete-orphan", lazy="raise"
    )
    assessments: Mapped[list[Assessment]] = relationship(
        back_populates="classroom", cascade="all, delete-orphan", lazy="raise"
    )


class ClassroomEnrollment(Base):
    __tablename__ = "classroom_enrollments"
    __table_args__ = (UniqueConstraint("classroom_id", "student_id", name="uq_enrollment_classroom_student"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    classroom_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("classrooms.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    classroom: Mapped[Classroom] = relationship(back_populates="enrollments", lazy="raise")
    student: Mapped[User] = relationship(back_populates="enrollments", lazy="raise")


class Assessment(Base):
    __tablename__ = "assessments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    classroom_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("classrooms.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    subject: Mapped[str] = mapped_column(String(80), default="")
    topic: Mapped[str] = mapped_column(String(160), default="")
    grade_level: Mapped[str] = mapped_column(String(40), default="")
    instructions: Mapped[str] = mapped_column(Text, default="")
    due_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[AssessmentStatus] = mapped_column(
        pg_enum(AssessmentStatus, "assessment_status"), default=AssessmentStatus.draft, index=True
    )
    max_follow_ups: Mapped[int] = mapped_column(Integer, default=1)
    criteria: Mapped[list] = mapped_column(JSONB, default=list)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    classroom: Mapped[Classroom] = relationship(back_populates="assessments", lazy="raise")
    objectives: Mapped[list[AssessmentObjective]] = relationship(
        back_populates="assessment",
        cascade="all, delete-orphan",
        lazy="raise",
        order_by=lambda: AssessmentObjective.position,
    )
    concepts: Mapped[list[Concept]] = relationship(
        back_populates="assessment",
        cascade="all, delete-orphan",
        lazy="raise",
        order_by=lambda: Concept.position,
    )
    relationships: Mapped[list[ConceptRelationship]] = relationship(
        back_populates="assessment", cascade="all, delete-orphan", lazy="raise"
    )
    misconceptions: Mapped[list[Misconception]] = relationship(
        back_populates="assessment", cascade="all, delete-orphan", lazy="raise"
    )
    questions: Mapped[list[AssessmentQuestion]] = relationship(
        back_populates="assessment",
        cascade="all, delete-orphan",
        lazy="raise",
        order_by=lambda: AssessmentQuestion.position,
    )
    submissions: Mapped[list[Submission]] = relationship(
        back_populates="assessment", cascade="all, delete-orphan", lazy="raise"
    )


class AssessmentObjective(Base):
    __tablename__ = "assessment_objectives"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer, default=0)

    assessment: Mapped[Assessment] = relationship(back_populates="objectives", lazy="raise")


class Concept(Base):
    __tablename__ = "concepts"
    __table_args__ = (UniqueConstraint("assessment_id", "key", name="uq_concept_assessment_key"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    objective_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("assessment_objectives.id", ondelete="SET NULL"), nullable=True
    )
    key: Mapped[str] = mapped_column(String(80))
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    expected_explanation: Mapped[str] = mapped_column(Text, default="")
    strong_indicators: Mapped[list] = mapped_column(JSONB, default=list)
    partial_indicators: Mapped[list] = mapped_column(JSONB, default=list)
    probe_question: Mapped[str] = mapped_column(Text, default="")
    probe_reason: Mapped[str] = mapped_column(Text, default="")
    position: Mapped[int] = mapped_column(Integer, default=0)

    assessment: Mapped[Assessment] = relationship(back_populates="concepts", lazy="raise")
    objective: Mapped[AssessmentObjective | None] = relationship(lazy="raise")


class ConceptRelationship(Base):
    __tablename__ = "concept_relationships"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    from_concept_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("concepts.id", ondelete="CASCADE"))
    to_concept_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("concepts.id", ondelete="CASCADE"))
    relation: Mapped[RelationType] = mapped_column(pg_enum(RelationType, "relation_type"))
    description: Mapped[str] = mapped_column(Text, default="")

    assessment: Mapped[Assessment] = relationship(back_populates="relationships", lazy="raise")
    from_concept: Mapped[Concept] = relationship(foreign_keys=[from_concept_id], lazy="raise")
    to_concept: Mapped[Concept] = relationship(foreign_keys=[to_concept_id], lazy="raise")


class Misconception(Base):
    __tablename__ = "misconceptions"
    __table_args__ = (UniqueConstraint("assessment_id", "key", name="uq_misconception_assessment_key"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    concept_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("concepts.id", ondelete="SET NULL"), nullable=True)
    key: Mapped[str] = mapped_column(String(80))
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    indicators: Mapped[list] = mapped_column(JSONB, default=list)
    intervention: Mapped[str] = mapped_column(Text, default="")

    assessment: Mapped[Assessment] = relationship(back_populates="misconceptions", lazy="raise")
    concept: Mapped[Concept | None] = relationship(lazy="raise")


class AssessmentQuestion(Base):
    __tablename__ = "assessment_questions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    prompt: Mapped[str] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer, default=0)
    concept_keys: Mapped[list] = mapped_column(JSONB, default=list)

    assessment: Mapped[Assessment] = relationship(back_populates="questions", lazy="raise")


class Submission(Base):
    __tablename__ = "submissions"
    __table_args__ = (UniqueConstraint("assessment_id", "student_id", name="uq_submission_assessment_student"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    classroom_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("classrooms.id", ondelete="CASCADE"), index=True)
    status: Mapped[SubmissionStatus] = mapped_column(pg_enum(SubmissionStatus, "submission_status"))
    feedback: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    provider: Mapped[str] = mapped_column(String(40), default="")
    prompt_version: Mapped[str] = mapped_column(String(40), default="")
    model_name: Mapped[str] = mapped_column(String(80), default="")
    warning: Mapped[str] = mapped_column(Text, default="")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    assessment: Mapped[Assessment] = relationship(back_populates="submissions", lazy="raise")
    student: Mapped[User] = relationship(lazy="raise")
    responses: Mapped[list[SubmissionResponse]] = relationship(
        back_populates="submission",
        cascade="all, delete-orphan",
        lazy="raise",
        order_by=lambda: SubmissionResponse.position,
    )
    follow_ups: Mapped[list[FollowUpQuestion]] = relationship(
        back_populates="submission",
        cascade="all, delete-orphan",
        lazy="raise",
        order_by=lambda: FollowUpQuestion.position,
    )
    claims: Mapped[list[ExtractedClaim]] = relationship(
        back_populates="submission", cascade="all, delete-orphan", lazy="raise"
    )
    evaluations: Mapped[list[ConceptEvaluation]] = relationship(
        back_populates="submission", cascade="all, delete-orphan", lazy="raise"
    )


class FollowUpQuestion(Base):
    __tablename__ = "follow_up_questions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("submissions.id", ondelete="CASCADE"), index=True)
    concept_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("concepts.id", ondelete="SET NULL"), nullable=True)
    prompt: Mapped[str] = mapped_column(Text)
    reason: Mapped[str] = mapped_column(Text, default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    submission: Mapped[Submission] = relationship(back_populates="follow_ups", lazy="raise")
    concept: Mapped[Concept | None] = relationship(lazy="raise")
    response: Mapped[SubmissionResponse | None] = relationship(back_populates="follow_up", lazy="raise")


class SubmissionResponse(Base):
    __tablename__ = "submission_responses"
    __table_args__ = (
        CheckConstraint(
            "(question_id IS NOT NULL)::int + (follow_up_id IS NOT NULL)::int = 1",
            name="one_prompt_target",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("submissions.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("assessment_questions.id", ondelete="SET NULL"), nullable=True
    )
    follow_up_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("follow_up_questions.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    text: Mapped[str] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    submission: Mapped[Submission] = relationship(back_populates="responses", lazy="raise")
    question: Mapped[AssessmentQuestion | None] = relationship(lazy="raise")
    follow_up: Mapped[FollowUpQuestion | None] = relationship(back_populates="response", lazy="raise")
    claims: Mapped[list[ExtractedClaim]] = relationship(back_populates="response", lazy="raise")


class ExtractedClaim(Base):
    __tablename__ = "extracted_claims"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("submissions.id", ondelete="CASCADE"), index=True)
    response_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("submission_responses.id", ondelete="CASCADE"), index=True)
    concept_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("concepts.id", ondelete="SET NULL"), nullable=True)
    text: Mapped[str] = mapped_column(Text)
    classification: Mapped[ClaimClassification] = mapped_column(pg_enum(ClaimClassification, "claim_classification"))
    evidence: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    submission: Mapped[Submission] = relationship(back_populates="claims", lazy="raise")
    response: Mapped[SubmissionResponse] = relationship(back_populates="claims", lazy="raise")
    concept: Mapped[Concept | None] = relationship(lazy="raise")


class ConceptEvaluation(Base):
    __tablename__ = "concept_evaluations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("submissions.id", ondelete="CASCADE"), index=True)
    concept_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("concepts.id", ondelete="CASCADE"), index=True)
    misconception_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("misconceptions.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[EvidenceStatus] = mapped_column(EVIDENCE_STATUS, index=True)
    reasoning: Mapped[str] = mapped_column(Text, default="")
    evidence_summary: Mapped[str] = mapped_column(Text, default="")
    round_number: Mapped[int] = mapped_column(Integer, default=1)
    is_final: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    provider: Mapped[str] = mapped_column(String(40), default="")
    prompt_version: Mapped[str] = mapped_column(String(40), default="")
    model_name: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    submission: Mapped[Submission] = relationship(back_populates="evaluations", lazy="raise")
    concept: Mapped[Concept] = relationship(lazy="raise")
    misconception: Mapped[Misconception | None] = relationship(lazy="raise")
    review: Mapped[TeacherReview | None] = relationship(
        back_populates="evaluation", cascade="all, delete-orphan", lazy="raise", uselist=False
    )


class TeacherReview(Base):
    __tablename__ = "teacher_reviews"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    evaluation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("concept_evaluations.id", ondelete="CASCADE"), unique=True
    )
    teacher_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    corrected_status: Mapped[EvidenceStatus | None] = mapped_column(EVIDENCE_STATUS, nullable=True)
    note: Mapped[str] = mapped_column(Text, default="")
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    evaluation: Mapped[ConceptEvaluation] = relationship(back_populates="review", lazy="raise")
    teacher: Mapped[User] = relationship(lazy="raise")
