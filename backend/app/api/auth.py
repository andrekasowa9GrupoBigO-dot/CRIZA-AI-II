import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
import httpx
import jwt
from jwt import PyJWK
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AuthSession, UserAccount
from app.db.session import get_db
from app.core.config import settings
from app.schemas import (
    EmailStr,
    AuthSessionResponse, LoginRequest, OkResponse, OnboardingEnvelope,
    OnboardingUpdate, OnboardingUpdateResponse, ProfileEnvelope,
    ProfileUpdate, ProfilesEnvelope, RegisterRequest, UserEnvelope,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])
profile_router = APIRouter(tags=["User Profiles"])
SESSION_DAYS = 14
PBKDF2_ITERATIONS = 310_000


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


_SUPABASE_JWKS_CACHE: tuple[dict, float] | None = None

async def _get_supabase_jwks() -> dict:
    global _SUPABASE_JWKS_CACHE
    if _SUPABASE_JWKS_CACHE is not None and time.monotonic() - _SUPABASE_JWKS_CACHE[1] < 600:
        return _SUPABASE_JWKS_CACHE[0]
    if not settings.supabase_url:
        raise HTTPException(status_code=503, detail="A autenticação Supabase não está configurada.")
    url = settings.supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            _SUPABASE_JWKS_CACHE = (response.json(), time.monotonic())
            return _SUPABASE_JWKS_CACHE[0]
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Não foi possível validar a autenticação.") from exc


async def _verify_supabase_token(token: str) -> dict:
    try:
        header = jwt.get_unverified_header(token)
        algorithm = header.get("alg")

        # Supabase projects may still use the legacy HS256 signing secret.
        # Validate those tokens against Auth's /user endpoint; never expose or
        # copy the JWT signing secret into the application.
        if algorithm == "HS256":
            if not settings.supabase_publishable_key:
                raise HTTPException(status_code=503, detail="Configure SUPABASE_PUBLISHABLE_KEY para validar sessões HS256.")
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(
                    settings.supabase_url.rstrip("/") + "/auth/v1/user",
                    headers={
                        "apikey": settings.supabase_publishable_key,
                        "Authorization": f"Bearer {token}",
                    },
                )
            if response.status_code != 200:
                raise HTTPException(status_code=401, detail="Token de autenticação inválido ou expirado.")
            user = response.json()
            if not user.get("email") or not user.get("email_confirmed_at"):
                raise HTTPException(status_code=403, detail="Confirme o seu endereço de e-mail para continuar.")
            return {
                "sub": user.get("id"),
                "email": user.get("email"),
                "user_metadata": user.get("user_metadata") or {},
            }

        if algorithm not in {"ES256", "RS256"}:
            raise HTTPException(status_code=401, detail="Algoritmo de assinatura Supabase não suportado.")
        kid = header.get("kid")
        if not kid:
            raise HTTPException(status_code=401, detail="Token sem identificador de chave.")
        jwks = await _get_supabase_jwks()
        key_data = next((item for item in jwks.get("keys", []) if item.get("kid") == kid), None)
        if not key_data:
            global _SUPABASE_JWKS_CACHE
            _SUPABASE_JWKS_CACHE = None
            jwks = await _get_supabase_jwks()
            key_data = next((item for item in jwks.get("keys", []) if item.get("kid") == kid), None)
        if not key_data:
            raise HTTPException(status_code=401, detail="Chave de assinatura do token desconhecida.")
        return jwt.decode(
            token,
            PyJWK.from_dict(key_data).key,
            algorithms=[algorithm],
            audience="authenticated",
            issuer=settings.supabase_url.rstrip("/") + "/auth/v1",
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
    except HTTPException:
        raise
    except (jwt.PyJWTError, httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="Token de autenticação inválido ou expirado.") from exc

async def current_user(authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)) -> UserAccount:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Autenticação necessária.")
    token = authorization.split(" ", 1)[1].strip()
    if len(token) < 32:
        raise HTTPException(status_code=401, detail="Sessão inválida.")

    # Preserve validation of sessions issued before the Supabase migration.
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    result = await db.execute(select(AuthSession, UserAccount).join(UserAccount, UserAccount.id == AuthSession.user_id).where(AuthSession.token_hash == token_hash, AuthSession.expires_at > datetime.now(timezone.utc)))
    pair = result.first()
    if pair:
        return pair[1]

    claims = await _verify_supabase_token(token)
    try:
        supabase_user_id = UUID(str(claims["sub"]))
    except (ValueError, KeyError) as exc:
        raise HTTPException(status_code=401, detail="Identidade Supabase inválida.") from exc

    result = await db.execute(select(UserAccount).where(UserAccount.id == supabase_user_id))
    user = result.scalar_one_or_none()
    if user:
        return user

    email = str(claims["email"]).strip().lower()
    result = await db.execute(select(UserAccount).where(UserAccount.email == email))
    user = result.scalar_one_or_none()
    if user:
        return user

    metadata = claims.get("user_metadata") or {}
    name = str(metadata.get("full_name") or metadata.get("name") or email.split("@")[0])[:200]
    user = UserAccount(id=supabase_user_id, email=email, name=name, password_hash=None, provider="supabase", avatar_url=str(metadata.get("avatar_url") or ""), onboarding={})
    db.add(user)
    try:
        await db.commit()
        await db.refresh(user)
    except IntegrityError as exc:
        await db.rollback()
        result = await db.execute(select(UserAccount).where(UserAccount.email == email))
        user = result.scalar_one_or_none()
        if not user:
            raise HTTPException(status_code=409, detail="Não foi possível associar a conta ao perfil CRIZA.") from exc
    return user

async def _issue_session(user: UserAccount, db: AsyncSession) -> dict:
    token = secrets.token_urlsafe(48)
    db.add(AuthSession(user_id=user.id, token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)))
    await db.commit()
    return {"access_token": token, "token_type": "bearer", "expires_in": SESSION_DAYS * 86400, "user": _public_user(user)}


@router.post("/register", status_code=201, response_model=AuthSessionResponse)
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


@router.post("/login", response_model=AuthSessionResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(UserAccount).where(UserAccount.email == str(payload.email).lower().strip()))
    user = result.scalar_one_or_none()
    if not user or not _verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email ou palavra-passe incorrectos.")
    return await _issue_session(user, db)


@router.post("/logout", response_model=OkResponse)
async def logout(user: UserAccount = Depends(current_user), authorization: str = Header(), db: AsyncSession = Depends(get_db)):
    token = authorization.split(" ", 1)[1].strip()
    result = await db.execute(select(AuthSession).where(AuthSession.token_hash == hashlib.sha256(token.encode()).hexdigest(), AuthSession.user_id == user.id))
    session = result.scalar_one_or_none()
    if session:
        await db.delete(session)
        await db.commit()
    return {"ok": True}


@router.get("/me", response_model=UserEnvelope)
async def me(user: UserAccount = Depends(current_user)):
    return {"user": _public_user(user)}


@router.get("/profiles", response_model=ProfilesEnvelope)
async def profiles(user: UserAccount = Depends(current_user)):
    return {"profiles": [_public_user(user)]}


@profile_router.get("/profile/by-email", response_model=ProfileEnvelope)
async def get_profile_by_email(email: EmailStr, user: UserAccount = Depends(current_user)):
    if user.email != str(email).lower():
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    return {"profile": _public_user(user)}


@profile_router.get("/profile/{user_id}", response_model=ProfileEnvelope)
async def get_profile(user_id: UUID, user: UserAccount = Depends(current_user)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    return {"profile": _public_user(user)}


@profile_router.put("/profile/{user_id}", response_model=ProfileEnvelope)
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


@profile_router.get("/onboarding/{user_id}", response_model=OnboardingEnvelope)
async def get_onboarding(user_id: UUID, user: UserAccount = Depends(current_user)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Dados de onboarding não encontrados.")
    return {"onboarding": user.onboarding or {}}


@profile_router.put("/onboarding/{user_id}", response_model=OnboardingUpdateResponse)
async def update_onboarding(user_id: UUID, payload: OnboardingUpdate, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if user.id != user_id:
        raise HTTPException(status_code=404, detail="Dados de onboarding não encontrados.")
    user.onboarding = payload.onboarding
    await db.commit()
    return {"ok": True, "onboarding": user.onboarding}
