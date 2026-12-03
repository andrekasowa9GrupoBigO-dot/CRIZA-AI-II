from app.main import app


def test_fastapi_exposes_legacy_health_and_agent_routes():
    routes = {(method, route.path) for route in app.routes for method in (getattr(route, "methods", None) or set())}
    assert ("GET", "/api/health") in routes
    assert ("GET", "/api/agents") in routes
    assert ("POST", "/api/agents/ask") in routes
    assert ("POST", "/api/chat/message") in routes
    assert ("GET", "/api/agents/history/{session_id}") in routes
    assert ("DELETE", "/api/agents/history/{session_id}") in routes


def test_fastapi_keeps_persistent_conversation_read_route():
    routes = {(method, route.path) for route in app.routes for method in (getattr(route, "methods", None) or set())}
    assert ("GET", "/api/conversations/{session_id}") in routes
    assert ("POST", "/api/knowledge/documents") in routes
    assert ("POST", "/api/knowledge/search") in routes
    assert ("GET", "/api/knowledge/documents") in routes
    assert ("DELETE", "/api/knowledge/documents/{doc_id}") in routes



def test_fastapi_exposes_persistent_auth_and_profile_routes():
    routes = {(method, route.path) for route in app.routes for method in (getattr(route, "methods", None) or set())}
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
