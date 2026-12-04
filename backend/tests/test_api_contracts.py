from fastapi.testclient import TestClient

from app.main import app
from app.schemas import AgentAskRequest, ChatMessageRequest, KnowledgeSearchRequest


def test_openapi_declares_typed_success_responses_for_existing_api():
    schema = app.openapi()
    paths = schema["paths"]

    expected = {
        ("/api/agents", "get", "AgentCatalogItem"),
        ("/api/agents/ask", "post", "AgentAskResponse"),
        ("/api/agents/history/{session_id}", "get", "AgentHistoryResponse"),
        ("/api/agents/history/{session_id}", "delete", "AgentHistoryDeleteResponse"),
        ("/api/chat/message", "post", "ChatMessageResponse"),
        ("/api/conversations/{session_id}", "get", "ConversationResponse"),
        ("/api/knowledge/search", "post", "KnowledgeSearchResponse"),
        ("/api/knowledge/documents", "get", "KnowledgeDocumentsResponse"),
        ("/api/knowledge/documents", "post", "KnowledgeUploadResponse"),
        ("/api/knowledge/documents/{doc_id}", "delete", "KnowledgeDeleteResponse"),
        ("/api/auth/me", "get", "UserEnvelope"),
        ("/api/auth/profiles", "get", "ProfilesEnvelope"),
        ("/api/profile/{user_id}", "get", "ProfileEnvelope"),
        ("/api/profile/{user_id}", "put", "ProfileEnvelope"),
        ("/api/onboarding/{user_id}", "get", "OnboardingEnvelope"),
        ("/api/onboarding/{user_id}", "put", "OnboardingUpdateResponse"),
    }

    for path, method, model_name in expected:
        operation = paths[path][method]
        response_schema = operation["responses"]["200"]["content"]["application/json"]["schema"]
        if model_name == "AgentCatalogItem":
            assert response_schema["type"] == "array"
            assert response_schema["items"]["$ref"].endswith("/AgentCatalogItem")
        else:
            assert response_schema["$ref"].endswith(f"/{model_name}")


def test_custom_password_and_bearer_session_endpoints_are_not_exposed():
    paths = app.openapi()["paths"]
    assert "/api/auth/register" not in paths
    assert "/api/auth/login" not in paths
    assert "/api/auth/me" in paths


def test_openapi_documents_request_schemas_and_bearer_requirements():
    schema = app.openapi()
    ask = schema["paths"]["/api/agents/ask"]["post"]
    chat = schema["paths"]["/api/chat/message"]["post"]
    search = schema["paths"]["/api/knowledge/search"]["post"]

    assert ask["requestBody"]["content"]["application/json"]["schema"]["$ref"].endswith("/AgentAskRequest")
    assert chat["requestBody"]["content"]["application/json"]["schema"]["$ref"].endswith("/ChatMessageRequest")
    assert search["requestBody"]["content"]["application/json"]["schema"]["$ref"].endswith("/KnowledgeSearchRequest")

    # Authenticated operations expose the HTTP bearer/header contract in OpenAPI.
    assert any(parameter.get("name", "").lower() == "authorization" for parameter in ask.get("parameters", []))
    assert schema["components"]["schemas"]["AgentAskRequest"]["properties"]["query"]["maxLength"] == 20000
    assert schema["components"]["schemas"]["KnowledgeSearchRequest"]["properties"]["top_k"]["maximum"] == 10


def test_request_models_preserve_legacy_defaults_and_validation_limits():
    first = AgentAskRequest(query="Explica o coração")
    second = AgentAskRequest(query="Explica o coração")
    assert first.session_id != "default"
    assert second.session_id != "default"
    assert first.session_id != second.session_id

    chat = ChatMessageRequest(message="Olá")
    assert chat.conversation_id
    assert chat.history == []

    assert KnowledgeSearchRequest(query="coração").top_k == 5


def test_public_health_and_agent_catalog_match_declared_contracts():
    client = TestClient(app)

    health = client.get("/api/health")
    assert health.status_code == 200
    assert set(health.json()) == {"status", "service", "environment"}

    agents = client.get("/api/agents")
    assert agents.status_code == 200
    assert len(agents.json()) >= 1
    assert set(agents.json()[0]) == {"id", "name", "specialty", "description", "status", "mvp"}


def test_http_errors_keep_fastapi_detail_envelope_for_compatibility():
    client = TestClient(app)

    unauthenticated = client.get("/api/auth/me")
    assert unauthenticated.status_code == 401
    assert set(unauthenticated.json()) == {"detail"}
    assert isinstance(unauthenticated.json()["detail"], str)

    invalid_request = client.post("/api/knowledge/search", json={"query": "x", "top_k": 99})
    assert invalid_request.status_code == 422
    assert set(invalid_request.json()) == {"detail"}
    assert isinstance(invalid_request.json()["detail"], list)
