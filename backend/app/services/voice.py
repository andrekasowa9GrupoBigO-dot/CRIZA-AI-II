"""Speech-to-text (Gemini) and configurable text-to-speech services."""
import asyncio
import io
import logging
import re
import wave

import httpx
from google import genai
from google.genai import types

from app.core.config import settings


logger = logging.getLogger(__name__)

SUPPORTED_AUDIO_TYPES = {
    "audio/webm", "audio/wav", "audio/x-wav", "audio/mpeg",
    "audio/mp4", "audio/ogg", "audio/flac", "audio/aac",
}
MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_TTS_CHARACTERS = 5000
MAX_TTS_BYTES = 8000
ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1"


class VoiceProviderUnavailable(RuntimeError):
    pass


def _tts_provider() -> str:
    provider = (settings.voice_tts_provider or "elevenlabs").strip().lower()
    return provider if provider in {"elevenlabs", "gemini"} else "elevenlabs"


def _elevenlabs_configured() -> bool:
    return bool(settings.elevenlabs_api_key.strip() and settings.elevenlabs_voice_id.strip())


def _gemini_configured() -> bool:
    return bool(settings.gemini_api_key.strip())


def provider_status() -> dict:
    provider = _tts_provider()
    tts_configured = _elevenlabs_configured() if provider == "elevenlabs" else _gemini_configured()
    tts_model = settings.elevenlabs_model_id if provider == "elevenlabs" else settings.gemini_tts_model
    return {
        "provider": provider,
        "configured": tts_configured,
        "stt": {"provider": "gemini", "available": _gemini_configured(), "model": settings.gemini_model},
        "tts": {
            "provider": provider,
            "available": tts_configured,
            "model": tts_model,
            "voice_configured": bool(settings.elevenlabs_voice_id.strip()) if provider == "elevenlabs" else True,
            "format": "audio/mpeg" if provider == "elevenlabs" else "audio/wav",
        },
        "browser_fallback": {"stt": True, "tts": True},
        "voice_cloning": {"available": False, "reason": "Voice cloning is disabled."},
    }


def tts_provider_name() -> str:
    return _tts_provider()


def tts_media_type() -> str:
    return "audio/mpeg" if _tts_provider() == "elevenlabs" else "audio/wav"


def _client():
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        raise VoiceProviderUnavailable("O serviço de reconhecimento Gemini não está configurado.")
    return genai.Client(api_key=api_key)


def _transcribe_sync(audio: bytes, mime_type: str, language: str) -> str:
    client = _client()
    prompt = (
        f"Transcreva integralmente o áudio em {language}. "
        "Preserve o idioma original, nomes próprios, terminologia médica e números. "
        "Não resuma, não traduza e não acrescente comentários. "
        "Devolva apenas o texto transcrito."
    )
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            types.Part.from_bytes(data=audio, mime_type=mime_type),
            prompt,
        ],
    )
    transcript = (getattr(response, "text", None) or "").strip()
    if not transcript:
        raise RuntimeError("O fornecedor não devolveu uma transcrição.")
    return transcript


async def transcribe_audio(audio: bytes, mime_type: str, language: str = "Português") -> str:
    if not audio:
        raise ValueError("O ficheiro de áudio está vazio.")
    if len(audio) > MAX_AUDIO_BYTES:
        raise ValueError("O áudio excede o limite de 20 MB.")
    if mime_type not in SUPPORTED_AUDIO_TYPES:
        raise ValueError("Formato de áudio não suportado.")
    return await asyncio.to_thread(_transcribe_sync, audio, mime_type, language)


def _pcm_to_wav(pcm: bytes, sample_rate: int = 24000) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm)
    return output.getvalue()


def _apply_vocal_direction(text: str) -> str:
    """Add Eleven v4 delivery cues without changing the spoken wording."""
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        return clean

    # A measured, reflective baseline supports the CRIZA academic persona.
    sentences = re.split(r"(?<=[.!?])\s+", clean)
    directed = ["[thoughtful]"]
    for sentence in sentences:
        item = sentence.strip()
        if not item:
            continue
        if item.endswith("?"):
            # Mark interrogative sentences so the model performs them as questions.
            directed.append(f"[curious] {item}")
        else:
            directed.append(item)
    return " ".join(directed)


def _synthesize_elevenlabs_sync(text: str) -> bytes:
    api_key = settings.elevenlabs_api_key.strip()
    voice_id = settings.elevenlabs_voice_id.strip()
    if not api_key or not voice_id:
        raise VoiceProviderUnavailable(
            "ElevenLabs não está configurado. Defina ELEVENLABS_API_KEY e ELEVENLABS_VOICE_ID no ambiente do backend."
        )

    url = f"{ELEVENLABS_BASE_URL}/text-to-speech/{voice_id}"
    headers = {"xi-api-key": api_key, "Accept": "audio/mpeg", "Content-Type": "application/json"}
    payload = {
        "text": _apply_vocal_direction(text),
        "model_id": settings.elevenlabs_model_id,
        "voice_settings": {
            # Eleven v4 supports stability and similarity_boost only.
            "stability": 0.40,
            "similarity_boost": 0.82,
        },
    }
    try:
        with httpx.Client(timeout=httpx.Timeout(45.0, connect=10.0)) as client:
            response = client.post(
                url,
                params={"output_format": "mp3_44100_128"},
                headers=headers,
                json=payload,
            )
        if response.status_code in (401, 403):
            raise VoiceProviderUnavailable(
                "A autenticação do ElevenLabs foi recusada. Verifique a credencial no ambiente do backend."
            )
        if response.status_code == 404:
            raise VoiceProviderUnavailable(
                "O Voice ID ou o modelo ElevenLabs não foi encontrado ou não está acessível à conta."
            )
        if response.status_code >= 400:
            try:
                detail = response.json().get("detail", {})
                if not isinstance(detail, dict):
                    detail = {}
                logger.warning(
                    "ElevenLabs TTS rejected request: status=%s type=%s code=%s param=%s message=%s request_id=%s",
                    response.status_code,
                    detail.get("type", ""),
                    detail.get("code", detail.get("status", "")),
                    detail.get("param", ""),
                    str(detail.get("message", ""))[:800],
                    detail.get("request_id", ""),
                )
            except (ValueError, AttributeError):
                logger.warning(
                    "ElevenLabs TTS rejected request: status=%s with a non-JSON error body",
                    response.status_code,
                )
        response.raise_for_status()
    except VoiceProviderUnavailable:
        raise
    except httpx.TimeoutException as exc:
        raise VoiceProviderUnavailable("O ElevenLabs demorou demasiado tempo a responder.") from exc
    except httpx.HTTPStatusError as exc:
        raise RuntimeError(f"ElevenLabs devolveu HTTP {exc.response.status_code}.") from exc
    except httpx.HTTPError as exc:
        raise VoiceProviderUnavailable("Não foi possível estabelecer ligação ao ElevenLabs.") from exc

    if not response.content or not response.headers.get("content-type", "").lower().startswith("audio/"):
        raise RuntimeError("O ElevenLabs não devolveu um ficheiro de áudio válido.")
    return response.content


def _synthesize_gemini_sync(text: str, voice_name: str, language: str) -> bytes:
    client = _client()
    response = client.models.generate_content(
        model=settings.gemini_tts_model,
        contents=text,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                language_code=language,
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                )
            ),
        ),
    )
    for candidate in getattr(response, "candidates", []) or []:
        content = getattr(candidate, "content", None)
        for part in getattr(content, "parts", []) or []:
            inline_data = getattr(part, "inline_data", None)
            data = getattr(inline_data, "data", None) if inline_data else None
            if data:
                return _pcm_to_wav(data)
    raise RuntimeError("O fornecedor não devolveu áudio sintetizado.")


def _synthesize_sync(text: str, voice_name: str, language: str) -> bytes:
    if _tts_provider() == "elevenlabs":
        return _synthesize_elevenlabs_sync(text)
    return _synthesize_gemini_sync(text, voice_name, language)


async def synthesize_speech(text: str, voice_name: str = "Kore", language: str = "pt-PT") -> bytes:
    clean_text = text.strip()
    if not clean_text:
        raise ValueError("O texto para síntese não pode estar vazio.")
    if len(clean_text) > MAX_TTS_CHARACTERS or len(clean_text.encode("utf-8")) > MAX_TTS_BYTES:
        raise ValueError("O texto excede o limite de síntese permitido.")
    return await asyncio.to_thread(_synthesize_sync, clean_text, voice_name, language)
