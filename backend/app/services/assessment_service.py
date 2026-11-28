import uuid
from typing import Sequence

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.pipeline import generate_concept_model
from app.core.errors import AppError
from app.models.enums import AssessmentStatus
from app.models.tables import (
    Assessment,
    AssessmentObjective,
    AssessmentQuestion,
    Classroom,
    Concept,
    ConceptRelationship,
    Misconception,
    Submission,
    User,
    utcnow,
)
from app.schemas.dto import AssessmentIn, AssessmentUpdate, ConceptModelIn, ObjectiveIn
from app.services.loading import assessment_detail_options, assessment_list_options


def _ensure_draft(assessment: Assessment) -> None:
    if assessment.status != AssessmentStatus.draft:
        raise AppError(409, "Only a draft assessment can be edited.")


async def _owned(db: AsyncSession, assessment_id: uuid.UUID, teacher: User) -> Assessment:
    assessment = await db.get(Assessment, assessment_id)
    if assessment is None or assessment.teacher_id != teacher.id:
        raise AppError(404, "Assessment not found.")
    return assessment


async def _reload(db: AsyncSession, assessment: Assessment) -> Assessment:
    db.expire(
        assessment,
        ["classroom", "objectives", "concepts", "relationships", "misconceptions", "questions", "submissions"],
    )
    result = await db.execute(
        select(Assessment)
        .where(Assessment.id == assessment.id)
        .options(*assessment_detail_options())
        .execution_options(populate_existing=True)
    )
    return result.scalar_one()


async def _teacher_classroom(db: AsyncSession, teacher: User, classroom_id: uuid.UUID) -> Classroom:
    classroom = await db.get(Classroom, classroom_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise AppError(404, "Classroom not found.")
    return classroom


async def create_assessment(
    db: AsyncSession,
    teacher: User,
    data: AssessmentIn,
    *,
    is_demo: bool = False,
) -> Assessment:
    classroom = await _teacher_classroom(db, teacher, data.classroom_id)
    if classroom.archived:
        raise AppError(409, "Archived classrooms cannot take new assessments.")
    now = utcnow()
    assessment = Assessment(
        classroom_id=classroom.id,
        teacher_id=teacher.id,
        title=data.title.strip(),
        description=data.description.strip(),
        subject=data.subject.strip(),
        topic=data.topic.strip(),
        grade_level=data.grade_level.strip(),
        instructions=data.instructions.strip(),
        due_date=data.due_date,
        status=AssessmentStatus.draft,
        max_follow_ups=data.max_follow_ups,
        criteria=[],
        is_demo=is_demo,
        created_at=now,
        updated_at=now,
    )
    db.add(assessment)
    await db.flush()
    return await _reload(db, assessment)


async def list_assessments(
    db: AsyncSession,
    teacher: User,
    *,
    classroom_id: uuid.UUID | None,
    status: AssessmentStatus | None,
) -> list[Assessment]:
    stmt = select(Assessment).where(Assessment.teacher_id == teacher.id)
    if classroom_id is not None:
        stmt = stmt.where(Assessment.classroom_id == classroom_id)
    if status is not None:
        stmt = stmt.where(Assessment.status == status)
    stmt = stmt.options(*assessment_list_options()).order_by(Assessment.updated_at.desc())
    return list((await db.scalars(stmt)).unique().all())


async def get_assessment(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> Assessment:
    assessment = await _owned(db, assessment_id, teacher)
    return await _reload(db, assessment)


async def update_assessment(
    db: AsyncSession,
    teacher: User,
    assessment_id: uuid.UUID,
    data: AssessmentUpdate,
) -> Assessment:
    assessment = await _owned(db, assessment_id, teacher)
    _ensure_draft(assessment)
    if data.classroom_id is not None and data.classroom_id != assessment.classroom_id:
        classroom = await _teacher_classroom(db, teacher, data.classroom_id)
        if classroom.archived:
            raise AppError(409, "Archived classrooms cannot take new assessments.")
        assessment.classroom_id = classroom.id
    if data.title is not None:
        assessment.title = data.title.strip()
    if data.description is not None:
        assessment.description = data.description.strip()
    if data.subject is not None:
        assessment.subject = data.subject.strip()
    if data.topic is not None:
        assessment.topic = data.topic.strip()
    if data.grade_level is not None:
        assessment.grade_level = data.grade_level.strip()
    if data.instructions is not None:
        assessment.instructions = data.instructions.strip()
    if data.max_follow_ups is not None:
        assessment.max_follow_ups = data.max_follow_ups
    if data.clear_due_date or ("due_date" in data.model_fields_set and data.due_date is None):
        assessment.due_date = None
    elif data.due_date is not None:
        assessment.due_date = data.due_date
    assessment.updated_at = utcnow()
    await db.flush()
    return await _reload(db, assessment)


async def replace_objectives(
    db: AsyncSession,
    teacher: User,
    assessment_id: uuid.UUID,
    data: ObjectiveIn,
) -> Assessment:
    assessment = await _owned(db, assessment_id, teacher)
    _ensure_draft(assessment)
    cleaned = [item.strip() for item in data.objectives]
    if any(not item for item in cleaned):
        raise AppError(422, "Learning objectives cannot be blank.")
    if any(len(item) > 1000 for item in cleaned):
        raise AppError(422, "Learning objectives must be 1000 characters or fewer.")
    await db.execute(delete(AssessmentObjective).where(AssessmentObjective.assessment_id == assessment.id))
    for position, text in enumerate(cleaned):
        db.add(AssessmentObjective(assessment_id=assessment.id, text=text, position=position))
    assessment.updated_at = utcnow()
    await db.flush()
    return await _reload(db, assessment)


async def _submission_count(db: AsyncSession, assessment_id: uuid.UUID) -> int:
    count = await db.scalar(select(func.count()).select_from(Submission).where(Submission.assessment_id == assessment_id))
    return int(count or 0)


async def _write_model(
    db: AsyncSession,
    assessment: Assessment,
    *,
    concepts: Sequence,
    relationships: Sequence,
    misconceptions: Sequence,
    questions: Sequence,
    criteria: Sequence[str],
) -> None:
    if await _submission_count(db, assessment.id):
        raise AppError(409, "This assessment already has submissions, so the concept model cannot be replaced.")
    keys = [item.key.strip() for item in concepts]
    if len(keys) != len(set(keys)):
        raise AppError(422, "Concept keys must be unique.")
    key_set = set(keys)
    mis_keys = [item.key.strip() for item in misconceptions]
    if len(mis_keys) != len(set(mis_keys)):
        raise AppError(422, "Misconception keys must be unique.")
    for item in relationships:
        if item.from_key not in key_set or item.to_key not in key_set or item.from_key == item.to_key:
            raise AppError(422, "A relationship references an unknown concept.")
    for item in misconceptions:
        if item.concept_key and item.concept_key not in key_set:
            raise AppError(422, "A misconception references an unknown concept.")
    if not questions:
        raise AppError(422, "Add at least one question.")

    await db.execute(delete(ConceptRelationship).where(ConceptRelationship.assessment_id == assessment.id))
    await db.execute(delete(Misconception).where(Misconception.assessment_id == assessment.id))
    await db.execute(delete(AssessmentQuestion).where(AssessmentQuestion.assessment_id == assessment.id))
    await db.execute(delete(Concept).where(Concept.assessment_id == assessment.id))

    objectives = list(
        (
            await db.scalars(
                select(AssessmentObjective)
                .where(AssessmentObjective.assessment_id == assessment.id)
                .order_by(AssessmentObjective.position)
            )
        ).all()
    )
    by_key: dict[str, Concept] = {}
    for position, item in enumerate(concepts):
        objective_id = None
        index = getattr(item, "objective_index", None)
        if isinstance(index, int) and 0 <= index < len(objectives):
            objective_id = objectives[index].id
        concept = Concept(
            assessment_id=assessment.id,
            objective_id=objective_id,
            key=item.key.strip(),
            name=item.name.strip(),
            description=(item.description or "").strip(),
            expected_explanation=(item.expected_explanation or "").strip(),
            strong_indicators=list(item.strong_indicators or []),
            partial_indicators=list(item.partial_indicators or []),
            probe_question=(item.probe_question or "").strip(),
            probe_reason=(item.probe_reason or "").strip(),
            position=position,
        )
        db.add(concept)
        by_key[concept.key] = concept
    await db.flush()

    for item in relationships:
        db.add(
            ConceptRelationship(
                assessment_id=assessment.id,
                from_concept_id=by_key[item.from_key].id,
                to_concept_id=by_key[item.to_key].id,
                relation=item.relation,
                description=(item.description or "").strip(),
            )
        )
    for item in misconceptions:
        concept = by_key.get(item.concept_key) if item.concept_key else None
        db.add(
            Misconception(
                assessment_id=assessment.id,
                concept_id=concept.id if concept else None,
                key=item.key.strip(),
                name=item.name.strip(),
                description=(item.description or "").strip(),
                indicators=list(item.indicators or []),
                intervention=(item.intervention or "").strip(),
            )
        )
    for position, item in enumerate(questions):
        linked = [key for key in item.concept_keys if key in by_key] or list(by_key)
        db.add(
            AssessmentQuestion(
                assessment_id=assessment.id,
                prompt=item.prompt.strip(),
                position=position,
                concept_keys=linked,
            )
        )
    assessment.criteria = [item.strip() for item in criteria if item and item.strip()]
    assessment.updated_at = utcnow()
    await db.flush()


async def generate_model(db: AsyncSession, teacher: User, assessment_id: uuid.UUID):
    assessment = await _owned(db, assessment_id, teacher)
    _ensure_draft(assessment)
    objectives = list(
        (
            await db.scalars(
                select(AssessmentObjective)
                .where(AssessmentObjective.assessment_id == assessment.id)
                .order_by(AssessmentObjective.position)
            )
        ).all()
    )
    if not objectives:
        raise AppError(422, "Add at least one learning objective before generating a concept model.")
    draft = await generate_concept_model(
        assessment.topic,
        [item.text for item in objectives],
        assessment.grade_level,
        assessment.instructions or "",
    )
    await _write_model(
        db,
        assessment,
        concepts=draft.concepts,
        relationships=draft.relationships,
        misconceptions=draft.misconceptions,
        questions=draft.questions,
        criteria=draft.criteria,
    )
    loaded = await _reload(db, assessment)
    return loaded, draft.warning or "", draft.provider


async def replace_concept_model(
    db: AsyncSession,
    teacher: User,
    assessment_id: uuid.UUID,
    data: ConceptModelIn,
) -> Assessment:
    assessment = await _owned(db, assessment_id, teacher)
    _ensure_draft(assessment)
    await _write_model(
        db,
        assessment,
        concepts=data.concepts,
        relationships=data.relationships,
        misconceptions=data.misconceptions,
        questions=data.questions,
        criteria=data.criteria,
    )
    return await _reload(db, assessment)


async def publish_assessment(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> Assessment:
    assessment = await _owned(db, assessment_id, teacher)
    if assessment.status != AssessmentStatus.draft:
        raise AppError(409, "Only a draft assessment can be published.")
    objectives = await db.scalar(
        select(func.count()).select_from(AssessmentObjective).where(AssessmentObjective.assessment_id == assessment.id)
    )
    concepts = await db.scalar(select(func.count()).select_from(Concept).where(Concept.assessment_id == assessment.id))
    questions = await db.scalar(
        select(func.count()).select_from(AssessmentQuestion).where(AssessmentQuestion.assessment_id == assessment.id)
    )
    if not objectives or not concepts or not questions:
        raise AppError(409, "Publish requires at least one objective, one concept, and one question.")
    now = utcnow()
    assessment.status = AssessmentStatus.published
    assessment.published_at = now
    assessment.updated_at = now
    await db.flush()
    return await _reload(db, assessment)


async def close_assessment(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> Assessment:
    assessment = await _owned(db, assessment_id, teacher)
    if assessment.status != AssessmentStatus.published:
        raise AppError(409, "Only a published assessment can be closed.")
    now = utcnow()
    assessment.status = AssessmentStatus.closed
    assessment.closed_at = now
    assessment.updated_at = now
    await db.flush()
    return await _reload(db, assessment)


async def delete_assessment(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> None:
    assessment = await _owned(db, assessment_id, teacher)
    if assessment.status != AssessmentStatus.draft:
        raise AppError(409, "Only a draft assessment can be deleted.")
    await db.execute(delete(Assessment).where(Assessment.id == assessment.id))
    await db.flush()
