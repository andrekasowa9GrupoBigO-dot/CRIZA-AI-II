from fastapi.routing import APIRoute

from app.api.auth import current_user
from app.api.knowledge import router as knowledge_router
from app.api.training import router as training_router, AgentFeedbackRequest


def _route_map(router):
    return {
        route.path: route
        for route in router.routes
        if isinstance(route, APIRoute)
    }


def _has_current_user_dependency(route):
    return any(dependency.call is current_user for dependency in route.dependant.dependencies)


def test_training_api_routes_are_registered_on_router():
    routes = _route_map(training_router)
    assert {"/stats", "/ingest-text", "/ingest-pdf", "/documents", "/feedback"} <= set(routes)


def test_knowledge_and_training_routes_require_authentication():
    knowledge_routes = _route_map(knowledge_router)
    training_routes = _route_map(training_router)
    protected_knowledge = [("/documents", "GET"), ("/documents", "POST"), ("/documents/{doc_id}", "DELETE"), ("/search", "POST")]
    protected_training = [("/stats", "GET"), ("/ingest-text", "POST"), ("/ingest-pdf", "POST"), ("/documents", "GET"), ("/documents", "DELETE"), ("/feedback", "POST")]

    for path, method in protected_knowledge:
        route = next(item for item in knowledge_router.routes if isinstance(item, APIRoute) and item.path == path and method in item.methods)
        assert _has_current_user_dependency(route), f"knowledge:{method} {path}"

    for path, method in protected_training:
        route = next(item for item in training_router.routes if isinstance(item, APIRoute) and item.path == path and method in item.methods)
        assert _has_current_user_dependency(route), f"training:{method} {path}"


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
