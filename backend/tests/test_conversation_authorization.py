from fastapi.testclient import TestClient

from app.main import app


def test_private_conversation_endpoints_require_bearer_authentication():
    client = TestClient(app)
    requests = [
        ("post", "/api/agents/ask", {"query": "Explica a circulação", "session_id": "session-a"}),
        ("post", "/api/chat/message", {"conversation_id": "session-a", "message": "Olá"}),
        ("get", "/api/agents/history/session-a", None),
        ("delete", "/api/agents/history/session-a", None),
        ("get", "/api/conversations/session-a", None),
    ]

    for method, path, payload in requests:
        response = getattr(client, method)(path, json=payload) if payload is not None else getattr(client, method)(path)
        assert response.status_code == 401, (method, path, response.text)


def test_health_and_agent_catalog_remain_public():
    client = TestClient(app)

    assert client.get("/api/health").status_code == 200
    assert client.get("/api/agents").status_code == 200
