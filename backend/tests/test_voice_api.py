import asyncio
import io
import wave

from fastapi.testclient import TestClient

from app.main import app
from app.services import voice


def test_voice_routes_are_registered_with_expected_contracts():
    schema = app.openapi()
    paths = schema["paths"]
    assert "/api/voice/status" in paths
    assert "/api/voice/transcribe" in paths
    assert "/api/voice/synthesize" in paths
    assert "/api/voice/profiles" in paths

    synth = paths["/api/voice/synthesize"]["post"]
    assert synth["requestBody"]["content"]["application/json"]["schema"]["$ref"].endswith("/SpeechSynthesisRequest")


def test_private_voice_routes_require_bearer_auth():
    client = TestClient(app)
    assert client.get("/api/voice/profiles").status_code == 401
    assert client.post("/api/voice/synthesize", json={"text": "Olá"}).status_code == 401
    assert client.post("/api/voice/transcribe", files={"audio": ("sample.webm", b"audio", "audio/webm")}).status_code == 401


def test_voice_status_does_not_expose_secrets():
    client = TestClient(app)
    response = client.get("/api/voice/status")
    assert response.status_code == 200
    payload = response.json()
    assert payload["provider"] == "gemini"
    assert "api_key" not in payload
    assert payload["voice_cloning"]["available"] is False


def test_synthesis_rejects_whitespace_only_text():
    try:
        asyncio.run(voice.synthesize_speech("   "))
    except ValueError:
        pass
    else:
        raise AssertionError("Whitespace-only text should be rejected before provider access.")


def test_audio_limits_and_mime_types_are_explicit():
    assert voice.MAX_AUDIO_BYTES == 20 * 1024 * 1024
    assert voice.MAX_TTS_BYTES == 8000
    assert "audio/webm" in voice.SUPPORTED_AUDIO_TYPES
    assert "audio/wav" in voice.SUPPORTED_AUDIO_TYPES
    assert "application/octet-stream" not in voice.SUPPORTED_AUDIO_TYPES


def test_pcm_is_wrapped_in_a_valid_wav_container():
    wav_bytes = voice._pcm_to_wav(b"\x00\x00" * 240)
    with wave.open(io.BytesIO(wav_bytes), "rb") as wav:
        assert wav.getnchannels() == 1
        assert wav.getframerate() == 24000
        assert wav.getsampwidth() == 2
        assert wav.getnframes() == 240
