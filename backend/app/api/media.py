"""Authenticated private media upload, retrieval and multimodal analysis."""
from __future__ import annotations

from pathlib import PurePosixPath
from urllib.parse import quote
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import current_user
from app.db.models import InteractiveTour, MediaAsset, UserAccount
from app.db.session import AsyncSessionLocal, get_db
from app.services.multimodal import MediaValidationError, validate_media
from app.services.multimodal_analysis import analyse_asset
from app.services.object_storage import MediaStorageError, delete_object, read_object, store_object
from app.core.config import settings
from app.services.interactive_tours import generate_interactive_tour

router = APIRouter(prefix="/media", tags=["Multimodal Media"])


class InteractiveTourRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(default="Anatomia Humana", min_length=1, max_length=300)
    context: str | None = Field(default=None, max_length=3000)
    language: str = Field(default="pt", min_length=2, max_length=20)
    organ_id: str | None = Field(default=None, max_length=100)
    focus_organ: bool = False


class MediaAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str = Field(default="Analisa este material para fins de estudo em Medicina.", min_length=2, max_length=5000)


def _serialize(asset: MediaAsset, *, include_analysis: bool = True) -> dict:
    return {
        "id": str(asset.id),
        "asset_id": str(asset.id),
        "kind": asset.asset_kind,
        "filename": asset.original_filename,
        "mime_type": asset.mime_type,
        "size_bytes": asset.size_bytes,
        "sha256": asset.sha256,
        "status": asset.status,
        "analysis": asset.analysis if include_analysis else None,
        "failure_reason": asset.failure_reason,
        "created_at": asset.created_at,
        "updated_at": asset.updated_at,
    }


async def _owned_asset(db: AsyncSession, asset_id: UUID, user: UserAccount) -> MediaAsset:
    result = await db.execute(
        select(MediaAsset).where(
            MediaAsset.id == asset_id,
            MediaAsset.owner_user_id == user.id,
        )
    )
    asset = result.scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=404, detail="Ficheiro não encontrado.")
    return asset


async def _process_asset(asset_id: UUID, owner_id: UUID, prompt: str) -> None:
    """Best-effort in-process background task; status is persisted for polling."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(MediaAsset).where(
                MediaAsset.id == asset_id,
                MediaAsset.owner_user_id == owner_id,
            )
        )
        asset = result.scalar_one_or_none()
        if asset is None or asset.status not in {"queued", "uploaded"}:
            return
        asset.status = "processing"
        asset.failure_reason = None
        await db.commit()
        try:
            content = await read_object(asset.storage_key, asset.storage_backend)
            result_data = await analyse_asset(
                content=content,
                mime_type=asset.mime_type,
                filename=asset.original_filename,
                prompt=prompt,
            )
            asset.analysis = result_data
            asset.status = "completed"
            asset.failure_reason = None
        except Exception:
            asset.status = "failed"
            asset.failure_reason = "Não foi possível processar o ficheiro. Verifique a configuração do modelo e tente novamente."
        await db.commit()


@router.post("/assets", status_code=status.HTTP_201_CREATED)
async def upload_asset(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    content = await file.read(settings.media_max_file_bytes + 1)
    await file.close()
    try:
        metadata = validate_media(file.filename, content)
    except MediaValidationError as exc:
        code = 413 if len(content) > settings.media_max_file_bytes else 422
        raise HTTPException(status_code=code, detail=str(exc)) from exc

    asset_id = uuid4()
    storage_key = asset_id.hex
    try:
        backend = await store_object(storage_key, content, metadata["mime_type"])
    except MediaStorageError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    asset = MediaAsset(
        id=asset_id,
        owner_user_id=user.id,
        asset_kind=metadata["asset_kind"],
        original_filename=metadata["filename"],
        mime_type=metadata["mime_type"],
        size_bytes=metadata["size_bytes"],
        sha256=metadata["sha256"],
        storage_key=storage_key,
        storage_backend=backend,
        status="uploaded",
        analysis=None,
    )
    try:
        db.add(asset)
        await db.commit()
        await db.refresh(asset)
    except Exception as exc:
        await db.rollback()
        try:
            await delete_object(storage_key, backend)
        except MediaStorageError:
            pass
        raise HTTPException(status_code=503, detail="Não foi possível registar o ficheiro.") from exc
    return _serialize(asset, include_analysis=False)


@router.get("/assets")
async def list_assets(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    result = await db.execute(
        select(MediaAsset)
        .where(MediaAsset.owner_user_id == user.id)
        .order_by(MediaAsset.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    assets = result.scalars().all()
    return {"assets": [_serialize(asset, include_analysis=False) for asset in assets], "limit": limit, "offset": offset}


@router.get("/assets/{asset_id}")
async def get_asset(
    asset_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    asset = await _owned_asset(db, asset_id, user)
    return _serialize(asset)


@router.get("/assets/{asset_id}/content")
async def get_asset_content(
    asset_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    asset = await _owned_asset(db, asset_id, user)
    try:
        content = await read_object(asset.storage_key, asset.storage_backend)
    except MediaStorageError as exc:
        raise HTTPException(status_code=503, detail="Ficheiro privado indisponível.") from exc
    disposition = "inline" if asset.asset_kind == "image" else "attachment"
    filename = quote(PurePosixPath(asset.original_filename).name)
    return Response(
        content=content,
        media_type=asset.mime_type,
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{filename}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/assets/{asset_id}/analyze", status_code=status.HTTP_202_ACCEPTED)
async def analyze_asset(
    asset_id: UUID,
    payload: MediaAnalysisRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    asset = await _owned_asset(db, asset_id, user)
    if asset.status == "processing" or asset.status == "queued":
        return {"asset_id": str(asset.id), "status": asset.status}
    if asset.status == "completed":
        return {"asset_id": str(asset.id), "status": "completed", "analysis": asset.analysis}
    asset.status = "queued"
    asset.failure_reason = None
    await db.commit()
    background_tasks.add_task(_process_asset, asset.id, user.id, payload.prompt)
    return {"asset_id": str(asset.id), "status": "queued"}


@router.delete("/assets/{asset_id}")
async def delete_asset(
    asset_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    asset = await _owned_asset(db, asset_id, user)
    if asset.status in {"queued", "processing"}:
        raise HTTPException(status_code=409, detail="Aguarde a conclusão do processamento antes de eliminar o ficheiro.")
    try:
        await delete_object(asset.storage_key, asset.storage_backend)
    except MediaStorageError as exc:
        raise HTTPException(status_code=503, detail="Não foi possível eliminar o ficheiro armazenado.") from exc
    await db.delete(asset)
    await db.commit()
    return {"asset_id": str(asset_id), "status": "deleted"}


@router.post("/tours", status_code=status.HTTP_201_CREATED)
async def generate_tour(
    payload: InteractiveTourRequest,
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    script = await generate_interactive_tour(
        topic=payload.topic,
        language=payload.language,
        context=payload.context,
        organ_id=payload.organ_id,
        focus_organ=payload.focus_organ,
    )
    job_id = f"tour-{uuid4().hex[:12]}"
    tour = InteractiveTour(
        owner_user_id=user.id,
        job_id=job_id,
        title=script["title"],
        script=script,
        provider="criza-interactive-tour",
    )
    try:
        db.add(tour)
        await db.commit()
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível guardar o roteiro 3D.") from exc
    return {
        "job_id": job_id,
        "mode": "interactive_3d_tour",
        "status": "done",
        "title": script["title"],
        "script": script,
        "provider": tour.provider,
    }


@router.get("/tours/{job_id}")
async def get_tour(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    user: UserAccount = Depends(current_user),
):
    result = await db.execute(
        select(InteractiveTour).where(
            InteractiveTour.job_id == job_id,
            InteractiveTour.owner_user_id == user.id,
        )
    )
    tour = result.scalar_one_or_none()
    if tour is None:
        raise HTTPException(status_code=404, detail="Roteiro 3D não encontrado.")
    return {
        "job_id": tour.job_id,
        "mode": "interactive_3d_tour",
        "status": "done",
        "title": tour.title,
        "script": tour.script,
        "provider": tour.provider,
    }
