"""Authenticated clinical catalogue and session endpoints (C1.2)."""
from uuid import UUID

from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import current_user
from app.clinical_api_schemas import (
    ClinicalBookmarkResponse, ClinicalCatalogResponse,
    ClinicalExamRequest, ClinicalSessionCreateRequest, ClinicalSessionEnvelope,
    ClinicalSessionsEnvelope, ClinicalStageRequest, ClinicalInvestigationRequest, ClinicalFinalizeRequest, ClinicalTutorRequest,
)
from app.db.models import ClinicalCase, ClinicalCaseVersion, ClinicalSession, UserAccount
from app.db.session import get_db
from app.services import clinical

router = APIRouter(prefix="/clinical", tags=["Clinical Cases"])


@router.get("/cases", response_model=ClinicalCatalogResponse)
async def list_clinical_cases(
    search: str | None = None,
    specialty: str | None = None,
    difficulty: str | None = None,
    status: str | None = None,
    duration: str | None = None,
    bookmarked: bool = Query(default=False),
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    return await clinical.list_cases(db, user, {
        "search": search, "specialty": specialty, "difficulty": difficulty,
        "status": status, "duration": duration, "bookmarked": bookmarked,
    })


@router.get("/cases/{case_id}", response_model=dict)
async def get_clinical_case(
    case_id: str, user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    return await clinical.case_details(db, user, case_id)


@router.post("/sessions", response_model=ClinicalSessionEnvelope, status_code=201)
async def create_clinical_session(
    payload: ClinicalSessionCreateRequest,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    return await clinical.create_session(db, user, payload)


@router.get("/sessions", response_model=ClinicalSessionsEnvelope)
async def list_clinical_sessions(
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ClinicalSession, ClinicalCase, ClinicalCaseVersion)
        .join(ClinicalCaseVersion, ClinicalCaseVersion.id == ClinicalSession.case_version_id)
        .join(ClinicalCase, ClinicalCase.id == ClinicalCaseVersion.case_id)
        .where(ClinicalSession.owner_user_id == user.id)
        .order_by(ClinicalSession.created_at.desc())
    )
    return {"sessions": [{
        "id": str(session.id), "caseId": case.legacy_case_id, "caseCode": case.code,
        "caseTitle": case.title, "mode": session.mode, "status": session.status,
        "currentStage": session.current_stage, "unlockedStage": session.unlocked_stage,
        "startedAt": session.started_at.isoformat() if session.started_at else None,
        "completedAt": session.completed_at.isoformat() if session.completed_at else None,
    } for session, case, _version in result.all()]}


@router.get("/sessions/{session_id}", response_model=ClinicalSessionEnvelope)
async def get_clinical_session(
    session_id: UUID, user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    return await clinical.session_details(db, user, session_id)


@router.post("/sessions/{session_id}/stage", response_model=ClinicalSessionEnvelope)
async def save_clinical_stage(
    session_id: UUID, payload: ClinicalStageRequest,
    user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db),
):
    return await clinical.save_stage(db, user, session_id, payload)


@router.post("/sessions/{session_id}/exams")
async def order_clinical_exam(
    session_id: UUID, payload: ClinicalExamRequest,
    user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db),
):
    return await clinical.order_exam(db, user, session_id, payload.exam_id)


@router.post("/bookmarks/{case_id}", response_model=ClinicalBookmarkResponse)
async def toggle_clinical_bookmark(
    case_id: str, user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    return await clinical.toggle_bookmark(db, user, case_id)


@router.post("/sessions/{session_id}/investigate", response_model=ClinicalSessionEnvelope)
async def investigate_clinical_session(session_id: UUID, payload: ClinicalInvestigationRequest, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await clinical.investigate_session(db, user, session_id, payload.model_dump(exclude_none=True))


@router.post("/sessions/{session_id}/finalize", response_model=ClinicalSessionEnvelope)
async def finalize_clinical_session(session_id: UUID, payload: ClinicalFinalizeRequest, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await clinical.finalize_session(db, user, session_id, payload)


@router.post("/sessions/{session_id}/tutor", response_model=ClinicalSessionEnvelope)
async def tutor_clinical_session(session_id: UUID, payload: ClinicalTutorRequest, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    session = await clinical._owned_session(db, user, session_id)
    if session.status != "active":
        raise HTTPException(status_code=409, detail="A sessão não está activa.")
    detail = await clinical.session_details(db, user, session.id)
    safe_context = {"case_title": detail["caseData"].get("title", ""), "presentation": detail["caseData"].get("presentation", {}), "revealed_anamnesis": detail["caseData"].get("anamnesisCategories", []), "revealed_physical": detail["caseData"].get("physicalManeuvers", []), "ordered_exams": detail["caseData"].get("orderedExams", []), "student_responses": detail["caseData"].get("responses", {}), "mode": session.mode}
    from app.agents.graph import criza_graph
    try:
        result = await criza_graph.ainvoke({"query": payload.message, "session_id": f"clinical-{session.id}", "target_agent": payload.target_agent, "context": safe_context})
        answer = result.get("response", "Não foi possível gerar uma orientação neste momento.")
    except Exception:
        answer = "O Tutor Clínico está temporariamente indisponível. Continue a simulação e consulte as referências do caso."
    record_result = await db.execute(select(ClinicalResponse).where(ClinicalResponse.session_id == session.id, ClinicalResponse.stage_key == "tutor_messages"))
    record = record_result.scalar_one_or_none()
    messages = list((record.response or {}).get("items", [])) if record else []
    messages.append({"question": payload.message, "answer": answer})
    if record: record.response = {"items": messages[-30:]}
    else: db.add(ClinicalResponse(session_id=session.id, stage_key="tutor_messages", response={"items": messages[-30:]}))
    await db.commit()
    return await clinical.session_details(db, user, session.id)


@router.get("/performance")
async def get_clinical_performance(user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await clinical.performance_overview(db, user)
