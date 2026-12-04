import uuid

from app.demo_content import NEWTON_INSTRUCTIONS, NEWTON_OBJECTIVES, SAM_FOLLOW_UP, SAM_INITIAL

PASSWORD = "Explain123!"


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _register(client, *, name: str, email: str, role: str) -> tuple[dict, str]:
    client.cookies.clear()
    response = await client.post(
        "/api/auth/register",
        json={"full_name": name, "email": email, "password": PASSWORD, "role": role},
    )
    assert response.status_code == 200, response.text
    token = client.cookies.get("cognify_session")
    assert token
    client.cookies.clear()
    return response.json(), token


async def test_teacher_and_student_loop(client):
    tag = uuid.uuid4().hex[:8]
    teacher_email = f"teacher-{tag}@test.example.com"
    student_email = f"student-{tag}@test.example.com"
    other_email = f"other-{tag}@test.example.com"
    outsider_email = f"outsider-{tag}@test.example.com"

    teacher, teacher_token = await _register(client, name="Taylor Test", email=teacher_email, role="teacher")
    assert teacher["role"] == "teacher"
    duplicate = await client.post(
        "/api/auth/register",
        json={"full_name": "Taylor Test", "email": teacher_email, "password": PASSWORD, "role": "teacher"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "An account with that email already exists."

    bad = await client.post("/api/auth/login", json={"email": teacher_email, "password": "not-the-password"})
    assert bad.status_code == 401
    assert bad.json()["detail"] == "Email or password is incorrect."
    client.cookies.clear()

    logged_in = await client.post("/api/auth/login", json={"email": teacher_email, "password": PASSWORD})
    assert logged_in.status_code == 200
    assert logged_in.json()["email"] == teacher_email
    teacher_token = client.cookies.get("cognify_session")
    me = await client.get("/api/auth/me")
    assert me.status_code == 200
    renamed = await client.patch(
        "/api/auth/me",
        headers={"X-Cognify-Requested-With": "cognify"},
        json={"full_name": "Taylor Renamed"},
    )
    assert renamed.status_code == 200
    assert renamed.json()["full_name"] == "Taylor Renamed"
    client.cookies.clear()

    student, student_token = await _register(client, name="Jordan Test", email=student_email, role="student")
    student_login = await client.post("/api/auth/login", json={"email": student_email, "password": PASSWORD})
    assert student_login.status_code == 200
    assert student_login.json()["role"] == "student"
    client.cookies.clear()
    _other, other_token = await _register(client, name="Morgan Test", email=other_email, role="teacher")
    outsider, outsider_token = await _register(client, name="Casey Test", email=outsider_email, role="student")

    denied = await client.post(
        "/api/classrooms",
        headers=_auth(student_token),
        json={"name": "Should Fail", "subject": "Physics", "grade_level": "8"},
    )
    assert denied.status_code == 403

    created = await client.post(
        "/api/classrooms",
        headers=_auth(teacher_token),
        json={
            "name": "Period 2 Physics",
            "description": "Test class",
            "subject": "Physics",
            "grade_level": "8",
        },
    )
    assert created.status_code == 200, created.text
    classroom = created.json()
    classroom_id = classroom["id"]

    bad_join = await client.post(
        "/api/classrooms/join",
        headers=_auth(student_token),
        json={"code": "NOTREAL"},
    )
    assert bad_join.status_code == 404

    hidden = await client.get(f"/api/classrooms/{classroom_id}", headers=_auth(other_token))
    assert hidden.status_code == 404

    assessment = await client.post(
        "/api/assessments",
        headers=_auth(teacher_token),
        json={
            "title": "Newton's First Law",
            "classroom_id": classroom_id,
            "subject": "Physics",
            "topic": "Newton's First Law",
            "grade_level": "8",
            "instructions": NEWTON_INSTRUCTIONS,
            "max_follow_ups": 1,
        },
    )
    assert assessment.status_code == 200, assessment.text
    assessment_id = assessment.json()["id"]

    objectives = await client.put(
        f"/api/assessments/{assessment_id}/objectives",
        headers=_auth(teacher_token),
        json={"objectives": NEWTON_OBJECTIVES},
    )
    assert objectives.status_code == 200, objectives.text
    assert len(objectives.json()["objectives"]) == 3

    generated = await client.post(
        f"/api/assessments/{assessment_id}/generate-concept-model",
        headers=_auth(teacher_token),
    )
    assert generated.status_code == 200, generated.text
    model = generated.json()
    assert model["provider"] == "heuristic"
    assert len(model["assessment"]["concepts"]) >= 1
    assert len(model["assessment"]["questions"]) >= 1

    published = await client.post(f"/api/assessments/{assessment_id}/publish", headers=_auth(teacher_token))
    assert published.status_code == 200, published.text
    assert published.json()["status"] == "published"

    hidden_assessment = await client.get(f"/api/assessments/{assessment_id}", headers=_auth(other_token))
    assert hidden_assessment.status_code == 404

    before = await client.get("/api/student/assignments", headers=_auth(outsider_token))
    assert before.status_code == 200
    assert all(item["assessment_id"] != assessment_id for item in before.json())
    missing = await client.get(f"/api/student/assignments/{assessment_id}", headers=_auth(outsider_token))
    assert missing.status_code == 404

    joined = await client.post(
        "/api/classrooms/join",
        headers=_auth(student_token),
        json={"code": classroom["join_code"].lower()},
    )
    assert joined.status_code == 200, joined.text
    visible = await client.get("/api/student/assignments", headers=_auth(student_token))
    assert any(item["assessment_id"] == assessment_id for item in visible.json())

    first = await client.post(
        f"/api/student/assignments/{assessment_id}/responses",
        headers=_auth(student_token),
        json={"text": SAM_INITIAL},
    )
    assert first.status_code == 200, first.text
    started = first.json()
    assert started["status"] == "awaiting_follow_up"
    assert started["feedback"] is None
    assert any(item.get("pending") for item in started["transcript"])
    assert "seatbelt" in " ".join(item["text"] for item in started["transcript"]).lower()
    leaked = first.text.lower()
    assert "strong_indicators" not in leaked
    assert "expected_explanation" not in leaked
    assert "criteria" not in leaked

    second = await client.post(
        f"/api/student/assignments/{assessment_id}/responses",
        headers=_auth(student_token),
        json={"text": SAM_FOLLOW_UP},
    )
    assert second.status_code == 200, second.text
    finished = second.json()
    assert finished["status"] == "completed"
    assert finished["feedback"] is not None
    assert "strong_indicators" not in second.text.lower()
    submission_id = finished["submission_id"]

    blocked = await client.get(f"/api/submissions/{submission_id}/evidence", headers=_auth(outsider_token))
    assert blocked.status_code == 403

    evidence = await client.get(f"/api/submissions/{submission_id}/evidence", headers=_auth(teacher_token))
    assert evidence.status_code == 200, evidence.text
    body = evidence.json()
    target = next(item for item in body["evaluations"] if item["status"] != "demonstrated")
    original_reasoning = target["reasoning"]
    original_status = target["status"]

    review = await client.post(
        f"/api/evaluations/{target['id']}/review",
        headers=_auth(teacher_token),
        json={"corrected_status": "demonstrated", "note": "The explanation is enough for this concept."},
    )
    assert review.status_code == 200, review.text
    reviewed = review.json()
    assert reviewed["reasoning"] == original_reasoning
    assert reviewed["status"] == original_status
    assert reviewed["effective_status"] == "demonstrated"
    assert reviewed["review"]["corrected_status"] == "demonstrated"

    evidence_after = await client.get(f"/api/submissions/{submission_id}/evidence", headers=_auth(teacher_token))
    assert evidence_after.status_code == 200
    stored = evidence_after.json()["evaluations"]
    checked = next(item for item in stored if item["id"] == target["id"])
    assert checked["reasoning"] == original_reasoning
    assert checked["status"] == original_status

    insights = await client.get(f"/api/assessments/{assessment_id}/insights", headers=_auth(teacher_token))
    assert insights.status_code == 200, insights.text
    concept = next(item for item in insights.json()["concepts"] if item["concept_name"] == checked["concept_name"])
    matching = [item for item in stored if item["concept_name"] == concept["concept_name"]]
    assert concept["assessed_count"] == len(matching)
    assert concept["demonstrated"] == sum(1 for item in matching if item["effective_status"] == "demonstrated")
    assert concept["incomplete"] == sum(1 for item in matching if item["effective_status"] == "incomplete")
    assert concept["misconception"] == sum(1 for item in matching if item["effective_status"] == "misconception")
    assert concept["uncertain"] == sum(1 for item in matching if item["effective_status"] == "uncertain")

    # Sign in again so the cookie jar holds the cookie exactly as the server set it.
    # A cookie added by hand has no domain, and the logout response cannot clear it.
    client.cookies.clear()
    again = await client.post("/api/auth/login", json={"email": teacher_email, "password": PASSWORD})
    assert again.status_code == 200
    assert client.cookies.get("cognify_session")
    still = await client.get("/api/auth/me")
    assert still.status_code == 200
    blocked_logout = await client.post("/api/auth/logout")
    assert blocked_logout.status_code == 403
    signed_out = await client.post("/api/auth/logout", headers={"X-Cognify-Requested-With": "cognify"})
    assert signed_out.status_code == 200
    assert "cognify_session" not in client.cookies
    after = await client.get("/api/auth/me")
    assert after.status_code == 401

    too_long = await client.post(
        "/api/auth/register",
        json={
            "full_name": "Long Password",
            "email": f"long-{tag}@test.example.com",
            "password": "x" * 73,
            "role": "student",
        },
    )
    assert too_long.status_code == 422

    foreign_review = await client.post(
        f"/api/evaluations/{target['id']}/review",
        headers=_auth(other_token),
        json={"corrected_status": "demonstrated", "note": "Should not work."},
    )
    assert foreign_review.status_code == 404

    assert student["email"] == student_email
    assert outsider["email"] == outsider_email
