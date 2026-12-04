"""Authenticated clinical catalogue and session endpoints (C1.2)."""
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import current_user
from app.clinical_api_schemas import (
    ClinicalBookmarkResponse, ClinicalCatalogResponse, ClinicalCaseDetailResponse,
    ClinicalExamRequest, ClinicalSessionCreateRequest, ClinicalSessionEnvelope,
    ClinicalSessionsEnvelope, ClinicalStageRequest,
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


@router.get("/cases/{case_id}", response_model=ClinicalCaseDetailResponse)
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
