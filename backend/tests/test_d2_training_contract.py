from fastapi.routing import APIRoute
from starlette.routing import WebSocketRoute

from app.api.auth import current_user
from app.api.knowledge import router as knowledge_router
from app.api.training import router as training_router, AgentFeedbackRequest
from app.api.websocket import router as websocket_router
from app.api.media import router as media_router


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
    assert {"/training/stats", "/training/ingest-text", "/training/ingest-pdf", "/training/documents", "/training/feedback"} <= set(routes)


def test_knowledge_and_training_routes_require_authentication():
    knowledge_routes = _route_map(knowledge_router)
    training_routes = _route_map(training_router)
    protected_knowledge = [("/knowledge/documents", "GET"), ("/knowledge/documents", "POST"), ("/knowledge/documents/{doc_id}", "DELETE"), ("/knowledge/search", "POST")]
    protected_training = [("/training/stats", "GET"), ("/training/ingest-text", "POST"), ("/training/ingest-pdf", "POST"), ("/training/documents", "GET"), ("/training/documents", "DELETE"), ("/training/feedback", "POST")]

    for path, method in protected_knowledge:
        route = next(item for item in knowledge_router.routes if isinstance(item, APIRoute) and item.path == path and method in item.methods)
        assert _has_current_user_dependency(route), f"knowledge:{method} {path}"

    for path, method in protected_training:
        route = next(item for item in training_router.routes if isinstance(item, APIRoute) and item.path == path and method in item.methods)
        assert _has_current_user_dependency(route), f"training:{method} {path}"


def test_interactive_3d_tour_routes_are_registered_and_authenticated():
    routes = _route_map(media_router)
    for path, method in [("/media/tours", "POST"), ("/media/tours/{job_id}", "GET")]:
        route = next(
            item for item in media_router.routes
            if isinstance(item, APIRoute) and item.path == path and method in item.methods
        )
        assert _has_current_user_dependency(route)


def test_websocket_chat_route_is_registered_without_query_token():
    route = next(
        item for item in websocket_router.routes
        if isinstance(item, WebSocketRoute) and item.path == "/ws/chat/{conversation_id}"
    )
    assert "token" not in {parameter.name for parameter in route.dependant.query_params}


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
