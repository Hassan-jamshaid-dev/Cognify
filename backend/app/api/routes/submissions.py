import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_teacher
from app.database.session import get_db
from app.models.tables import User
from app.schemas.dto import EvaluationOut, EvidenceOut, ReviewIn
from app.services import submission_service
from app.services.serialize import evidence_out

router = APIRouter(tags=["evidence"])


@router.get("/api/submissions/{submission_id}/evidence", response_model=EvidenceOut)
async def evidence(
    submission_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> EvidenceOut:
    submission = await submission_service.get_evidence(db, teacher, submission_id)
    return evidence_out(submission)


@router.post("/api/evaluations/{evaluation_id}/review", response_model=EvaluationOut)
async def review(
    evaluation_id: uuid.UUID,
    data: ReviewIn,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> EvaluationOut:
    return await submission_service.review_evaluation(db, teacher, evaluation_id, data)
