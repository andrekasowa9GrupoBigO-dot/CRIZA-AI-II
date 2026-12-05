import asyncio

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


def test_voice_status_does_not_expose_secrets(monkeypatch):
    monkeypatch.setattr(voice.settings, "voice_tts_provider", "elevenlabs")
    monkeypatch.setattr(voice.settings, "elevenlabs_api_key", "")
    client = TestClient(app)
    response = client.get("/api/voice/status")
    assert response.status_code == 200
    payload = response.json()
    assert payload["provider"] == "elevenlabs"
    assert payload["tts"]["provider"] == "elevenlabs"
    assert payload["tts"]["available"] is False
    assert "api_key" not in str(payload)
    assert payload["voice_cloning"]["available"] is False


def test_synthesis_rejects_whitespace_only_text():
    try:
        asyncio.run(voice.synthesize_speech("   "))
    except ValueError:
        pass
    else:
        raise AssertionError("Whitespace-only text should be rejected before provider access.")


def test_missing_elevenlabs_credentials_are_reported_without_network(monkeypatch):
    monkeypatch.setattr(voice.settings, "voice_tts_provider", "elevenlabs")
    monkeypatch.setattr(voice.settings, "elevenlabs_api_key", "")
    monkeypatch.setattr(voice.settings, "elevenlabs_voice_id", "OkCQEOXgnv10AKiuB1UY")
    try:
        voice._synthesize_elevenlabs_sync("Olá, sou o CRIZA.")
    except voice.VoiceProviderUnavailable as exc:
        assert "ELEVENLABS_API_KEY" in str(exc)
    else:
        raise AssertionError("Missing credentials must not call the provider.")


def test_elevenlabs_adapter_sends_expected_request(monkeypatch):
    monkeypatch.setattr(voice.settings, "elevenlabs_api_key", "test-key")
    monkeypatch.setattr(voice.settings, "elevenlabs_voice_id", "test-voice")
    monkeypatch.setattr(voice.settings, "elevenlabs_model_id", "eleven_multilingual_v2")
    captured = {}

    class FakeResponse:
        status_code = 200
        content = b"fake-mp3-audio"
        headers = {"content-type": "audio/mpeg"}

        def raise_for_status(self):
            return None

    class FakeClient:
        def __init__(self, **kwargs):
            captured["timeout"] = kwargs["timeout"]

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, **kwargs):
            captured["url"] = url
            captured.update(kwargs)
            return FakeResponse()

    monkeypatch.setattr(voice.httpx, "Client", FakeClient)
    audio = voice._synthesize_elevenlabs_sync("Olá, estudante.")
    assert audio == b"fake-mp3-audio"
    assert captured["url"].endswith("/text-to-speech/test-voice")
    assert captured["headers"]["xi-api-key"] == "test-key"
    assert captured["json"]["model_id"] == "eleven_multilingual_v2"
    assert captured["params"]["output_format"] == "mp3_44100_128"


def test_audio_limits_and_mime_types_are_explicit():
    assert voice.MAX_AUDIO_BYTES == 20 * 1024 * 1024
    assert voice.MAX_TTS_BYTES == 8000
    assert "audio/webm" in voice.SUPPORTED_AUDIO_TYPES
    assert "audio/wav" in voice.SUPPORTED_AUDIO_TYPES
    assert "application/octet-stream" not in voice.SUPPORTED_AUDIO_TYPES


def test_tts_output_media_type_tracks_selected_provider(monkeypatch):
    monkeypatch.setattr(voice.settings, "voice_tts_provider", "elevenlabs")
    assert voice.tts_media_type() == "audio/mpeg"
    monkeypatch.setattr(voice.settings, "voice_tts_provider", "gemini")
    assert voice.tts_media_type() == "audio/wav"
