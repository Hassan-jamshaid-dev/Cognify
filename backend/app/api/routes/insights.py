import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_teacher
from app.database.session import get_db
from app.models.tables import User
from app.schemas.dto import InsightReport, TeacherDashboard
from app.services import insight_service

router = APIRouter(tags=["insights"])


@router.get("/api/teacher/dashboard", response_model=TeacherDashboard)
async def teacher_dashboard(
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> TeacherDashboard:
    return await insight_service.teacher_dashboard(db, teacher)


@router.get("/api/classrooms/{classroom_id}/insights", response_model=InsightReport)
async def classroom_insights(
    classroom_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> InsightReport:
    return await insight_service.classroom_insights(db, teacher, classroom_id)
