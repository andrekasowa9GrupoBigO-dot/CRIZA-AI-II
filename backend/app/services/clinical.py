"""Persistence operations for the C1.2 clinical API core."""
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    ClinicalBookmark, ClinicalCase, ClinicalCaseVersion, ClinicalExamOrder,
    ClinicalResponse, ClinicalSession, UserAccount,
)


def _content(version: ClinicalCaseVersion) -> dict:
    return version.content or {}


def _session_view(session: ClinicalSession) -> dict:
    return {
        "id": str(session.id),
        "caseVersionId": str(session.case_version_id),
        "mode": session.mode,
        "status": "in_progress" if session.status == "active" else session.status,
        "currentStage": session.current_stage,
        "unlockedStage": session.unlocked_stage,
        "timerTotalSeconds": session.timer_total_seconds,
        "timerRemainingSeconds": session.timer_remaining_seconds,
        "timerPaused": session.timer_paused,
        "startedAt": session.started_at.isoformat() if session.started_at else None,
        "updatedAt": session.updated_at.isoformat() if session.updated_at else None,
        "completedAt": session.completed_at.isoformat() if session.completed_at else None,
    }


async def list_cases(db: AsyncSession, user: UserAccount, filters: dict) -> dict:
    query = (
        select(ClinicalCase, ClinicalCaseVersion)
        .join(ClinicalCaseVersion, ClinicalCaseVersion.id == ClinicalCase.current_version_id)
        .where(ClinicalCase.publication_status == "published")
        .order_by(ClinicalCase.code.asc())
    )
    rows = (await db.execute(query)).all()
    bookmark_rows = await db.execute(
        select(ClinicalBookmark.case_id).where(ClinicalBookmark.owner_user_id == user.id)
    )
    bookmarked_ids = {row[0] for row in bookmark_rows.all()}
    session_rows = await db.execute(
        select(ClinicalSession, ClinicalCase)
        .join(ClinicalCaseVersion, ClinicalCaseVersion.id == ClinicalSession.case_version_id)
        .join(ClinicalCase, ClinicalCase.id == ClinicalCaseVersion.case_id)
        .where(ClinicalSession.owner_user_id == user.id)
        .order_by(ClinicalSession.created_at.desc())
    )
    sessions_by_case: dict[str, list[ClinicalSession]] = {}
    for session, case in session_rows.all():
        sessions_by_case.setdefault(case.legacy_case_id, []).append(session)

    search = str(filters.get("search") or "").strip().casefold()
    specialty = filters.get("specialty")
    difficulty = filters.get("difficulty")
    status = filters.get("status")
    duration = filters.get("duration")
    only_bookmarked = str(filters.get("bookmarked") or "").lower() == "true"

    cards = []
    specialties = set()
    for case, version in rows:
        data = _content(version)
        specialties.add(case.specialty)
        own_sessions = sessions_by_case.get(case.legacy_case_id, [])
        active = next((s for s in own_sessions if s.status == "active"), None)
        completed = [s for s in own_sessions if s.status == "completed"]
        is_bookmarked = case.id in bookmarked_ids
        estimated = int(data.get("estimatedMinutes") or 20)
        summary = str(data.get("summary") or "")
        card_status = "in_progress" if active else ("completed" if completed else "not_started")
        if specialty and specialty != "Todas" and case.specialty != specialty:
            continue
        if difficulty and difficulty != "Todos" and case.difficulty != difficulty:
            continue
        if status and status != "Todos" and card_status != status:
            continue
        if duration == "short" and estimated > 15:
            continue
        if duration == "medium" and not 15 < estimated <= 20:
            continue
        if duration == "long" and estimated <= 20:
            continue
        if only_bookmarked and not is_bookmarked:
            continue
        if search and search not in " ".join([case.code, case.title, case.specialty, case.difficulty, summary]).casefold():
            continue
        cards.append({
            "id": case.legacy_case_id, "code": case.code, "title": case.title,
            "specialty": case.specialty, "difficulty": case.difficulty,
            "estimatedMinutes": estimated, "challengeMinutes": int(data.get("challengeMinutes") or estimated),
            "summary": summary, "weights": version.weights or {},
            "bookmarked": is_bookmarked, "status": card_status,
            "activeSessionId": str(active.id) if active else None,
            "activeStage": active.current_stage if active else None,
            "lastCompletedSessionId": str(completed[0].id) if completed else None,
            "bestScore": None, "attemptsCount": len(own_sessions),
        })
    return {
        "specialties": sorted(specialties),
        "summary": {"total": len(cards), "completed": sum(c["status"] == "completed" for c in cards),
                    "inProgress": sum(c["status"] == "in_progress" for c in cards)},
        "cases": cards,
    }


async def get_case(db: AsyncSession, case_id: str) -> tuple[ClinicalCase, ClinicalCaseVersion]:
    result = await db.execute(
        select(ClinicalCase, ClinicalCaseVersion)
        .join(ClinicalCaseVersion, ClinicalCaseVersion.id == ClinicalCase.current_version_id)
        .where(
            (ClinicalCase.legacy_case_id == case_id) | (ClinicalCase.code == case_id),
            ClinicalCase.publication_status == "published",
        )
    )
    pair = result.first()
    if not pair:
        raise HTTPException(status_code=404, detail="Caso clínico não encontrado.")
    return pair[0], pair[1]


async def case_details(db: AsyncSession, user: UserAccount, case_id: str) -> dict:
    case, version = await get_case(db, case_id)
    data = _content(version)
    # Never return reference diagnosis, answer keys, or exam results from this endpoint.
    presentation = data.get("presentation", {})
    anamnesis = data.get("anamnesis", {})
    physical = data.get("physicalExam", {})
    exams = data.get("exams", [])
    bookmark = await db.execute(
        select(ClinicalBookmark.id).where(
            ClinicalBookmark.owner_user_id == user.id, ClinicalBookmark.case_id == case.id
        )
    )
    return {
        "id": case.legacy_case_id, "code": case.code, "title": case.title,
        "specialty": case.specialty, "difficulty": case.difficulty,
        "estimatedMinutes": data.get("estimatedMinutes", 20),
        "summary": data.get("summary", ""), "presentation": presentation,
        "references": data.get("references", []),
        "anamnesisCategories": [{"key": key, "label": value.get("label", "")}
            for key, value in anamnesis.items() if key not in {"quickQuestions", "qaBank"}],
        "physicalManeuvers": [{"key": key, "label": value.get("label", "")}
            for key, value in physical.get("maneuvers", {}).items()],
        "examsCatalog": [{"id": ex.get("id"), "name": ex.get("name"),
            "category": ex.get("category"), "purpose": ex.get("purpose"), "cost": ex.get("cost")}
            for ex in exams],
        "bookmarked": bookmark.scalar_one_or_none() is not None,
        "challengeMinutes": int(data.get("challengeMinutes") or data.get("estimatedMinutes") or 20),
        "weights": version.weights or {},
    }


async def create_session(db: AsyncSession, user: UserAccount, payload) -> dict:
    case, version = await get_case(db, payload.case_id)
    if not payload.force_new:
        existing = await db.execute(
            select(ClinicalSession).where(
                ClinicalSession.owner_user_id == user.id,
                ClinicalSession.case_version_id == version.id,
                ClinicalSession.status == "active",
                ClinicalSession.mode == payload.mode,
            ).order_by(ClinicalSession.created_at.desc())
        )
        active = existing.scalars().first()
        if active:
            return await session_details(db, user, active.id)
    session = ClinicalSession(
        owner_user_id=user.id, case_version_id=version.id, mode=payload.mode,
        status="active", current_stage=1, unlocked_stage=8 if payload.mode == "study" else 1,
        timer_total_seconds=(payload.challenge_minutes or 0) * 60,
        timer_remaining_seconds=(payload.challenge_minutes or 0) * 60,
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return await session_details(db, user, session.id)


async def _owned_session(db: AsyncSession, user: UserAccount, session_id: UUID) -> ClinicalSession:
    result = await db.execute(select(ClinicalSession).where(
        ClinicalSession.id == session_id, ClinicalSession.owner_user_id == user.id
    ))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Sessão clínica não encontrada.")
    return session


async def session_details(db: AsyncSession, user: UserAccount, session_id: UUID) -> dict:
    session = await _owned_session(db, user, session_id)
    version_result = await db.execute(select(ClinicalCaseVersion).where(ClinicalCaseVersion.id == session.case_version_id))
    version = version_result.scalar_one()
    case_result = await db.execute(select(ClinicalCase).where(ClinicalCase.id == version.case_id))
    case = case_result.scalar_one()
    response_rows = await db.execute(select(ClinicalResponse).where(ClinicalResponse.session_id == session.id))
    responses = {}
    for response_record in response_rows.scalars().all():
        if response_record.stage_key == "responses":
            responses.update(response_record.response or {})
        else:
            responses[response_record.stage_key] = response_record.response
    exam_rows = await db.execute(select(ClinicalExamOrder).where(ClinicalExamOrder.session_id == session.id))
    ordered = [e.exam_snapshot for e in exam_rows.scalars().all()]
    data = _content(version)
    study_mode = session.mode == "study" or session.status == "completed"
    anamnesis_categories = [{
        "key": key, "label": value.get("label", ""),
        "revealed": study_mode, "finding": value.get("finding") if study_mode else None,
    } for key, value in data.get("anamnesis", {}).items() if key not in {"quickQuestions", "qaBank"}]
    physical_maneuvers = [{
        "key": key, "label": value.get("label", ""),
        "revealed": study_mode, "finding": value.get("finding") if study_mode else None,
    } for key, value in data.get("physicalExam", {}).get("maneuvers", {}).items()]
    ordered_ids = {item.get("id") for item in ordered}
    exams_catalog = [{
        "id": exam.get("id"), "name": exam.get("name"), "category": exam.get("category"),
        "purpose": exam.get("purpose"), "cost": exam.get("cost"),
        "ordered": exam.get("id") in ordered_ids,
        "result": exam.get("result") if exam.get("id") in ordered_ids or study_mode else None,
        "referenceValue": exam.get("referenceValue") if exam.get("id") in ordered_ids or study_mode else None,
        "altered": exam.get("altered") if exam.get("id") in ordered_ids or study_mode else None,
        "interpretation": exam.get("interpretation") if study_mode else None,
    } for exam in data.get("exams", [])]
    case_data = {
        "id": case.legacy_case_id, "code": case.code, "title": case.title,
        "specialty": case.specialty, "difficulty": case.difficulty,
        "status": "in_progress" if session.status == "active" else session.status,
        "presentation": data.get("presentation", {}),
        "anamnesisCategories": anamnesis_categories, "physicalManeuvers": physical_maneuvers,
        "vitals": data.get("physicalExam", {}).get("vitals") if study_mode else None,
        "examsCatalog": exams_catalog, "responses": responses, "orderedExams": ordered,
    }
    session_payload = {**_session_view(session), "caseId": case.legacy_case_id,
        "responses": responses, "orderedExams": ordered}
    return {"session": session_payload, "caseData": case_data}

async def save_stage(db: AsyncSession, user: UserAccount, session_id: UUID, payload) -> dict:
    session = await _owned_session(db, user, session_id)
    if session.status != "active":
        raise HTTPException(status_code=409, detail="A sessão não está activa.")
    if payload.responses:
        result = await db.execute(select(ClinicalResponse).where(
            ClinicalResponse.session_id == session.id, ClinicalResponse.stage_key == "responses"
        ))
        record = result.scalar_one_or_none()
        if record:
            record.response = {**(record.response or {}), **payload.responses}
        else:
            db.add(ClinicalResponse(session_id=session.id, stage_key="responses", response=payload.responses))
    if payload.timerRemainingSeconds is not None and session.mode == "challenge":
        session.timer_remaining_seconds = payload.timerRemainingSeconds
    if payload.timerPaused is not None and session.mode == "challenge":
        session.timer_paused = payload.timerPaused
    if payload.nextStage is not None:
        if session.mode == "study":
            session.current_stage = payload.nextStage
        else:
            max_allowed = min(7, max(session.unlocked_stage or 1, session.current_stage) + 1)
            if payload.nextStage <= max_allowed:
                session.current_stage = payload.nextStage
                session.unlocked_stage = max(session.unlocked_stage or 1, payload.nextStage)
    await db.commit()
    return await session_details(db, user, session.id)

async def order_exam(db: AsyncSession, user: UserAccount, session_id: UUID, exam_id: str) -> dict:
    session = await _owned_session(db, user, session_id)
    if session.status != "active":
        raise HTTPException(status_code=409, detail="A sessão não está activa.")
    version_result = await db.execute(select(ClinicalCaseVersion).where(ClinicalCaseVersion.id == session.case_version_id))
    version = version_result.scalar_one()
    exam = next((item for item in _content(version).get("exams", []) if item.get("id") == exam_id), None)
    if not exam:
        raise HTTPException(status_code=404, detail="Exame não encontrado neste caso clínico.")
    existing = await db.execute(select(ClinicalExamOrder).where(
        ClinicalExamOrder.session_id == session.id, ClinicalExamOrder.exam_legacy_id == exam_id
    ))
    order = existing.scalar_one_or_none()
    if order is None:
        # Snapshot stores the exam for reproducibility; response exposes only the result of the ordered exam.
        order = ClinicalExamOrder(session_id=session.id, exam_legacy_id=exam_id, exam_snapshot=exam)
        db.add(order)
        await db.commit()
    return await session_details(db, user, session.id)


async def toggle_bookmark(db: AsyncSession, user: UserAccount, case_id: str) -> dict:
    case, _ = await get_case(db, case_id)
    result = await db.execute(select(ClinicalBookmark).where(
        ClinicalBookmark.owner_user_id == user.id, ClinicalBookmark.case_id == case.id
    ))
    bookmark = result.scalar_one_or_none()
    if bookmark:
        await db.delete(bookmark)
        bookmarked = False
    else:
        db.add(ClinicalBookmark(owner_user_id=user.id, case_id=case.id))
        bookmarked = True
    await db.commit()
    return {"bookmarked": bookmarked, "case_id": case.legacy_case_id}
