from app.models.enums import AssessmentStatus, EvidenceStatus
from app.models.tables import (
    Assessment,
    Classroom,
    ClassroomEnrollment,
    Concept,
    ConceptEvaluation,
    Submission,
)
from app.schemas.dto import (
    AssessmentBrief,
    AssessmentOut,
    AssessmentSummary,
    AssignmentDetail,
    AssignmentSummary,
    ClaimOut,
    ClassroomDetail,
    ClassroomOut,
    ConceptOut,
    EvaluationOut,
    EvidenceOut,
    FeedbackItemOut,
    FeedbackOut,
    FollowUpOut,
    MisconceptionOut,
    ObjectiveOut,
    QuestionOut,
    RelationshipOut,
    ReviewOut,
    StudentBrief,
    StudentClassroom,
    StudentQuestion,
    SubmissionState,
    TranscriptItem,
    UserOut,
)
from app.models.tables import User


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        is_demo=user.is_demo,
    )


def classroom_out(classroom: Classroom, *, assessment_count: int | None = None) -> ClassroomOut:
    assessments = list(classroom.assessments)
    return ClassroomOut(
        id=classroom.id,
        name=classroom.name,
        description=classroom.description or "",
        subject=classroom.subject,
        grade_level=classroom.grade_level,
        join_code=classroom.join_code,
        archived=classroom.archived,
        is_demo=classroom.is_demo,
        student_count=len(classroom.enrollments),
        assessment_count=len(assessments) if assessment_count is None else assessment_count,
        created_at=classroom.created_at,
    )


def classroom_detail(classroom: Classroom, *, include_drafts: bool) -> ClassroomDetail:
    assessments = list(classroom.assessments)
    if not include_drafts:
        assessments = [item for item in assessments if item.status != AssessmentStatus.draft]
    assessments.sort(key=lambda item: item.updated_at, reverse=True)
    students = sorted(classroom.enrollments, key=lambda item: (item.student.full_name.lower(), item.created_at))
    base = classroom_out(classroom, assessment_count=len(assessments))
    return ClassroomDetail(
        **base.model_dump(),
        students=[
            StudentBrief(
                id=item.student.id,
                full_name=item.student.full_name,
                email=item.student.email,
                joined_at=item.created_at,
            )
            for item in students
        ],
        assessments=[
            AssessmentBrief(
                id=item.id,
                title=item.title,
                status=item.status,
                topic=item.topic,
                due_date=item.due_date,
                submission_count=len(item.submissions),
                updated_at=item.updated_at,
            )
            for item in assessments
        ],
    )


def assessment_summary(assessment: Assessment) -> AssessmentSummary:
    return AssessmentSummary(
        id=assessment.id,
        classroom_id=assessment.classroom_id,
        classroom_name=assessment.classroom.name,
        title=assessment.title,
        topic=assessment.topic,
        status=assessment.status,
        due_date=assessment.due_date,
        updated_at=assessment.updated_at,
        submission_count=len(assessment.submissions),
        enrolled_count=len(assessment.classroom.enrollments),
        is_demo=assessment.is_demo,
    )


def _concept_out(concept: Concept) -> ConceptOut:
    return ConceptOut(
        id=concept.id,
        key=concept.key,
        name=concept.name,
        description=concept.description or "",
        expected_explanation=concept.expected_explanation or "",
        strong_indicators=list(concept.strong_indicators or []),
        partial_indicators=list(concept.partial_indicators or []),
        probe_question=concept.probe_question or "",
        probe_reason=concept.probe_reason or "",
        position=concept.position,
        objective_id=concept.objective_id,
    )


def assessment_out(assessment: Assessment) -> AssessmentOut:
    concepts = sorted(assessment.concepts, key=lambda item: item.position)
    objectives = sorted(assessment.objectives, key=lambda item: item.position)
    questions = sorted(assessment.questions, key=lambda item: item.position)
    return AssessmentOut(
        id=assessment.id,
        classroom_id=assessment.classroom_id,
        classroom_name=assessment.classroom.name,
        title=assessment.title,
        description=assessment.description or "",
        subject=assessment.subject or "",
        topic=assessment.topic or "",
        grade_level=assessment.grade_level or "",
        instructions=assessment.instructions or "",
        due_date=assessment.due_date,
        status=assessment.status,
        max_follow_ups=assessment.max_follow_ups,
        criteria=list(assessment.criteria or []),
        is_demo=assessment.is_demo,
        created_at=assessment.created_at,
        updated_at=assessment.updated_at,
        published_at=assessment.published_at,
        objectives=[ObjectiveOut(id=item.id, text=item.text, position=item.position) for item in objectives],
        concepts=[_concept_out(item) for item in concepts],
        relationships=[
            RelationshipOut(
                id=item.id,
                from_key=item.from_concept.key,
                to_key=item.to_concept.key,
                relation=item.relation,
                description=item.description or "",
            )
            for item in assessment.relationships
        ],
        misconceptions=[
            MisconceptionOut(
                id=item.id,
                key=item.key,
                concept_key=item.concept.key if item.concept else None,
                name=item.name,
                description=item.description or "",
                indicators=list(item.indicators or []),
                intervention=item.intervention or "",
            )
            for item in assessment.misconceptions
        ],
        questions=[
            QuestionOut(
                id=item.id,
                prompt=item.prompt,
                position=item.position,
                concept_keys=list(item.concept_keys or []),
            )
            for item in questions
        ],
        submission_count=len(assessment.submissions),
        enrolled_count=len(assessment.classroom.enrollments),
    )


def feedback_out(payload: dict | None) -> FeedbackOut | None:
    if not payload:
        return None
    return FeedbackOut.model_validate(payload)


def transcript_for(submission: Submission) -> list[TranscriptItem]:
    questions = {item.id: item.prompt for item in submission.assessment.questions}
    follow_ups = {item.id: item for item in submission.follow_ups}
    items: list[TranscriptItem] = []
    answered: set = set()
    for response in sorted(submission.responses, key=lambda item: item.position):
        if response.question_id:
            prompt = questions.get(response.question_id)
            if prompt:
                items.append(TranscriptItem(role="question", text=prompt))
        elif response.follow_up_id:
            follow_up = follow_ups.get(response.follow_up_id)
            if follow_up is not None:
                items.append(TranscriptItem(role="follow_up", text=follow_up.prompt, pending=False))
                answered.add(follow_up.id)
        items.append(TranscriptItem(role="student", text=response.text))
    for follow_up in sorted(submission.follow_ups, key=lambda item: item.position):
        if follow_up.id not in answered:
            items.append(TranscriptItem(role="follow_up", text=follow_up.prompt, pending=True))
    return items


def submission_state(submission: Submission) -> SubmissionState:
    return SubmissionState(
        submission_id=submission.id,
        assessment_id=submission.assessment_id,
        title=submission.assessment.title,
        status=submission.status,
        transcript=transcript_for(submission),
        feedback=feedback_out(submission.feedback),
        warning=submission.warning or "",
    )


def assignment_status(assessment: Assessment, submission: Submission | None) -> str:
    if submission is None:
        if assessment.status == AssessmentStatus.closed:
            return "closed"
        return "not_started"
    return submission.status.value


def assignment_summary(assessment: Assessment, submission: Submission | None) -> AssignmentSummary:
    return AssignmentSummary(
        assessment_id=assessment.id,
        classroom_id=assessment.classroom_id,
        classroom_name=assessment.classroom.name,
        title=assessment.title,
        topic=assessment.topic,
        due_date=assessment.due_date,
        status=assignment_status(assessment, submission),
        submission_id=submission.id if submission else None,
        is_demo=assessment.is_demo,
    )


def assignment_detail(assessment: Assessment, submission: Submission | None) -> AssignmentDetail:
    questions = sorted(assessment.questions, key=lambda item: item.position)
    return AssignmentDetail(
        assessment_id=assessment.id,
        classroom_name=assessment.classroom.name,
        title=assessment.title,
        topic=assessment.topic,
        instructions=assessment.instructions or "",
        due_date=assessment.due_date,
        questions=[StudentQuestion(id=item.id, prompt=item.prompt) for item in questions],
        submission_id=submission.id if submission else None,
        submission_status=submission.status if submission else None,
        transcript=transcript_for(submission) if submission else [],
        feedback=feedback_out(submission.feedback) if submission else None,
    )


def effective_status(evaluation: ConceptEvaluation) -> EvidenceStatus:
    review = evaluation.review
    if review is not None and review.corrected_status is not None:
        return review.corrected_status
    return evaluation.status


def evaluation_out(evaluation: ConceptEvaluation) -> EvaluationOut:
    review = evaluation.review
    return EvaluationOut(
        id=evaluation.id,
        concept_name=evaluation.concept.name,
        status=evaluation.status,
        effective_status=effective_status(evaluation),
        reasoning=evaluation.reasoning or "",
        evidence_summary=evaluation.evidence_summary or "",
        misconception_name=evaluation.misconception.name if evaluation.misconception else None,
        round_number=evaluation.round_number,
        review=None
        if review is None
        else ReviewOut(
            corrected_status=review.corrected_status,
            note=review.note or "",
            flagged=review.flagged,
        ),
    )


def evidence_out(submission: Submission) -> EvidenceOut:
    answers = {item.follow_up_id: item.text for item in submission.responses if item.follow_up_id}
    evaluations = [item for item in submission.evaluations if item.is_final]
    evaluations.sort(key=lambda item: (item.concept.position, item.round_number))
    claims = sorted(submission.claims, key=lambda item: item.created_at)
    return EvidenceOut(
        submission_id=submission.id,
        assessment_id=submission.assessment_id,
        assessment_title=submission.assessment.title,
        student_id=submission.student_id,
        student_name=submission.student.full_name,
        status=submission.status,
        warning=submission.warning or "",
        provider=submission.provider or "",
        prompt_version=submission.prompt_version or "",
        model_name=submission.model_name or "",
        started_at=submission.started_at,
        completed_at=submission.completed_at,
        responses=transcript_for(submission),
        follow_ups=[
            FollowUpOut(
                id=item.id,
                prompt=item.prompt,
                reason=item.reason or "",
                concept_name=item.concept.name if item.concept else None,
                answer=answers.get(item.id),
            )
            for item in sorted(submission.follow_ups, key=lambda row: row.position)
        ],
        claims=[
            ClaimOut(
                id=item.id,
                text=item.text,
                concept_name=item.concept.name if item.concept else None,
                classification=item.classification,
                evidence=item.evidence or "",
            )
            for item in claims
        ],
        evaluations=[evaluation_out(item) for item in evaluations],
        feedback=feedback_out(submission.feedback),
    )


def student_classroom(enrollment: ClassroomEnrollment) -> StudentClassroom:
    classroom = enrollment.classroom
    return StudentClassroom(
        id=classroom.id,
        name=classroom.name,
        description=classroom.description or "",
        subject=classroom.subject,
        grade_level=classroom.grade_level,
        teacher_name=classroom.teacher.full_name,
        joined_at=enrollment.created_at,
    )


def feedback_items(payload: dict | None, field: str) -> list[FeedbackItemOut]:
    parsed = feedback_out(payload)
    if parsed is None:
        return []
    return list(getattr(parsed, field))
