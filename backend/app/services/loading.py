from sqlalchemy.orm import selectinload

from app.models.tables import (
    Assessment,
    AssessmentQuestion,
    Classroom,
    ClassroomEnrollment,
    ConceptEvaluation,
    ConceptRelationship,
    ExtractedClaim,
    FollowUpQuestion,
    Misconception,
    Submission,
    SubmissionResponse,
)


def classroom_summary_options():
    return (
        selectinload(Classroom.enrollments),
        selectinload(Classroom.assessments),
    )


def classroom_detail_options():
    return (
        selectinload(Classroom.teacher),
        selectinload(Classroom.enrollments).selectinload(ClassroomEnrollment.student),
        selectinload(Classroom.assessments).selectinload(Assessment.submissions),
    )


def assessment_list_options():
    return (
        selectinload(Assessment.classroom).selectinload(Classroom.enrollments),
        selectinload(Assessment.submissions),
    )


def assessment_detail_options():
    return (
        selectinload(Assessment.classroom).selectinload(Classroom.enrollments),
        selectinload(Assessment.objectives),
        selectinload(Assessment.concepts),
        selectinload(Assessment.relationships).selectinload(ConceptRelationship.from_concept),
        selectinload(Assessment.relationships).selectinload(ConceptRelationship.to_concept),
        selectinload(Assessment.misconceptions).selectinload(Misconception.concept),
        selectinload(Assessment.questions),
        selectinload(Assessment.submissions),
    )


def submission_options():
    return (
        selectinload(Submission.student),
        selectinload(Submission.assessment).selectinload(Assessment.classroom),
        selectinload(Submission.assessment).selectinload(Assessment.questions),
        selectinload(Submission.responses).selectinload(SubmissionResponse.question),
        selectinload(Submission.follow_ups).selectinload(FollowUpQuestion.concept),
        selectinload(Submission.claims).selectinload(ExtractedClaim.concept),
        selectinload(Submission.evaluations).selectinload(ConceptEvaluation.concept),
        selectinload(Submission.evaluations).selectinload(ConceptEvaluation.misconception),
        selectinload(Submission.evaluations).selectinload(ConceptEvaluation.review),
    )
