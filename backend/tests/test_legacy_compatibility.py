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
