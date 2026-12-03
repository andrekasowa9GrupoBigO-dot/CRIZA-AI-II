from fastapi.testclient import TestClient

from app.main import app


def registered_routes():
    """Inspect the public API contract rather than FastAPI's internal route storage."""
    return {
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        for method in operations
        if method.lower() in {"get", "post", "put", "patch", "delete", "options", "head"}
    }


def test_fastapi_exposes_legacy_health_and_agent_routes():
    routes = registered_routes()
    # The canonical health endpoint is documented; the legacy alias is
    # intentionally excluded from OpenAPI and must be checked over HTTP.
    assert ("GET", "/health") in routes
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

    assert ("GET", "/api/agents") in routes
    assert ("POST", "/api/agents/ask") in routes
    assert ("POST", "/api/chat/message") in routes
    assert ("GET", "/api/agents/history/{session_id}") in routes
    assert ("DELETE", "/api/agents/history/{session_id}") in routes


def test_fastapi_keeps_persistent_conversation_read_route():
    routes = registered_routes()
    assert ("GET", "/api/conversations/{session_id}") in routes
    assert ("POST", "/api/knowledge/documents") in routes
    assert ("POST", "/api/knowledge/search") in routes
    assert ("GET", "/api/knowledge/documents") in routes
    assert ("DELETE", "/api/knowledge/documents/{doc_id}") in routes


def test_fastapi_exposes_persistent_auth_and_profile_routes():
    routes = registered_routes()
    assert ("POST", "/api/auth/register") in routes
    assert ("POST", "/api/auth/login") in routes
    assert ("POST", "/api/auth/logout") in routes
    assert ("GET", "/api/auth/me") in routes
    assert ("GET", "/api/auth/profiles") in routes
    assert ("GET", "/api/profile/{user_id}") in routes
    assert ("PUT", "/api/profile/{user_id}") in routes
    assert ("GET", "/api/onboarding/{user_id}") in routes
    assert ("PUT", "/api/onboarding/{user_id}") in routes


def test_password_hash_uses_salted_pbkdf2_and_rejects_wrong_password():
    from app.api.auth import _password_hash, _verify_password

    encoded = _password_hash("correct horse battery staple")
    assert encoded.startswith("pbkdf2_sha256$")
    assert _verify_password("correct horse battery staple", encoded)
    assert not _verify_password("wrong password", encoded)
    assert _password_hash("correct horse battery staple") != encoded
