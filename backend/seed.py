"""Idempotent demo data. Recreates @cognify.dev accounts (also clears legacy @explainback.dev) through the app services."""

import asyncio
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, or_, select, update
from sqlalchemy.orm import selectinload

from app.database.session import SessionLocal
from app.demo_content import (
    AVERY_FOLLOW_UP,
    AVERY_INITIAL,
    CASEY,
    FORCES_OBJECTIVES,
    JORDAN,
    NEWTON_INSTRUCTIONS,
    NEWTON_OBJECTIVES,
    QUINN,
    RILEY_FOLLOW_UP,
    RILEY_INITIAL,
    SAM_FOLLOW_UP,
    SAM_INITIAL,
)
from app.models.enums import EvidenceStatus, UserRole
from app.models.tables import ConceptEvaluation, FollowUpQuestion, Submission, User
from app.schemas.dto import AssessmentIn, ClassroomIn, JoinIn, ObjectiveIn, RegisterIn
from app.services import assessment_service, auth_service, classroom_service, submission_service

PASSWORD = "Explain123!"


def _at(day, hour: int, minute: int) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=timezone.utc)


async def _register(db, email: str, full_name: str, role: UserRole) -> User:
    return await auth_service.register_user(
        db,
        RegisterIn(full_name=full_name, email=email, password=PASSWORD, role=role),
        is_demo=True,
    )


async def _submit(db, student: User, assessment_id, texts: list[str]) -> Submission:
    submission = None
    for text in texts:
        submission = await submission_service.submit_response(db, student, assessment_id, text)
    if submission is None:
        raise RuntimeError("A demo submission was not created.")
    return submission


async def _statuses(db, submission_id) -> dict[str, str]:
    result = await db.execute(
        select(ConceptEvaluation)
        .where(ConceptEvaluation.submission_id == submission_id, ConceptEvaluation.is_final.is_(True))
        .options(selectinload(ConceptEvaluation.concept))
    )
    return {item.concept.key: item.status.value for item in result.scalars().all()}


async def build(db) -> None:
    await db.execute(
        delete(User).where(
            or_(User.email.ilike("%@cognify.dev"), User.email.ilike("%@explainback.dev"))
        )
    )
    await db.flush()

    taylor = await _register(db, "taylor@cognify.dev", "Ms. Taylor", UserRole.teacher)
    morgan = await _register(db, "morgan@cognify.dev", "Morgan Ellis", UserRole.teacher)
    students = {
        "jordan": await _register(db, "jordan@cognify.dev", "Jordan Lee", UserRole.student),
        "sam": await _register(db, "sam@cognify.dev", "Sam Patel", UserRole.student),
        "riley": await _register(db, "riley@cognify.dev", "Riley Chen", UserRole.student),
        "avery": await _register(db, "avery@cognify.dev", "Avery Brooks", UserRole.student),
        "quinn": await _register(db, "quinn@cognify.dev", "Quinn Diaz", UserRole.student),
        "casey": await _register(db, "casey@cognify.dev", "Casey Nguyen", UserRole.student),
        "drew": await _register(db, "drew@cognify.dev", "Drew Alvarez", UserRole.student),
    }

    physics = await classroom_service.create_classroom(
        db,
        taylor,
        ClassroomIn(
            name="Period 2 Physics",
            description="Eighth-grade physics. Explanations are about ideas, not scores.",
            subject="Physics",
            grade_level="8",
        ),
        join_code="N1LAW2",
        is_demo=True,
    )
    science = await classroom_service.create_classroom(
        db,
        taylor,
        ClassroomIn(
            name="Period 4 Science",
            description="Eighth-grade science.",
            subject="Science",
            grade_level="8",
        ),
        join_code="P4SCI1",
        is_demo=True,
    )
    biology = await classroom_service.create_classroom(
        db,
        morgan,
        ClassroomIn(name="Biology 1", description="", subject="Biology", grade_level="9"),
        join_code="BIOL2A",
        is_demo=True,
    )

    for key in ("jordan", "sam", "riley", "avery", "quinn", "casey"):
        await classroom_service.join_classroom(db, students[key], JoinIn(code=physics.join_code))
    for key in ("drew", "riley", "avery"):
        await classroom_service.join_classroom(db, students[key], JoinIn(code=science.join_code))

    due = datetime.now(timezone.utc) + timedelta(days=7)
    newton = await assessment_service.create_assessment(
        db,
        taylor,
        AssessmentIn(
            title="Newton's First Law",
            description="Explain a passenger's motion when a car brakes.",
            classroom_id=physics.id,
            subject="Physics",
            topic="Newton's First Law",
            grade_level="8",
            instructions=NEWTON_INSTRUCTIONS,
            due_date=due,
            max_follow_ups=1,
        ),
        is_demo=True,
    )
    await assessment_service.replace_objectives(db, taylor, newton.id, ObjectiveIn(objectives=NEWTON_OBJECTIVES))
    newton, _warning, _provider = await assessment_service.generate_model(db, taylor, newton.id)
    newton = await assessment_service.publish_assessment(db, taylor, newton.id)

    draft = await assessment_service.create_assessment(
        db,
        taylor,
        AssessmentIn(
            title="Forces & Motion",
            description="Draft for the next class discussion.",
            classroom_id=physics.id,
            subject="Physics",
            topic="Forces & Motion",
            grade_level="8",
            instructions="Explain forces and motion in your own words.",
            max_follow_ups=1,
        ),
        is_demo=True,
    )
    await assessment_service.replace_objectives(db, taylor, draft.id, ObjectiveIn(objectives=FORCES_OBJECTIVES))

    jordan = await _submit(db, students["jordan"], newton.id, [JORDAN])
    sam = await _submit(db, students["sam"], newton.id, [SAM_INITIAL, SAM_FOLLOW_UP])
    riley = await _submit(db, students["riley"], newton.id, [RILEY_INITIAL, RILEY_FOLLOW_UP])
    avery = await _submit(db, students["avery"], newton.id, [AVERY_INITIAL, AVERY_FOLLOW_UP])
    quinn = await _submit(db, students["quinn"], newton.id, [QUINN])
    casey = await _submit(db, students["casey"], newton.id, [CASEY])

    today = datetime.now(timezone.utc).date()
    yesterday = today - timedelta(days=1)
    stamps = {
        jordan.id: _at(today, 15, 10),
        sam.id: _at(today, 17, 24),
        quinn.id: _at(today, 19, 5),
        avery.id: _at(today, 21, 40),
        riley.id: _at(yesterday, 16, 20),
        casey.id: _at(yesterday, 23, 5),
    }
    for submission_id, stamp in stamps.items():
        await db.execute(
            update(Submission)
            .where(Submission.id == submission_id)
            .values(started_at=stamp - timedelta(minutes=14), completed_at=stamp)
        )

    sam_rows = (
        await db.execute(
            select(FollowUpQuestion)
            .where(FollowUpQuestion.submission_id == sam.id)
            .options(selectinload(FollowUpQuestion.concept))
        )
    ).scalars().all()
    jordan_follow_ups = await db.scalar(
        select(FollowUpQuestion.id).where(FollowUpQuestion.submission_id == jordan.id)
    )
    sam_status = await _statuses(db, sam.id)
    problems: list[str] = []
    if jordan_follow_ups is not None:
        problems.append("Jordan was given a follow-up.")
    if len(sam_rows) != 1 or sam_rows[0].concept is None or sam_rows[0].concept.key != "external-forces":
        problems.append("Sam was not probed about external forces.")
    elif "seatbelt" not in (sam_rows[0].prompt or "").lower():
        problems.append("Sam's follow-up was not the seatbelt probe.")
    if sam_status.get("inertia") != EvidenceStatus.demonstrated.value:
        problems.append(f"Sam inertia status is {sam_status.get('inertia')}.")
    if sam_status.get("external-forces") not in {EvidenceStatus.incomplete.value, EvidenceStatus.uncertain.value}:
        problems.append(f"Sam external-forces status is {sam_status.get('external-forces')}.")
    if problems:
        jordan_status = await _statuses(db, jordan.id)
        raise RuntimeError(
            "Seed explanations did not match the Newton evidence checks: "
            + " ".join(problems)
            + f" Jordan statuses: {jordan_status}. Sam statuses: {sam_status}."
        )

    print("Seeded demo accounts (is_demo):")
    print("  taylor@cognify.dev  Ms. Taylor")
    print("  morgan@cognify.dev  Morgan Ellis")
    for key, user in students.items():
        print(f"  {user.email}  {user.full_name}")
    print("Join codes: N1LAW2 (Period 2 Physics), P4SCI1 (Period 4 Science), BIOL2A (Biology 1)")
    print(f"Published assessment {newton.id} on classroom {physics.id}; draft {draft.id}; biology classroom {biology.id}")


async def main() -> None:
    async with SessionLocal() as db:
        db.expire_on_flush = False
        try:
            await build(db)
            await db.commit()
        except Exception:
            await db.rollback()
            raise
    print("Seed complete.")


if __name__ == "__main__":
    asyncio.run(main())
