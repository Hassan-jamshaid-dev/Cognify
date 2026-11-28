import secrets
import uuid

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.models.enums import UserRole
from app.models.tables import Classroom, ClassroomEnrollment, Submission, User, utcnow
from app.schemas.dto import ClassroomIn, ClassroomUpdate, JoinIn
from app.services.loading import classroom_detail_options, classroom_summary_options

JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _new_code() -> str:
    return "".join(secrets.choice(JOIN_ALPHABET) for _ in range(6))


async def _load(db: AsyncSession, classroom_id: uuid.UUID, *, detail: bool) -> Classroom | None:
    options = classroom_detail_options() if detail else classroom_summary_options()
    result = await db.execute(
        select(Classroom).where(Classroom.id == classroom_id).options(*options).execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def _require_visible(db: AsyncSession, classroom_id: uuid.UUID, user: User, *, detail: bool) -> Classroom:
    classroom = await _load(db, classroom_id, detail=detail)
    if classroom is None:
        raise AppError(404, "Classroom not found.")
    if user.role == UserRole.teacher:
        if classroom.teacher_id != user.id:
            raise AppError(404, "Classroom not found.")
        return classroom
    enrolled = any(item.student_id == user.id for item in classroom.enrollments)
    if not enrolled:
        raise AppError(404, "Classroom not found.")
    return classroom


async def _unused_code(db: AsyncSession) -> str:
    for _ in range(8):
        code = _new_code()
        taken = await db.scalar(select(Classroom.id).where(Classroom.join_code == code))
        if taken is None:
            return code
    raise AppError(500, "Could not create a classroom.")


async def _as_detail(db: AsyncSession, classroom: Classroom) -> Classroom:
    db.expire(classroom, ["teacher", "enrollments", "assessments"])
    loaded = await _load(db, classroom.id, detail=True)
    if loaded is None:
        raise AppError(404, "Classroom not found.")
    return loaded


async def create_classroom(
    db: AsyncSession,
    teacher: User,
    data: ClassroomIn,
    *,
    join_code: str | None = None,
    is_demo: bool = False,
) -> Classroom:
    now = utcnow()
    if join_code:
        code = join_code.strip().upper()
        if not 4 <= len(code) <= 12:
            raise AppError(422, "Join codes must be 4 to 12 characters.")
        taken = await db.scalar(select(Classroom.id).where(Classroom.join_code == code))
        if taken is not None:
            raise AppError(409, "That join code is already in use.")
    else:
        code = await _unused_code(db)
    classroom = Classroom(
        teacher_id=teacher.id,
        name=data.name.strip(),
        description=data.description.strip(),
        subject=data.subject.strip(),
        grade_level=data.grade_level.strip(),
        join_code=code,
        archived=False,
        is_demo=is_demo,
        created_at=now,
        updated_at=now,
    )
    db.add(classroom)
    try:
        await db.flush()
    except IntegrityError as exc:
        raise AppError(409, "That join code is already in use.") from exc
    loaded = await _load(db, classroom.id, detail=False)
    if loaded is None:
        raise AppError(404, "Classroom not found.")
    return loaded


async def list_classrooms(db: AsyncSession, user: User) -> list[Classroom]:
    if user.role == UserRole.teacher:
        stmt = (
            select(Classroom)
            .where(Classroom.teacher_id == user.id)
            .options(*classroom_summary_options())
            .order_by(Classroom.created_at.desc())
        )
        return list((await db.scalars(stmt)).unique().all())
    stmt = (
        select(Classroom)
        .join(ClassroomEnrollment, ClassroomEnrollment.classroom_id == Classroom.id)
        .where(ClassroomEnrollment.student_id == user.id)
        .options(*classroom_summary_options())
        .order_by(Classroom.created_at.desc())
    )
    return list((await db.scalars(stmt)).unique().all())


async def get_classroom(db: AsyncSession, user: User, classroom_id: uuid.UUID) -> Classroom:
    return await _require_visible(db, classroom_id, user, detail=True)


async def update_classroom(db: AsyncSession, teacher: User, classroom_id: uuid.UUID, data: ClassroomUpdate) -> Classroom:
    classroom = await _require_visible(db, classroom_id, teacher, detail=False)
    if data.name is not None:
        classroom.name = data.name.strip()
    if data.description is not None:
        classroom.description = data.description.strip()
    if data.subject is not None:
        classroom.subject = data.subject.strip()
    if data.grade_level is not None:
        classroom.grade_level = data.grade_level.strip()
    classroom.updated_at = utcnow()
    await db.flush()
    return await _as_detail(db, classroom)


async def archive_classroom(db: AsyncSession, teacher: User, classroom_id: uuid.UUID) -> Classroom:
    classroom = await _require_visible(db, classroom_id, teacher, detail=False)
    classroom.archived = True
    classroom.updated_at = utcnow()
    await db.flush()
    return await _as_detail(db, classroom)


async def delete_classroom(db: AsyncSession, teacher: User, classroom_id: uuid.UUID) -> None:
    classroom = await _require_visible(db, classroom_id, teacher, detail=False)
    submissions = await db.scalar(
        select(func.count()).select_from(Submission).where(Submission.classroom_id == classroom.id)
    )
    if submissions:
        raise AppError(409, "This classroom has student submissions, so it cannot be deleted.")
    await db.execute(delete(Classroom).where(Classroom.id == classroom.id))
    await db.flush()


async def join_classroom(db: AsyncSession, student: User, data: JoinIn) -> Classroom:
    code = data.code.strip().upper()
    classroom = await db.scalar(select(Classroom).where(func.upper(Classroom.join_code) == code))
    if classroom is None or classroom.archived:
        raise AppError(404, "That join code is not valid.")
    existing = await db.scalar(
        select(ClassroomEnrollment).where(
            ClassroomEnrollment.classroom_id == classroom.id,
            ClassroomEnrollment.student_id == student.id,
        )
    )
    if existing is None:
        db.add(
            ClassroomEnrollment(
                classroom_id=classroom.id,
                student_id=student.id,
                created_at=utcnow(),
            )
        )
        await db.flush()
    loaded = await _load(db, classroom.id, detail=False)
    if loaded is None:
        raise AppError(404, "Classroom not found.")
    return loaded


async def leave_classroom(db: AsyncSession, student: User, classroom_id: uuid.UUID) -> None:
    classroom = await db.get(Classroom, classroom_id)
    if classroom is None:
        raise AppError(404, "Classroom not found.")
    result = await db.execute(
        delete(ClassroomEnrollment).where(
            ClassroomEnrollment.classroom_id == classroom.id,
            ClassroomEnrollment.student_id == student.id,
        )
    )
    if result.rowcount == 0:
        raise AppError(404, "Classroom not found.")
    await db.flush()


async def list_students(db: AsyncSession, teacher: User, classroom_id: uuid.UUID) -> list[ClassroomEnrollment]:
    classroom = await _require_visible(db, classroom_id, teacher, detail=True)
    return sorted(classroom.enrollments, key=lambda item: item.student.full_name.lower())


async def remove_student(db: AsyncSession, teacher: User, classroom_id: uuid.UUID, student_id: uuid.UUID) -> None:
    classroom = await _require_visible(db, classroom_id, teacher, detail=False)
    result = await db.execute(
        delete(ClassroomEnrollment).where(
            ClassroomEnrollment.classroom_id == classroom.id,
            ClassroomEnrollment.student_id == student_id,
        )
    )
    if result.rowcount == 0:
        raise AppError(404, "Student not found.")
    await db.flush()
