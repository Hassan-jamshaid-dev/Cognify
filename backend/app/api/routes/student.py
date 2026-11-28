import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_student
from app.database.session import get_db
from app.models.tables import User
from app.schemas.dto import (
    AssignmentDetail,
    AssignmentSummary,
    ProgressOut,
    ResponseIn,
    StudentClassroom,
    StudentDashboard,
    SubmissionState,
)
from app.services import submission_service
from app.services.serialize import assignment_detail

router = APIRouter(prefix="/api/student", tags=["student"])


@router.get("/dashboard", response_model=StudentDashboard)
async def dashboard(
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> StudentDashboard:
    return await submission_service.student_dashboard(db, student)


@router.get("/classrooms", response_model=list[StudentClassroom])
async def classrooms(
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> list[StudentClassroom]:
    return await submission_service.student_classrooms(db, student)


@router.get("/assignments", response_model=list[AssignmentSummary])
async def assignments(
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> list[AssignmentSummary]:
    return await submission_service.student_assignments(db, student)


@router.get("/assignments/{assessment_id}", response_model=AssignmentDetail)
async def assignment_detail_route(
    assessment_id: uuid.UUID,
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> AssignmentDetail:
    assessment, submission = await submission_service.student_assignment(db, student, assessment_id)
    return assignment_detail(assessment, submission)


@router.post("/assignments/{assessment_id}/responses", response_model=SubmissionState)
async def submit(
    assessment_id: uuid.UUID,
    data: ResponseIn,
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> SubmissionState:
    submission = await submission_service.submit_response(db, student, assessment_id, data.text)
    return submission_service.state_for(submission)


@router.get("/submissions/{submission_id}", response_model=SubmissionState)
async def submission_state(
    submission_id: uuid.UUID,
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> SubmissionState:
    submission = await submission_service.get_student_submission(db, student, submission_id)
    return submission_service.state_for(submission)


@router.get("/progress", response_model=ProgressOut)
async def progress(
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> ProgressOut:
    return await submission_service.student_progress(db, student)
