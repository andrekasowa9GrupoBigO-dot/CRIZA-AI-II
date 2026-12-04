from fastapi.routing import APIRoute

from app.api.auth import current_user
from app.main import app
from app.api.training import AgentFeedbackRequest


def _routes_by_path():
    return {
        route.path: route
        for route in app.routes
        if isinstance(route, APIRoute)
    }


def _has_current_user_dependency(route):
    return any(dependency.call is current_user for dependency in route.dependant.dependencies)


def test_training_api_routes_are_registered():
    routes = _routes_by_path()
    assert "/api/training/stats" in routes
    assert "/api/training/ingest-text" in routes
    assert "/api/training/ingest-pdf" in routes
    assert "/api/training/documents" in routes
    assert "/api/training/feedback" in routes


def test_knowledge_and_training_mutations_require_authentication():
    routes = _routes_by_path()
    protected = [
        "/api/knowledge/documents",
        "/api/knowledge/search",
        "/api/training/stats",
        "/api/training/ingest-text",
        "/api/training/ingest-pdf",
        "/api/training/documents",
        "/api/training/feedback",
    ]
    for path in protected:
        assert _has_current_user_dependency(routes[path]), path


def test_feedback_rating_rejects_neutral_value():
    try:
        AgentFeedbackRequest(
            session_id="default",
            agent_name="global",
            user_query="Pergunta",
            agent_response="Resposta",
            rating=0,
        )
    except Exception:
        return
    raise AssertionError("A classificação neutra não deve ser aceite.")
