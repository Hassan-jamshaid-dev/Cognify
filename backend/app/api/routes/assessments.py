import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_teacher
from app.database.session import get_db
from app.models.enums import AssessmentStatus
from app.models.tables import User
from app.schemas.dto import (
    AssessmentIn,
    AssessmentOut,
    AssessmentResults,
    AssessmentSummary,
    AssessmentUpdate,
    ConceptModelIn,
    GeneratedModelOut,
    InsightReport,
    ObjectiveIn,
)
from app.services import assessment_service, insight_service
from app.services.serialize import assessment_out, assessment_summary

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


@router.post("", response_model=AssessmentOut)
async def create_assessment(
    data: AssessmentIn,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.create_assessment(db, teacher, data)
    return assessment_out(assessment)


@router.get("", response_model=list[AssessmentSummary])
async def list_assessments(
    classroom_id: uuid.UUID | None = None,
    status: AssessmentStatus | None = None,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> list[AssessmentSummary]:
    rows = await assessment_service.list_assessments(db, teacher, classroom_id=classroom_id, status=status)
    return [assessment_summary(item) for item in rows]


@router.get("/{assessment_id}", response_model=AssessmentOut)
async def get_assessment(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.get_assessment(db, teacher, assessment_id)
    return assessment_out(assessment)


@router.patch("/{assessment_id}", response_model=AssessmentOut)
async def update_assessment(
    assessment_id: uuid.UUID,
    data: AssessmentUpdate,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.update_assessment(db, teacher, assessment_id, data)
    return assessment_out(assessment)


@router.put("/{assessment_id}/objectives", response_model=AssessmentOut)
async def replace_objectives(
    assessment_id: uuid.UUID,
    data: ObjectiveIn,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.replace_objectives(db, teacher, assessment_id, data)
    return assessment_out(assessment)


@router.post("/{assessment_id}/generate-concept-model", response_model=GeneratedModelOut)
async def generate_concept_model(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> GeneratedModelOut:
    assessment, warning, provider = await assessment_service.generate_model(db, teacher, assessment_id)
    return GeneratedModelOut(assessment=assessment_out(assessment), warning=warning, provider=provider)


@router.put("/{assessment_id}/concept-model", response_model=AssessmentOut)
async def replace_concept_model(
    assessment_id: uuid.UUID,
    data: ConceptModelIn,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.replace_concept_model(db, teacher, assessment_id, data)
    return assessment_out(assessment)


@router.post("/{assessment_id}/publish", response_model=AssessmentOut)
async def publish_assessment(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.publish_assessment(db, teacher, assessment_id)
    return assessment_out(assessment)


@router.post("/{assessment_id}/close", response_model=AssessmentOut)
async def close_assessment(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentOut:
    assessment = await assessment_service.close_assessment(db, teacher, assessment_id)
    return assessment_out(assessment)


@router.delete("/{assessment_id}", status_code=204)
async def delete_assessment(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await assessment_service.delete_assessment(db, teacher, assessment_id)
    return Response(status_code=204)


@router.get("/{assessment_id}/results", response_model=AssessmentResults)
async def assessment_results(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> AssessmentResults:
    return await insight_service.assessment_results(db, teacher, assessment_id)


@router.get("/{assessment_id}/insights", response_model=InsightReport)
async def assessment_insights(
    assessment_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> InsightReport:
    return await insight_service.assessment_insights(db, teacher, assessment_id)
