"""Gemini-backed speech services for the authenticated voice API."""
import asyncio
import io
import wave

from google import genai
from google.genai import types

from app.core.config import settings


SUPPORTED_AUDIO_TYPES = {
    "audio/webm", "audio/wav", "audio/x-wav", "audio/mpeg",
    "audio/mp4", "audio/ogg", "audio/flac", "audio/aac",
}
MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_TTS_CHARACTERS = 5000
MAX_TTS_BYTES = 8000


class VoiceProviderUnavailable(RuntimeError):
    pass


def provider_status() -> dict:
    configured = bool(settings.gemini_api_key.strip())
    return {
        "provider": "gemini",
        "configured": configured,
        "stt": {"available": configured, "model": settings.gemini_model},
        "tts": {
            "available": configured,
            "model": settings.gemini_tts_model,
            "format": "audio/wav",
        },
        "browser_fallback": {"stt": True, "tts": True},
        "voice_cloning": {"available": False, "reason": "Not enabled in C2."},
    }


def _client():
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        raise VoiceProviderUnavailable("O serviço de voz Gemini não está configurado.")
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


def _synthesize_sync(text: str, voice_name: str, language: str) -> bytes:
    client = _client()
    response = client.models.generate_content(
        model=settings.gemini_tts_model,
        contents=text,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                language_code=language,
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(
                        voice_name=voice_name
                    )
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


async def synthesize_speech(text: str, voice_name: str = "Kore", language: str = "pt-PT") -> bytes:
    clean_text = text.strip()
    if not clean_text:
        raise ValueError("O texto para síntese não pode estar vazio.")
    if len(clean_text) > MAX_TTS_CHARACTERS or len(clean_text.encode("utf-8")) > MAX_TTS_BYTES:
        raise ValueError("O texto excede o limite de síntese permitido.")
    return await asyncio.to_thread(_synthesize_sync, clean_text, voice_name, language)
