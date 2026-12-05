"""Authenticated speech-to-text and text-to-speech endpoints."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field

from app.api.auth import current_user
from app.core.config import settings
from app.db.models import UserAccount
from app.services.voice import (
    MAX_AUDIO_BYTES,
    SUPPORTED_AUDIO_TYPES,
    VoiceProviderUnavailable,
    provider_status,
    synthesize_speech,
    transcribe_audio,
    tts_media_type,
    tts_provider_name,
)

router = APIRouter(prefix="/voice", tags=["Voice"])


class SpeechSynthesisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=5000)
    language: str = Field(default="pt-PT", max_length=12)
    voice: str = Field(default="Kore", pattern="^[A-Za-z0-9_-]{1,80}$")


class SpeechTranscriptionResponse(BaseModel):
    transcript: str
    language: str
    provider: str = "gemini"


@router.get("/status")
async def get_voice_status():
    return provider_status()


@router.get("/profiles")
async def get_voice_profiles(_user: UserAccount = Depends(current_user)):
    return {"profiles": [], "voice_cloning_enabled": False}


@router.post("/clone-profile", status_code=status.HTTP_410_GONE)
async def clone_voice_profile(_user: UserAccount = Depends(current_user)):
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="A clonagem de voz está desactivada. O CRIZA utiliza vozes padrão dos fornecedores.",
    )


@router.delete("/profiles/{profile_id}", status_code=status.HTTP_404_NOT_FOUND)
async def delete_voice_profile(profile_id: str, _user: UserAccount = Depends(current_user)):
    raise HTTPException(status_code=404, detail="Perfil vocal não encontrado.")


@router.post("/transcribe", response_model=SpeechTranscriptionResponse)
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form(default="Português"),
    _user: UserAccount = Depends(current_user),
):
    mime_type = (audio.content_type or "").split(";", 1)[0].lower()
    if mime_type not in SUPPORTED_AUDIO_TYPES:
        raise HTTPException(status_code=415, detail="Formato de áudio não suportado.")
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="O áudio excede o limite de 20 MB.")
    try:
        transcript = await transcribe_audio(data, mime_type, language)
        return {"transcript": transcript, "language": language, "provider": "gemini"}
    except VoiceProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Falha ao transcrever o áudio.") from exc


@router.post("/synthesize")
async def synthesize(
    payload: SpeechSynthesisRequest,
    _user: UserAccount = Depends(current_user),
):
    try:
        audio = await synthesize_speech(payload.text, payload.voice, payload.language)
        provider = tts_provider_name()
        media_type = tts_media_type()
        return Response(content=audio, media_type=media_type, headers={
            "Cache-Control": "no-store",
            "X-Voice-Provider": provider,
        })
    except VoiceProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Falha ao sintetizar a voz.") from exc
