import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AuthSession, UserAccount
from app.db.session import get_db

router = APIRouter(prefix="/auth", tags=["Authentication"])
profile_router = APIRouter(tags=["User Profiles"])
SESSION_DAYS = 14
PBKDF2_ITERATIONS = 310_000


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=10, max_length=256)
    provider: str = Field(default="local", pattern="^local$")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    avatarUrl: str | None = Field(default=None, max_length=2000)
    onboarding: dict | None = None


class OnboardingUpdate(BaseModel):
    onboarding: dict


def _password_hash(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return "pbkdf2_sha256$" + str(PBKDF2_ITERATIONS) + "$" + salt.hex() + "$" + digest.hex()


def _verify_password(password: str, encoded: str | None) -> bool:
    if not encoded:
        return False
    try:
        algorithm, iterations, salt_hex, digest_hex = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations)).hex()
        return hmac.compare_digest(actual, digest_hex)
    except (ValueError, TypeError):
        return False


def _public_user(user: UserAccount) -> dict:
    return {"id": str(user.id), "email": user.email, "name": user.name, "provider": user.provider, "avatarUrl": user.avatar_url or "", "onboarding": user.onboarding or {}}


async def current_user(authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)) -> UserAccount:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Autenticação necessária.")
    token = authorization.split(" ", 1)[1].strip()
    if len(token) < 32:
        raise HTTPException(status_code=401, detail="Sessão inválida.")
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    result = await db.execute(select(AuthSession, UserAccount).join(UserAccount, UserAccount.id == AuthSession.user_id).where(AuthSession.token_hash == token_hash, AuthSession.expires_at > datetime.now(timezone.utc)))
    pair = result.first()
    if not pair:
        raise HTTPException(status_code=401, detail="Sessão expirada ou inválida.")
    return pair[1]


async def _issue_session(user: UserAccount, db: AsyncSession) -> dict:
    token = secrets.token_urlsafe(48)
    db.add(AuthSession(user_id=user.id, token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)))
    await db.commit()
    return {"access_token": token, "token_type": "bearer", "expires_in": SESSION_DAYS * 86400, "user": _public_user(user)}


@router.post("/register", status_code=201)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    email = str(payload.email).lower().strip()
    existing = await db.execute(select(UserAccount).where(UserAccount.email == email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Já existe uma conta associada a este email.")
    user = UserAccount(email=email, name=payload.name.strip(), password_hash=_password_hash(payload.password), provider="local", onboarding={})
    db.add(user)
    try:
        await db.flush()
        return await _issue_session(user, db)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Já existe uma conta associada a este email.") from exc


@router.post("/login")
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(UserAccount).where(UserAccount.email == str(payload.email).lower().strip()))
    user = result.scalar_one_or_none()
    if not user or not _verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email ou palavra-passe incorrectos.")
    return await _issue_session(user, db)


@router.post("/logout")
async def logout(user: UserAccount = Depends(current_user), authorization: str = Header(), db: AsyncSession = Depends(get_db)):
    token = authorization.split(" ", 1)[1].strip()
    result = await db.execute(select(AuthSession).where(AuthSession.token_hash == hashlib.sha256(token.encode()).hexdigest(), AuthSession.user_id == user.id))
    session = result.scalar_one_or_none()
    if session:
        await db.delete(session)
        await db.commit()
    return {"ok": True}


@router.get("/me")
async def me(user: UserAccount = Depends(current_user)):
    return {"user": _public_user(user)}


@router.get("/profiles")
async def profiles(user: UserAccount = Depends(current_user)):
    return {"profiles": [_public_user(user)]}


@profile_router.get("/profile/by-email")
async def get_profile_by_email(email: EmailStr, user: UserAccount = Depends(current_user)):
    if user.email != str(email).lower():
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    return {"profile": _public_user(user)}

@profile_router.get("/profile/{user_id}")
async def get_profile(user_id: UUID, user: UserAccount = Depends(current_user)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    return {"profile": _public_user(user)}



@profile_router.put("/profile/{user_id}")
async def update_profile(user_id: UUID, payload: ProfileUpdate, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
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


@profile_router.get("/onboarding/{user_id}")
async def get_onboarding(user_id: UUID, user: UserAccount = Depends(current_user)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Dados de onboarding não encontrados.")
    return {"onboarding": user.onboarding or {}}


@profile_router.put("/onboarding/{user_id}")
async def update_onboarding(user_id: UUID, payload: OnboardingUpdate, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Dados de onboarding não encontrados.")
    user.onboarding = payload.onboarding
    await db.commit()
    return {"ok": True, "onboarding": user.onboarding}
