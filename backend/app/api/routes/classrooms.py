import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, require_student, require_teacher
from app.database.session import get_db
from app.models.enums import UserRole
from app.models.tables import User
from app.schemas.dto import ClassroomDetail, ClassroomIn, ClassroomOut, ClassroomUpdate, JoinIn, StudentBrief
from app.services import classroom_service
from app.services.serialize import classroom_detail, classroom_out

router = APIRouter(prefix="/api/classrooms", tags=["classrooms"])


@router.post("", response_model=ClassroomOut)
async def create_classroom(
    data: ClassroomIn,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> ClassroomOut:
    classroom = await classroom_service.create_classroom(db, teacher, data)
    return classroom_out(classroom)


@router.get("", response_model=list[ClassroomOut])
async def list_classrooms(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ClassroomOut]:
    classrooms = await classroom_service.list_classrooms(db, user)
    return [classroom_out(item) for item in classrooms]


@router.post("/join", response_model=ClassroomOut)
async def join_classroom(
    data: JoinIn,
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> ClassroomOut:
    classroom = await classroom_service.join_classroom(db, student, data)
    return classroom_out(classroom)


@router.get("/{classroom_id}", response_model=ClassroomDetail)
async def get_classroom(
    classroom_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ClassroomDetail:
    classroom = await classroom_service.get_classroom(db, user, classroom_id)
    return classroom_detail(classroom, include_drafts=user.role == UserRole.teacher)


@router.patch("/{classroom_id}", response_model=ClassroomDetail)
async def update_classroom(
    classroom_id: uuid.UUID,
    data: ClassroomUpdate,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> ClassroomDetail:
    classroom = await classroom_service.update_classroom(db, teacher, classroom_id, data)
    return classroom_detail(classroom, include_drafts=True)


@router.post("/{classroom_id}/archive", response_model=ClassroomDetail)
async def archive_classroom(
    classroom_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> ClassroomDetail:
    classroom = await classroom_service.archive_classroom(db, teacher, classroom_id)
    return classroom_detail(classroom, include_drafts=True)


@router.delete("/{classroom_id}", status_code=204)
async def delete_classroom(
    classroom_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await classroom_service.delete_classroom(db, teacher, classroom_id)
    return Response(status_code=204)


@router.post("/{classroom_id}/leave", status_code=204)
async def leave_classroom(
    classroom_id: uuid.UUID,
    student: User = Depends(require_student),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await classroom_service.leave_classroom(db, student, classroom_id)
    return Response(status_code=204)


@router.get("/{classroom_id}/students", response_model=list[StudentBrief])
async def list_students(
    classroom_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> list[StudentBrief]:
    enrollments = await classroom_service.list_students(db, teacher, classroom_id)
    return [
        StudentBrief(
            id=item.student.id,
            full_name=item.student.full_name,
            email=item.student.email,
            joined_at=item.created_at,
        )
        for item in enrollments
    ]


@router.delete("/{classroom_id}/students/{student_id}", status_code=204)
async def remove_student(
    classroom_id: uuid.UUID,
    student_id: uuid.UUID,
    teacher: User = Depends(require_teacher),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await classroom_service.remove_student(db, teacher, classroom_id, student_id)
    return Response(status_code=204)
