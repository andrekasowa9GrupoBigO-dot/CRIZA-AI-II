import uuid
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import UserAccount
from app.db.session import get_db
from app.schemas import (
    EmailStr, OkResponse, OnboardingEnvelope, OnboardingUpdate,
    OnboardingUpdateResponse, ProfileEnvelope, ProfileUpdate,
    ProfilesEnvelope, UserEnvelope,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])
profile_router = APIRouter(tags=["User Profiles"])


def _public_user(user: UserAccount) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "provider": user.provider,
        "avatarUrl": user.avatar_url or "",
        "onboarding": user.onboarding or {},
    }


async def current_user(
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> UserAccount:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Autenticação necessária.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Token de acesso inválido.")
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase Auth não está configurado no backend.")

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Não foi possível validar a sessão no Supabase Auth.") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=401, detail="Sessão expirada ou inválida.")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Falha ao validar a identidade no Supabase Auth.")

    try:
        identity = response.json()
        user_id = UUID(identity["id"])
    except (ValueError, KeyError, TypeError):
        raise HTTPException(status_code=401, detail="Identidade Supabase inválida.")

    # The SQLAlchemy after_begin hook applies this identity as transaction-local
    # auth.uid() context before every query/commit cycle in this request.
    db.sync_session.info["supabase_user_id"] = str(user_id)
    result = await db.execute(select(UserAccount).where(UserAccount.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=403, detail="Perfil CRIZA ainda não foi provisionado para esta conta.")
    return user


@router.get("/me", response_model=UserEnvelope)
async def me(user: UserAccount = Depends(current_user)):
    return {"user": _public_user(user)}


@router.get("/profiles", response_model=ProfilesEnvelope)
async def profiles(user: UserAccount = Depends(current_user)):
    return {"profiles": [_public_user(user)]}


@router.post("/logout", response_model=OkResponse)
async def logout(user: UserAccount = Depends(current_user)):
    # Supabase signOut is performed by the frontend SDK; this endpoint only
    # preserves compatibility for clients that still call the FastAPI route.
    return {"ok": True}


@profile_router.get("/profile/by-email", response_model=ProfileEnvelope)
async def get_profile_by_email(email: EmailStr, user: UserAccount = Depends(current_user)):
    if user.email.lower() != str(email).lower():
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    return {"profile": _public_user(user)}


@profile_router.get("/profile/{user_id}", response_model=ProfileEnvelope)
async def get_profile(user_id: UUID, user: UserAccount = Depends(current_user)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    return {"profile": _public_user(user)}


@profile_router.put("/profile/{user_id}", response_model=ProfileEnvelope)
async def update_profile(
    user_id: UUID,
    payload: ProfileUpdate,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.avatarUrl is not None:
        user.avatar_url = payload.avatarUrl
    if payload.onboarding is not None:
        user.onboarding = payload.onboarding
    await db.commit()
    await db.refresh(user)
    return {"profile": _public_user(user)}


@profile_router.get("/onboarding/{user_id}", response_model=OnboardingEnvelope)
async def get_onboarding(user_id: UUID, user: UserAccount = Depends(current_user)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Dados de onboarding não encontrados.")
    return {"onboarding": user.onboarding or {}}


@profile_router.put("/onboarding/{user_id}", response_model=OnboardingUpdateResponse)
async def update_onboarding(
    user_id: UUID,
    payload: OnboardingUpdate,
    user: UserAccount = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Dados de onboarding não encontrados.")
    user.onboarding = payload.onboarding
    await db.commit()
    return {"ok": True, "onboarding": user.onboarding}
