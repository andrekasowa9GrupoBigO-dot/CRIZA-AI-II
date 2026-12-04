"""Persistence operations for the C1.2 clinical API core."""
from uuid import UUID
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    ClinicalBookmark, ClinicalCase, ClinicalCaseVersion, ClinicalExamOrder,
    ClinicalResponse, ClinicalSession, ClinicalAssessment, ClinicalFeedback, UserAccount,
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

    assessment_rows = await db.execute(select(ClinicalAssessment, ClinicalSession).join(ClinicalSession, ClinicalSession.id == ClinicalAssessment.session_id).where(ClinicalAssessment.owner_user_id == user.id))
    best_scores: dict[str, int] = {}
    for assessment, assessed_session in assessment_rows.all():
        version_row = await db.get(ClinicalCaseVersion, assessed_session.case_version_id)
        case_row = await db.get(ClinicalCase, version_row.case_id) if version_row else None
        if case_row:
            key = case_row.legacy_case_id
            best_scores[key] = max(best_scores.get(key, 0), assessment.score)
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
            "bestScore": best_scores.get(case.legacy_case_id), "attemptsCount": len(own_sessions),
        })
    completed_count = sum(card["status"] == "completed" for card in cards)
    best_by_case = {card["id"]: card["bestScore"] for card in cards if card["bestScore"] is not None}
    return {
        "specialties": sorted(specialties),
        "summary": {
            "totalCases": len(cards),
            "completedCount": completed_count,
            "inProgressCount": sum(card["status"] == "in_progress" for card in cards),
            "bookmarksCount": sum(card["bookmarked"] for card in cards),
            "averageScore": round(sum(best_by_case.values()) / len(best_by_case)) if best_by_case else 0,
            "progressPercent": round((completed_count / len(cards)) * 100) if cards else 0,
            "bestByCase": best_by_case,
        },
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
    response_map = {key: value for key, value in responses.items() if key != "responses"}
    study_mode = session.mode == "study" or session.status == "completed"
    anamnesis_categories = [{
        "key": key, "label": value.get("label", ""),
        "revealed": study_mode or key in response_map.get("revealed_anamnesis", {}).get("items", []), "finding": value.get("finding") if (study_mode or key in response_map.get("revealed_anamnesis", {}).get("items", [])) else None,
    } for key, value in data.get("anamnesis", {}).items() if key not in {"quickQuestions", "qaBank"}]
    physical_maneuvers = [{
        "key": key, "label": value.get("label", ""),
        "revealed": study_mode or key in response_map.get("revealed_physical", {}).get("items", []), "finding": value.get("finding") if (study_mode or key in response_map.get("revealed_physical", {}).get("items", [])) else None,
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
        "quickQuestions": (data.get("anamnesis") or {}).get("quickQuestions", []),
        "vitals": data.get("physicalExam", {}).get("vitals") if (study_mode or response_map.get("vitals_requested", {}).get("requested")) else None,
        "examsCatalog": exams_catalog, "responses": responses, "orderedExams": ordered,
    }
    if study_mode:
        case_data["referenceSolution"] = {
            "diagnosis": (data.get("diagnosis") or {}).get("referenceDiagnosis", ""),
            "justificationCriteria": (data.get("diagnosis") or {}).get("justificationCriteria", []),
            "expectedDifferentials": (data.get("hypotheses") or {}).get("expectedDifferentials", []),
            "treatment": {key: (data.get("treatment") or {}).get(key, "") for key in ("condutaInicial", "farmacologico", "naoFarmacologico", "monitorizacao", "encaminhamento", "acompanhamento")},
            "references": data.get("references", []),
        }
    case_data["patientQuestions"] = response_map.get("patient_qa", {}).get("items", [])
    case_data["tutorMessages"] = response_map.get("tutor_messages", {}).get("items", [])
    case_data["assessment"] = None
    case_data["feedback"] = None
    if session.status == "completed":
        assessment_result = await db.execute(select(ClinicalAssessment).where(ClinicalAssessment.session_id == session.id))
        assessment = assessment_result.scalar_one_or_none()
        if assessment:
            case_data["assessment"] = assessment.evidence
            feedback_result = await db.execute(select(ClinicalFeedback).where(ClinicalFeedback.assessment_id == assessment.id))
            feedback = feedback_result.scalar_one_or_none()
            if feedback:
                case_data["feedback"] = {"narrative": feedback.narrative, "recommendations": feedback.recommendations}
    session_payload = {**_session_view(session), "caseId": case.legacy_case_id,
        "responses": responses, "orderedExams": ordered,
        "customQuestions": response_map.get("patient_qa", {}).get("items", []),
        "totalExamCost": sum(float(item.get("cost") or 0) for item in ordered),
        "evaluation": case_data.get("assessment"),
        "feedback": ({
            "agent": "clinical_reasoning",
            "agentDisplayName": "Coordenador Clínico & Raciocínio Clínico",
            "collaborators": ["Coordenador Clínico", "Raciocínio Clínico", "Tutor Médico"],
            "narrative": case_data["feedback"].get("narrative", ""),
            "studyRecommendations": case_data["feedback"].get("recommendations", []),
            "disclaimer": "Simulação académica. Não substitui protocolos hospitalares nem supervisão clínica real.",
        } if case_data.get("feedback") else None)}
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


# C1.3 — deterministic assessment and persisted clinical feedback.
def _normalise_text(value: str) -> str:
    import re, unicodedata
    text = unicodedata.normalize("NFKD", str(value or "").casefold())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _coverage(text: str, terms: list[str]) -> float:
    haystack = f" {_normalise_text(text)} "
    valid = [_normalise_text(term) for term in terms if _normalise_text(term)]
    return sum(1 for term in valid if f" {term} " in haystack) / len(valid) if valid else 0.0


def evaluate_session_objective(content: dict, responses: dict, ordered_exams: list[dict], revealed_anamnesis: list[str], revealed_physical: list[str], vitals_requested: bool, mode: str) -> dict:
    """Deterministic scoring; model-generated narrative cannot change this score."""
    import math
    clamp = lambda value: max(0, min(100, round(value)))
    anamnesis = {k: v for k, v in (content.get("anamnesis") or {}).items() if k not in {"quickQuestions", "qaBank"}}
    essential_history = [k for k, v in anamnesis.items() if v.get("pertinence") == "essential"]
    history_seen = set(anamnesis) if mode == "study" else set(revealed_anamnesis)
    history_score = clamp((len(history_seen & set(essential_history)) / max(1, len(essential_history))) * 75 + (len(history_seen & set(anamnesis)) / max(1, len(anamnesis))) * 15)
    maneuvers = (content.get("physicalExam") or {}).get("maneuvers") or {}
    essential_maneuvers = [k for k, v in maneuvers.items() if v.get("pertinence") == "essential"]
    physical_seen = set(maneuvers) if mode == "study" else set(revealed_physical)
    physical_score = clamp((35 if mode == "study" or vitals_requested else 0) + (len(physical_seen & set(essential_maneuvers)) / max(1, len(essential_maneuvers))) * 50 + (len(physical_seen & set(maneuvers)) / max(1, len(maneuvers))) * 15)
    exams = content.get("exams") or []
    ordered_ids = {item.get("id") for item in ordered_exams}
    essential = [e for e in exams if e.get("appropriateness") == "essential"]
    useful = [e for e in exams if e.get("appropriateness") == "useful"]
    unnecessary = [e for e in exams if e.get("appropriateness") == "unnecessary" and e.get("id") in ordered_ids]
    hit_essential = [e for e in essential if e.get("id") in ordered_ids]
    missed = [e for e in essential if e.get("id") not in ordered_ids]
    hit_useful = [e for e in useful if e.get("id") in ordered_ids]
    exam_score = clamp((len(hit_essential) / max(1, len(essential))) * 82 + (min(1, len(hit_useful) / max(1, math.ceil(len(useful) * .5))) * 18 if useful else 18) - min(45, len(unnecessary) * 12))
    hyp = responses.get("hypotheses") or {}
    diagnosis = responses.get("diagnosis") or {}
    aliases = (content.get("diagnosis") or {}).get("aliases") or []
    hyp_text = " ".join([str(hyp.get("primary") or ""), " ".join(hyp.get("selectedOptions") or []), str(hyp.get("justification") or ""), str(hyp.get("differentials") or "")])
    expected_diffs = (content.get("hypotheses") or {}).get("expectedDifferentials") or []
    reasoning_text = " ".join([hyp_text, str(diagnosis.get("justification") or ""), str(responses.get("anamnesisNotes") or ""), str(responses.get("examInterpretationNotes") or "")])
    reasoning_score = clamp((35 if _coverage(hyp_text, aliases) > 0 else (15 if hyp.get("primary") else 0)) + _coverage(hyp.get("differentials") or hyp_text, expected_diffs) * 30 + min(35, len(reasoning_text.strip()) // 7))
    final_diagnosis = str(diagnosis.get("finalDiagnosis") or "")
    diagnosis_hit = _coverage(final_diagnosis, aliases) > 0
    justification_ok = len(str(diagnosis.get("justification") or "").strip()) >= 25
    diagnosis_score = clamp((78 if diagnosis_hit else (22 if final_diagnosis.strip() else 0)) + (22 if diagnosis_hit and justification_ok else (12 if justification_ok else 0)))
    treatment = responses.get("treatment") or {}
    treatment_fields = [treatment.get(k) for k in ("condutaInicial", "farmacologico", "naoFarmacologico", "monitorizacao", "encaminhamento", "acompanhamento")]
    filled = sum(1 for item in treatment_fields if len(str(item or "").strip()) >= 8)
    keywords = (content.get("treatment") or {}).get("keywords") or []
    treatment_score = clamp((filled / 6) * 40 + min(1, _coverage(" ".join(str(x or "") for x in treatment_fields), keywords) * 1.8) * 60)
    defaults = dict(zip(("anamnesis", "physicalExam", "examSelection", "clinicalReasoning", "diagnosis", "treatmentPlan"), (15, 15, 15, 25, 20, 10)))
    raw_weights = content.get("weights") or {}
    weights = {key: float(raw_weights.get(key, value)) for key, value in defaults.items()}
    if any(not math.isfinite(value) or value < 0 for value in weights.values()) or sum(weights.values()) <= 0:
        weights = defaults
    pillars = dict(zip(defaults, (history_score, physical_score, exam_score, reasoning_score, diagnosis_score, treatment_score)))
    overall = clamp(sum(pillars[key] * weights[key] for key in defaults) / sum(weights.values()))
    tier = "Excelência Clínica" if overall >= 85 else "Competente" if overall >= 70 else "Em Evolução" if overall >= 50 else "Necessita Revisão"
    return {
        "overallScore": overall, "performanceTier": tier, "weights": weights, "pillarScores": pillars,
        "correctDecisions": (["Anamnese dirigida adequada."] if history_score >= 75 else []) + (["Exame físico e sinais vitais adequadamente explorados."] if physical_score >= 75 else []) + (["Diagnóstico final alinhado com os critérios do caso."] if diagnosis_hit else []),
        "incorrectDecisions": (["Anamnese incompleta: investigue as categorias clínicas prioritárias."] if history_score < 75 else []) + (["Exame físico incompleto ou sinais vitais não solicitados."] if physical_score < 75 else []) + ([f"Diagnóstico submetido não corresponde aos critérios de referência ({(content.get('diagnosis') or {}).get('referenceDiagnosis') or 'diagnóstico de referência'})."] if not diagnosis_hit else []),
        "missedEssentialExams": [{"id": e.get("id"), "name": e.get("name"), "purpose": e.get("purpose")} for e in missed],
        "unnecessaryExams": [{"id": e.get("id"), "name": e.get("name"), "cost": e.get("cost"), "interpretation": e.get("interpretation")} for e in unnecessary],
        "totalExamCost": sum(float(item.get("cost") or 0) for item in ordered_exams),
    }


async def investigate_session(db: AsyncSession, user: UserAccount, session_id: UUID, payload: dict) -> dict:
    session = await _owned_session(db, user, session_id)
    if session.status != "active":
        raise HTTPException(status_code=409, detail="A sessão não está activa.")
    content = _content(await db.get(ClinicalCaseVersion, session.case_version_id))
    kind = payload.get("type")
    if kind == "anamnesis":
        value = str(payload.get("category") or "")
        if value not in (content.get("anamnesis") or {}) or value in {"quickQuestions", "qaBank"}:
            raise HTTPException(status_code=404, detail="Categoria de anamnese não encontrada.")
        record_key = "revealed_anamnesis"
    elif kind == "physical":
        value = str(payload.get("maneuver") or "")
        if value not in ((content.get("physicalExam") or {}).get("maneuvers") or {}):
            raise HTTPException(status_code=404, detail="Manobra de exame físico não encontrada.")
        record_key = "revealed_physical"
    elif kind == "vitals":
        value, record_key = True, "vitals_requested"
    elif kind == "question":
        question = str(payload.get("question") or "").strip()
        if not question or len(question) > 1000:
            raise HTTPException(status_code=422, detail="A pergunta deve conter entre 1 e 1000 caracteres.")
        qa = (content.get("anamnesis") or {}).get("qaBank") or []
        normal = _normalise_text(question)
        answer = next((item.get("answer") for item in qa if any(_normalise_text(word) in normal for word in item.get("keywords", []))), "O paciente não acrescenta informação específica para esta pergunta.")
        value, record_key = {"question": question, "answer": answer}, "patient_qa"
    else:
        raise HTTPException(status_code=422, detail="Tipo de investigação inválido.")
    result = await db.execute(select(ClinicalResponse).where(ClinicalResponse.session_id == session.id, ClinicalResponse.stage_key == record_key))
    record = result.scalar_one_or_none()
    if record_key in {"revealed_anamnesis", "revealed_physical"}:
        items = list((record.response or {}).get("items", [])) if record else []
        if value not in items: items.append(value)
        data = {"items": items}
    elif record_key == "patient_qa":
        items = list((record.response or {}).get("items", [])) if record else []
        items.append(value)
        data = {"items": items[-50:]}
    else: data = {"requested": True}
    if record: record.response = data
    else: db.add(ClinicalResponse(session_id=session.id, stage_key=record_key, response=data))
    await db.commit()
    return await session_details(db, user, session.id)


async def finalize_session(db: AsyncSession, user: UserAccount, session_id: UUID, payload) -> dict:
    session = await _owned_session(db, user, session_id)
    if session.status == "completed": return await session_details(db, user, session.id)
    if session.status != "active": raise HTTPException(status_code=409, detail="A sessão não pode ser finalizada.")
    if payload.responses:
        result = await db.execute(select(ClinicalResponse).where(ClinicalResponse.session_id == session.id, ClinicalResponse.stage_key == "responses"))
        record = result.scalar_one_or_none()
        if record: record.response = {**(record.response or {}), **payload.responses}
        else: db.add(ClinicalResponse(session_id=session.id, stage_key="responses", response=payload.responses))
    if payload.timerRemainingSeconds is not None and session.mode == "challenge":
        session.timer_remaining_seconds = payload.timerRemainingSeconds
        session.timer_paused = True
    await db.flush()
    version = await db.get(ClinicalCaseVersion, session.case_version_id)
    response_rows = await db.execute(select(ClinicalResponse).where(ClinicalResponse.session_id == session.id))
    response_map = {item.stage_key: item.response or {} for item in response_rows.scalars().all()}
    responses = response_map.get("responses", {})
    exam_rows = await db.execute(select(ClinicalExamOrder).where(ClinicalExamOrder.session_id == session.id))
    ordered = [item.exam_snapshot for item in exam_rows.scalars().all()]
    result = evaluate_session_objective(_content(version), responses, ordered, response_map.get("revealed_anamnesis", {}).get("items", []), response_map.get("revealed_physical", {}).get("items", []), bool(response_map.get("vitals_requested", {}).get("requested")), session.mode)
    session.status, session.current_stage, session.unlocked_stage = "completed", 8, 8
    session.completed_at = datetime.now(timezone.utc)
    assessment = ClinicalAssessment(session_id=session.id, owner_user_id=user.id, score=result["overallScore"], pillar_scores=result["pillarScores"], evidence=result)
    db.add(assessment)
    await db.flush()
    narrative = f"### Síntese pedagógica — {result['performanceTier']}\n\n**Pontos fortes:** {' '.join(result['correctDecisions']) or 'Percurso concluído.'}\n\n**A consolidar:** {' '.join(result['incorrectDecisions']) or 'Mantenha a consistência do raciocínio clínico.'}"
    try:
        from app.agents.graph import criza_graph
        content = _content(version)
        prompt = (
            "Produza um feedback formativo conciso em Português de Portugal. "
            "Explique pontos fortes, omissões e três recomendações de estudo. "
            "Não altere nem recalcule a pontuação objectiva fornecida. "
            f"Pontuação objectiva: {result['overallScore']}% ({result['performanceTier']}). "
            f"Pontuações por pilar: {result['pillarScores']}. "
            f"Decisões correctas: {result['correctDecisions']}. "
            f"Decisões a corrigir: {result['incorrectDecisions']}. "
            f"Exames essenciais omitidos: {result['missedEssentialExams']}. "
            f"Exames desnecessários: {result['unnecessaryExams']}. "
            f"Diagnóstico de referência: {(content.get('diagnosis') or {}).get('referenceDiagnosis', 'não definido')}. "
            f"Referências: {content.get('references', [])}."
        )
        feedback_result = await criza_graph.ainvoke({"query": prompt, "session_id": f"clinical-feedback-{session.id}", "target_agent": None, "context": {"task": "educational_clinical_feedback"}})
        narrative = feedback_result.get("response") or narrative
    except Exception:
        pass
    db.add(ClinicalFeedback(assessment_id=assessment.id, narrative=narrative, recommendations=["Rever os pilares com pontuação inferior a 70%.", "Consultar as referências científicas associadas ao caso."]))
    await db.commit()
    return await session_details(db, user, session.id)


async def performance_overview(db: AsyncSession, user: UserAccount) -> dict:
    rows = await db.execute(
        select(ClinicalAssessment, ClinicalSession, ClinicalCase)
        .join(ClinicalSession, ClinicalSession.id == ClinicalAssessment.session_id)
        .join(ClinicalCaseVersion, ClinicalCaseVersion.id == ClinicalSession.case_version_id)
        .join(ClinicalCase, ClinicalCase.id == ClinicalCaseVersion.case_id)
        .where(ClinicalAssessment.owner_user_id == user.id)
        .order_by(ClinicalAssessment.created_at.desc())
    )
    records = rows.all()
    keys = ("anamnesis", "physicalExam", "examSelection", "clinicalReasoning", "diagnosis", "treatmentPlan")
    averages = {
        key: round(sum(int((assessment.pillar_scores or {}).get(key, 0)) for assessment, *_ in records) / len(records)) if records else 0
        for key in keys
    }
    catalog_rows = await db.execute(select(ClinicalCase.specialty, ClinicalCase.legacy_case_id).where(ClinicalCase.publication_status == "published"))
    catalog = catalog_rows.all()
    total_cases = len(catalog)
    by_specialty = {
        specialty: {"specialty": specialty, "totalCases": sum(1 for item in catalog if item[0] == specialty), "completedCount": 0, "totalScore": 0, "bestScore": 0}
        for specialty in {item[0] for item in catalog}
    }
    recent, completed_case_ids = [], set()
    for assessment, session, case in records:
        entry = by_specialty.setdefault(case.specialty, {"specialty": case.specialty, "totalCases": 0, "completedCount": 0, "totalScore": 0, "bestScore": 0})
        entry["completedCount"] += 1
        entry["totalScore"] += assessment.score
        entry["bestScore"] = max(entry["bestScore"], assessment.score)
        completed_case_ids.add(case.legacy_case_id)
        recent.append({
            "sessionId": str(session.id), "caseId": case.legacy_case_id, "caseCode": case.code,
            "title": case.title, "specialty": case.specialty, "mode": session.mode,
            "overallScore": assessment.score, "performanceTier": (assessment.evidence or {}).get("performanceTier"),
            "completedAt": session.completed_at.isoformat() if session.completed_at else None,
        })
    for entry in by_specialty.values():
        entry["averageScore"] = round(entry.pop("totalScore") / entry["completedCount"]) if entry["completedCount"] else None
    return {
        "summary": {
            "totalCases": total_cases, "completedCount": len(completed_case_ids),
            "averageScore": round(sum(a.score for a, *_ in records) / len(records)) if records else 0,
        },
        "totalEvaluations": len(records), "pillarAverages": averages,
        "specialtyStats": sorted(by_specialty.values(), key=lambda item: item["specialty"]),
        "recentEvaluations": recent[:8],
    }
