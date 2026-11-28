import uuid

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.engines.evidence_evaluator import build_feedback
from app.ai.pipeline import analyze_response
from app.ai.schemas import ConceptInput, MisconceptionInput
from app.core.errors import AppError
from app.models.enums import AssessmentStatus, SubmissionStatus
from app.models.tables import (
    Assessment,
    Classroom,
    ClassroomEnrollment,
    Concept,
    ConceptEvaluation,
    ExtractedClaim,
    FollowUpQuestion,
    Misconception,
    Submission,
    SubmissionResponse,
    TeacherReview,
    User,
    utcnow,
)
from app.schemas.dto import (
    AssignmentSummary,
    FeedbackItemOut,
    ProgressOut,
    ReviewIn,
    StudentClassroom,
    StudentDashboard,
)
from app.services.loading import submission_options
from app.services.serialize import (
    assignment_summary,
    evaluation_out,
    feedback_items,
    student_classroom,
    submission_state,
)

_VISIBLE = (AssessmentStatus.published, AssessmentStatus.closed)


def _concept_input(concept: Concept) -> ConceptInput:
    return ConceptInput(
        key=concept.key,
        name=concept.name,
        description=concept.description or "",
        expected_explanation=concept.expected_explanation or "",
        strong_indicators=list(concept.strong_indicators or []),
        partial_indicators=list(concept.partial_indicators or []),
        probe_question=concept.probe_question or "",
        probe_reason=concept.probe_reason or "",
    )


def _misconception_input(item: Misconception) -> MisconceptionInput:
    return MisconceptionInput(
        key=item.key,
        concept_key=item.concept.key if item.concept else None,
        name=item.name,
        description=item.description or "",
        indicators=list(item.indicators or []),
        intervention=item.intervention or "",
    )


async def _load_submission(db: AsyncSession, submission_id: uuid.UUID) -> Submission | None:
    result = await db.execute(
        select(Submission)
        .where(Submission.id == submission_id)
        .options(*submission_options())
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def _enrolled(db: AsyncSession, student: User, classroom_id: uuid.UUID) -> bool:
    found = await db.scalar(
        select(ClassroomEnrollment.id).where(
            ClassroomEnrollment.classroom_id == classroom_id,
            ClassroomEnrollment.student_id == student.id,
        )
    )
    return found is not None


async def _visible_assessment(db: AsyncSession, student: User, assessment_id: uuid.UUID, *, for_analysis: bool) -> Assessment:
    from sqlalchemy.orm import selectinload

    options = [
        selectinload(Assessment.classroom),
        selectinload(Assessment.questions),
    ]
    if for_analysis:
        options.append(selectinload(Assessment.concepts))
        options.append(selectinload(Assessment.misconceptions).selectinload(Misconception.concept))
    result = await db.execute(select(Assessment).where(Assessment.id == assessment_id).options(*options))
    assessment = result.scalar_one_or_none()
    if assessment is None or assessment.status not in _VISIBLE:
        raise AppError(404, "Assessment not found.")
    if not await _enrolled(db, student, assessment.classroom_id):
        raise AppError(404, "Assessment not found.")
    return assessment


async def _student_work(db: AsyncSession, student: User):
    from sqlalchemy.orm import selectinload

    enrollments = list(
        (
            await db.scalars(
                select(ClassroomEnrollment)
                .where(ClassroomEnrollment.student_id == student.id)
                .options(selectinload(ClassroomEnrollment.classroom).selectinload(Classroom.teacher))
            )
        )
        .unique()
        .all()
    )
    classroom_ids = [item.classroom_id for item in enrollments]
    assessments: list[Assessment] = []
    if classroom_ids:
        assessments = list(
            (
                await db.scalars(
                    select(Assessment)
                    .where(Assessment.classroom_id.in_(classroom_ids), Assessment.status.in_(_VISIBLE))
                    .options(selectinload(Assessment.classroom))
                )
            )
            .unique()
            .all()
        )
    submissions = list(
        (await db.scalars(select(Submission).where(Submission.student_id == student.id))).all()
    )
    by_assessment = {item.assessment_id: item for item in submissions}
    return enrollments, assessments, by_assessment


def _unique_feedback(submissions: list[Submission], field: str) -> list[FeedbackItemOut]:
    seen: set[str] = set()
    items: list[FeedbackItemOut] = []
    for submission in submissions:
        if submission.status != SubmissionStatus.completed:
            continue
        for item in feedback_items(submission.feedback, field):
            if item.concept_name in seen:
                continue
            seen.add(item.concept_name)
            items.append(item)
    return items


async def student_dashboard(db: AsyncSession, student: User) -> StudentDashboard:
    enrollments, assessments, by_assessment = await _student_work(db, student)
    summaries = [assignment_summary(item, by_assessment.get(item.id)) for item in assessments]
    pending = [item for item in summaries if item.status in {"not_started", "awaiting_follow_up"}]
    completed = [item for item in summaries if item.status == "completed"]
    pending.sort(key=lambda item: (item.due_date is None, item.due_date or item.title, item.title))
    completed_subs = [by_assessment[item.assessment_id] for item in completed if item.assessment_id in by_assessment]
    completed.sort(
        key=lambda item: (
            by_assessment[item.assessment_id].completed_at is None,
            -(by_assessment[item.assessment_id].completed_at.timestamp() if by_assessment[item.assessment_id].completed_at else 0),
        )
    )
    return StudentDashboard(
        full_name=student.full_name,
        classrooms=[student_classroom(item) for item in enrollments],
        pending=pending,
        completed=completed,
        revisit=_unique_feedback(completed_subs, "revisit"),
    )


async def student_classrooms(db: AsyncSession, student: User) -> list[StudentClassroom]:
    enrollments, _, _ = await _student_work(db, student)
    return [student_classroom(item) for item in enrollments]


async def student_assignments(db: AsyncSession, student: User) -> list[AssignmentSummary]:
    _, assessments, by_assessment = await _student_work(db, student)
    summaries = [assignment_summary(item, by_assessment.get(item.id)) for item in assessments]
    summaries.sort(key=lambda item: (item.due_date is None, item.due_date or item.title, item.title))
    return summaries


async def student_assignment(db: AsyncSession, student: User, assessment_id: uuid.UUID):
    assessment = await _visible_assessment(db, student, assessment_id, for_analysis=False)
    submission = await db.scalar(
        select(Submission.id).where(Submission.assessment_id == assessment.id, Submission.student_id == student.id)
    )
    loaded = await _load_submission(db, submission) if submission else None
    return assessment, loaded


async def student_progress(db: AsyncSession, student: User) -> ProgressOut:
    _, assessments, by_assessment = await _student_work(db, student)
    completed_assessments = [
        item for item in assessments if by_assessment.get(item.id) and by_assessment[item.id].status == SubmissionStatus.completed
    ]
    completed = [assignment_summary(item, by_assessment[item.id]) for item in completed_assessments]
    subs = [by_assessment[item.id] for item in completed_assessments]
    return ProgressOut(
        completed=completed,
        demonstrated=_unique_feedback(subs, "demonstrated"),
        revisit=_unique_feedback(subs, "revisit"),
    )


async def get_student_submission(db: AsyncSession, student: User, submission_id: uuid.UUID) -> Submission:
    submission = await _load_submission(db, submission_id)
    if submission is None or submission.student_id != student.id:
        raise AppError(404, "Submission not found.")
    return submission


async def submit_response(db: AsyncSession, student: User, assessment_id: uuid.UUID, text: str) -> Submission:
    cleaned = text.strip()
    if len(cleaned) < 2 or len(cleaned) > 5000:
        raise AppError(422, "Write between 2 and 5000 characters.")
    assessment = await _visible_assessment(db, student, assessment_id, for_analysis=True)
    # Read the concept model before an existing submission is reloaded. That reload uses
    # populate_existing and reaches this same assessment, which unloads these collections.
    concept_rows = sorted(assessment.concepts, key=lambda item: item.position)
    misconception_rows = list(assessment.misconceptions)
    concepts = [_concept_input(item) for item in concept_rows]
    misconceptions = [_misconception_input(item) for item in misconception_rows]
    by_concept = {item.key: item for item in concept_rows}
    by_misconception = {item.key: item for item in misconception_rows}
    existing = await db.scalar(
        select(Submission).where(Submission.assessment_id == assessment.id, Submission.student_id == student.id)
    )
    if existing is not None:
        existing = await _load_submission(db, existing.id)
    if existing is not None and existing.status == SubmissionStatus.completed:
        raise AppError(409, "This submission is already complete.")
    if existing is None and assessment.status == AssessmentStatus.closed:
        raise AppError(409, "This assessment is closed.")
    questions = sorted(assessment.questions, key=lambda item: item.position)
    if not questions:
        raise AppError(409, "This assessment has no question to answer.")

    prior_texts: list[str] = []
    follow_ups: list[FollowUpQuestion] = []
    pending: FollowUpQuestion | None = None
    if existing is not None:
        prior_texts = [item.text for item in sorted(existing.responses, key=lambda item: item.position)]
        follow_ups = list(existing.follow_ups)
        answered = {item.follow_up_id for item in existing.responses if item.follow_up_id}
        waiting = [item for item in sorted(follow_ups, key=lambda item: item.position) if item.id not in answered]
        if not waiting:
            raise AppError(409, "This submission is not waiting for an answer.")
        pending = waiting[0]

    probed = {item.concept.key for item in follow_ups if item.concept is not None}
    analysis = await analyze_response(
        combined_text="\n".join([*prior_texts, cleaned]),
        latest_response=cleaned,
        concepts=concepts,
        misconceptions=misconceptions,
        already_probed=probed,
        follow_ups_asked=len(follow_ups),
        max_follow_ups=assessment.max_follow_ups,
        grade_level=assessment.grade_level or "",
        original_question=questions[0].prompt,
    )

    submission = existing
    if submission is None:
        submission = Submission(
            assessment_id=assessment.id,
            student_id=student.id,
            classroom_id=assessment.classroom_id,
            status=SubmissionStatus.awaiting_follow_up,
            provider=analysis.provider,
            prompt_version=analysis.prompt_version,
            model_name=analysis.model_name,
            warning=analysis.warning or "",
            started_at=utcnow(),
        )
        db.add(submission)
        try:
            await db.flush()
        except IntegrityError as exc:
            raise AppError(409, "You already have a submission for this assessment.") from exc
        response = SubmissionResponse(
            submission_id=submission.id,
            question_id=questions[0].id,
            text=cleaned,
            position=0,
            created_at=utcnow(),
        )
    else:
        response = SubmissionResponse(
            submission_id=submission.id,
            follow_up_id=pending.id if pending else None,
            text=cleaned,
            position=len(prior_texts),
            created_at=utcnow(),
        )
    db.add(response)
    await db.flush()

    if existing is not None:
        await db.execute(
            update(ConceptEvaluation)
            .where(ConceptEvaluation.submission_id == submission.id, ConceptEvaluation.is_final.is_(True))
            .values(is_final=False)
        )

    for claim in analysis.claims:
        concept = by_concept.get(claim.concept_key) if claim.concept_key else None
        db.add(
            ExtractedClaim(
                submission_id=submission.id,
                response_id=response.id,
                concept_id=concept.id if concept else None,
                text=claim.text,
                classification=claim.classification,
                evidence=claim.evidence or "",
                created_at=utcnow(),
            )
        )
    round_number = len(follow_ups) + 1
    for judgement in analysis.concept_evaluations:
        concept = by_concept.get(judgement.concept_key)
        if concept is None:
            continue
        misconception = by_misconception.get(judgement.misconception_key) if judgement.misconception_key else None
        db.add(
            ConceptEvaluation(
                submission_id=submission.id,
                concept_id=concept.id,
                misconception_id=misconception.id if misconception else None,
                status=judgement.status,
                reasoning=judgement.reasoning or "",
                evidence_summary=judgement.evidence_summary or "",
                round_number=round_number,
                is_final=True,
                provider=analysis.provider,
                prompt_version=analysis.prompt_version,
                model_name=analysis.model_name or "",
                created_at=utcnow(),
            )
        )

    ask = bool(analysis.needs_follow_up and analysis.follow_up_question and analysis.target_concept_key in by_concept)
    if ask:
        db.add(
            FollowUpQuestion(
                submission_id=submission.id,
                concept_id=by_concept[analysis.target_concept_key].id,
                prompt=analysis.follow_up_question or "",
                reason=analysis.follow_up_reason or "",
                position=len(follow_ups),
                created_at=utcnow(),
            )
        )
        submission.status = SubmissionStatus.awaiting_follow_up
        submission.feedback = None
        submission.completed_at = None
    else:
        feedback = analysis.feedback or build_feedback(analysis.concept_evaluations, concepts, misconceptions)
        submission.status = SubmissionStatus.completed
        submission.feedback = feedback.model_dump()
        submission.completed_at = utcnow()
    submission.provider = analysis.provider
    submission.prompt_version = analysis.prompt_version
    submission.model_name = analysis.model_name or ""
    submission.warning = analysis.warning or ""
    await db.flush()
    db.expire(submission, ["responses", "follow_ups", "claims", "evaluations", "student", "assessment"])
    loaded = await _load_submission(db, submission.id)
    if loaded is None:
        raise RuntimeError("Submission disappeared after it was saved.")
    return loaded


async def get_evidence(db: AsyncSession, teacher: User, submission_id: uuid.UUID) -> Submission:
    submission = await _load_submission(db, submission_id)
    if submission is None or submission.assessment.teacher_id != teacher.id:
        raise AppError(404, "Submission not found.")
    return submission


async def review_evaluation(db: AsyncSession, teacher: User, evaluation_id: uuid.UUID, data: ReviewIn):
    from sqlalchemy.orm import selectinload

    result = await db.execute(
        select(ConceptEvaluation)
        .where(ConceptEvaluation.id == evaluation_id)
        .options(
            selectinload(ConceptEvaluation.concept),
            selectinload(ConceptEvaluation.misconception),
            selectinload(ConceptEvaluation.review),
            selectinload(ConceptEvaluation.submission).selectinload(Submission.assessment),
        )
    )
    evaluation = result.scalar_one_or_none()
    if evaluation is None or evaluation.submission.assessment.teacher_id != teacher.id:
        raise AppError(404, "Evaluation not found.")
    review = evaluation.review
    is_new = review is None
    if review is None:
        review = TeacherReview(
            evaluation_id=evaluation.id,
            teacher_id=teacher.id,
            corrected_status=None,
            note="",
            flagged=False,
            created_at=utcnow(),
            updated_at=utcnow(),
        )
        db.add(review)
    fields = data.model_fields_set
    if is_new or "flagged" in fields:
        review.flagged = data.flagged
    if is_new or "note" in fields:
        review.note = data.note.strip()
    if data.clear_correction:
        review.corrected_status = None
    elif "corrected_status" in fields:
        review.corrected_status = data.corrected_status
    review.teacher_id = teacher.id
    review.updated_at = utcnow()
    evaluation.review = review
    await db.flush()
    return evaluation_out(evaluation)


def state_for(submission: Submission):
    return submission_state(submission)
