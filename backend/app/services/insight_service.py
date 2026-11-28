import uuid
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.engines.classroom_analyzer import EvidenceRow, analyze_classroom
from app.core.errors import AppError
from app.models.enums import AssessmentStatus, EvidenceStatus, SubmissionStatus
from app.models.tables import (
    Assessment,
    Classroom,
    ClassroomEnrollment,
    ConceptEvaluation,
    Submission,
    User,
)
from app.schemas.dto import (
    ActivityItem,
    AssessmentResults,
    ConceptInsightOut,
    ExampleOut,
    InsightReport,
    KeyInsight,
    LegendItem,
    ParticipationRow,
    PatternOut,
    RecentResult,
    StudentExample,
    TeacherDashboard,
)
from app.services.serialize import effective_status


def _quote(evaluation: ConceptEvaluation) -> str:
    summary = (evaluation.evidence_summary or "").strip()
    if summary:
        return summary[:400]
    responses = sorted(evaluation.submission.responses, key=lambda item: item.position)
    if responses:
        return responses[-1].text[:400]
    return ""


def _row(evaluation: ConceptEvaluation) -> EvidenceRow:
    status = effective_status(evaluation)
    misconception = evaluation.misconception if status == EvidenceStatus.misconception else None
    return EvidenceRow(
        concept_id=str(evaluation.concept_id),
        concept_name=evaluation.concept.name,
        description=evaluation.concept.description or "",
        probe_question=evaluation.concept.probe_question or "",
        status=status,
        student_name=evaluation.submission.student.full_name,
        quote=_quote(evaluation),
        submission_id=str(evaluation.submission_id),
        misconception_key=misconception.key if misconception else None,
        misconception_name=misconception.name if misconception else None,
        misconception_description=misconception.description if misconception else None,
        intervention=misconception.intervention if misconception else None,
    )


class _Scored:
    def __init__(self, assessment_id: uuid.UUID, classroom_id: uuid.UUID, row: EvidenceRow) -> None:
        self.assessment_id = assessment_id
        self.classroom_id = classroom_id
        self.row = row


async def _final_scores(db: AsyncSession, assessment_ids: list[uuid.UUID]) -> list[_Scored]:
    if not assessment_ids:
        return []
    result = await db.execute(
        select(ConceptEvaluation)
        .join(Submission, Submission.id == ConceptEvaluation.submission_id)
        .where(ConceptEvaluation.is_final.is_(True), Submission.assessment_id.in_(assessment_ids))
        .options(
            selectinload(ConceptEvaluation.concept),
            selectinload(ConceptEvaluation.misconception),
            selectinload(ConceptEvaluation.review),
            selectinload(ConceptEvaluation.submission).selectinload(Submission.student),
            selectinload(ConceptEvaluation.submission).selectinload(Submission.responses),
        )
    )
    scored: list[_Scored] = []
    for evaluation in result.scalars().unique().all():
        scored.append(
            _Scored(
                assessment_id=evaluation.submission.assessment_id,
                classroom_id=evaluation.submission.classroom_id,
                row=_row(evaluation),
            )
        )
    return scored


def _report(rows: list[EvidenceRow], *, classroom_id: uuid.UUID | None, assessment_id: uuid.UUID | None) -> InsightReport:
    report = analyze_classroom(rows)
    return InsightReport(
        classroom_id=classroom_id,
        assessment_id=assessment_id,
        headline=report.headline,
        detail=report.detail,
        focus_concept_name=report.focus_concept_name,
        concepts=[
            ConceptInsightOut(
                concept_id=uuid.UUID(item.concept_id),
                concept_name=item.concept_name,
                description=item.description,
                assessed_count=item.assessed_count,
                demonstrated=item.demonstrated,
                incomplete=item.incomplete,
                misconception=item.misconception,
                uncertain=item.uncertain,
                finding=item.finding,
                intervention=item.intervention,
                examples=[
                    ExampleOut(
                        student_name=example.student_name,
                        quote=example.quote,
                        status=example.status,
                        submission_id=uuid.UUID(example.submission_id),
                    )
                    for example in item.examples
                ],
            )
            for item in report.concepts
        ],
        patterns=[
            PatternOut(
                key=item.key,
                name=item.name,
                description=item.description,
                count=item.count,
                intervention=item.intervention,
                examples=[
                    ExampleOut(
                        student_name=example.student_name,
                        quote=example.quote,
                        status=example.status,
                        submission_id=uuid.UUID(example.submission_id),
                    )
                    for example in item.examples
                ],
            )
            for item in report.patterns
        ],
    )


async def _owned_assessment(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> Assessment:
    assessment = await db.get(Assessment, assessment_id)
    if assessment is None or assessment.teacher_id != teacher.id:
        raise AppError(404, "Assessment not found.")
    return assessment


async def assessment_insights(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> InsightReport:
    assessment = await _owned_assessment(db, teacher, assessment_id)
    scored = await _final_scores(db, [assessment.id])
    return _report([item.row for item in scored], classroom_id=assessment.classroom_id, assessment_id=assessment.id)


async def classroom_insights(db: AsyncSession, teacher: User, classroom_id: uuid.UUID) -> InsightReport:
    classroom = await db.get(Classroom, classroom_id)
    if classroom is None or classroom.teacher_id != teacher.id:
        raise AppError(404, "Classroom not found.")
    assessment_ids = list(
        (await db.scalars(select(Assessment.id).where(Assessment.classroom_id == classroom.id))).all()
    )
    scored = await _final_scores(db, assessment_ids)
    return _report([item.row for item in scored], classroom_id=classroom.id, assessment_id=None)


async def assessment_results(db: AsyncSession, teacher: User, assessment_id: uuid.UUID) -> AssessmentResults:
    assessment = await _owned_assessment(db, teacher, assessment_id)
    enrollments = list(
        (
            await db.scalars(
                select(ClassroomEnrollment)
                .where(ClassroomEnrollment.classroom_id == assessment.classroom_id)
                .options(selectinload(ClassroomEnrollment.student))
            )
        ).all()
    )
    submissions = list(
        (
            await db.scalars(
                select(Submission)
                .where(Submission.assessment_id == assessment.id)
                .options(selectinload(Submission.student))
            )
        ).all()
    )
    by_student = {item.student_id: item for item in submissions}
    rows: list[ParticipationRow] = []
    seen: set[uuid.UUID] = set()
    for enrollment in sorted(enrollments, key=lambda item: item.student.full_name.lower()):
        seen.add(enrollment.student_id)
        submission = by_student.get(enrollment.student_id)
        rows.append(
            ParticipationRow(
                student_id=enrollment.student_id,
                student_name=enrollment.student.full_name,
                status=submission.status.value if submission else "not_started",
                submission_id=submission.id if submission else None,
                completed_at=submission.completed_at if submission else None,
            )
        )
    for submission in submissions:
        if submission.student_id in seen:
            continue
        rows.append(
            ParticipationRow(
                student_id=submission.student_id,
                student_name=submission.student.full_name,
                status=submission.status.value,
                submission_id=submission.id,
                completed_at=submission.completed_at,
            )
        )
    return AssessmentResults(
        assessment_id=assessment.id,
        title=assessment.title,
        enrolled_count=len(enrollments),
        started_count=sum(1 for row in rows if row.submission_id is not None),
        completed_count=sum(1 for row in rows if row.status == SubmissionStatus.completed.value),
        participants=rows,
    )


def _when(submission: Submission):
    return submission.completed_at or submission.started_at


async def teacher_dashboard(db: AsyncSession, teacher: User) -> TeacherDashboard:
    classrooms = list(
        (
            await db.scalars(
                select(Classroom)
                .where(Classroom.teacher_id == teacher.id, Classroom.archived.is_(False))
                .options(selectinload(Classroom.enrollments), selectinload(Classroom.assessments))
            )
        )
        .unique()
        .all()
    )
    assessment_ids = [assessment.id for classroom in classrooms for assessment in classroom.assessments]
    classroom_by_id = {classroom.id: classroom for classroom in classrooms}
    open_count = sum(
        1
        for classroom in classrooms
        for assessment in classroom.assessments
        if assessment.status == AssessmentStatus.published
    )
    student_ids = {enrollment.student_id for classroom in classrooms for enrollment in classroom.enrollments}
    scored = await _final_scores(db, assessment_ids)
    submissions: list[Submission] = []
    if assessment_ids:
        submissions = list(
            (
                await db.scalars(
                    select(Submission)
                    .where(Submission.assessment_id.in_(assessment_ids))
                    .options(selectinload(Submission.student), selectinload(Submission.assessment))
                )
            )
            .unique()
            .all()
        )

    empty = TeacherDashboard(
        full_name=teacher.full_name,
        classroom_count=len(classrooms),
        student_count=len(student_ids),
        open_assessment_count=open_count,
        evidence_total=len(scored),
        evidence_demonstrated=sum(1 for item in scored if item.row.status == EvidenceStatus.demonstrated),
        focus_classroom_name=None,
        legend=[],
        key_insight=None,
        recent_results=[],
        student_example=None,
        recent_activity=[],
    )
    if not classrooms:
        return empty

    by_class: dict[uuid.UUID, list[_Scored]] = defaultdict(list)
    for item in scored:
        by_class[item.classroom_id].append(item)
    activity_at = {}
    for submission in submissions:
        stamp = _when(submission)
        current = activity_at.get(submission.classroom_id)
        if current is None or stamp > current:
            activity_at[submission.classroom_id] = stamp

    def sort_key(classroom: Classroom):
        gaps = sum(1 for item in by_class.get(classroom.id, []) if item.row.status != EvidenceStatus.demonstrated)
        latest = activity_at.get(classroom.id) or classroom.created_at
        return (gaps, latest)

    focus = max(classrooms, key=sort_key)
    focus_rows = [item.row for item in by_class.get(focus.id, [])]
    report = analyze_classroom(focus_rows)
    legend = [
        LegendItem(label=item.concept_name, demonstrated=item.demonstrated, assessed=item.assessed_count)
        for item in report.concepts[:6]
    ]
    focus_assessment_id = None
    class_scores = by_class.get(focus.id, [])
    if class_scores:
        grouped: dict[uuid.UUID, list[_Scored]] = defaultdict(list)
        for item in class_scores:
            grouped[item.assessment_id].append(item)
        focus_assessment_id = max(
            grouped,
            key=lambda key: sum(1 for item in grouped[key] if item.row.status != EvidenceStatus.demonstrated),
        )
    key = None
    if report.headline and report.focus_concept_name:
        key = KeyInsight(
            headline=report.headline,
            detail=report.detail or report.headline,
            concept_name=report.focus_concept_name,
            classroom_id=focus.id,
            assessment_id=focus_assessment_id,
        )

    grouped_subs: dict[uuid.UUID, list[Submission]] = defaultdict(list)
    for submission in submissions:
        grouped_subs[submission.assessment_id].append(submission)
    gaps_by_assessment: dict[uuid.UUID, int] = defaultdict(int)
    for item in scored:
        if item.row.status != EvidenceStatus.demonstrated:
            gaps_by_assessment[item.assessment_id] += 1
    recent_pairs = sorted(grouped_subs.items(), key=lambda pair: max(_when(item) for item in pair[1]), reverse=True)[:5]
    recent_results = []
    for assessment_id, items in recent_pairs:
        sample = items[0]
        classroom = classroom_by_id.get(sample.classroom_id)
        recent_results.append(
            RecentResult(
                assessment_id=assessment_id,
                title=sample.assessment.title,
                classroom_name=classroom.name if classroom else sample.assessment.title,
                occurred_at=max(_when(item) for item in items),
                gap_count=gaps_by_assessment.get(assessment_id, 0),
                submission_count=len(items),
            )
        )

    rank = {
        EvidenceStatus.misconception: 0,
        EvidenceStatus.incomplete: 1,
        EvidenceStatus.uncertain: 2,
    }
    examples = [item for item in scored if item.row.status in rank and item.row.quote]
    examples.sort(key=lambda item: rank[item.row.status])
    student_example = None
    if examples:
        chosen = examples[0]
        student_example = StudentExample(
            student_name=chosen.row.student_name,
            quote=chosen.row.quote,
            gap_label=f"{chosen.row.concept_name} · {chosen.row.status.value}",
            submission_id=uuid.UUID(chosen.row.submission_id),
            assessment_id=chosen.assessment_id,
        )
    activity = sorted(submissions, key=_when, reverse=True)[:8]
    recent_activity = [
        ActivityItem(
            student_name=item.student.full_name,
            assessment_title=item.assessment.title,
            occurred_at=_when(item),
            submission_id=item.id,
        )
        for item in activity
    ]
    empty.focus_classroom_name = focus.name
    empty.legend = legend
    empty.key_insight = key
    empty.recent_results = recent_results
    empty.student_example = student_example
    empty.recent_activity = recent_activity
    return empty
