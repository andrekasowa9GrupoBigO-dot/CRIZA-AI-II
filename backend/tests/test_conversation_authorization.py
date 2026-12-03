from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.db.models import ConversationSession
from app.repositories.conversations import save_exchange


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


@pytest.mark.asyncio
async def test_save_exchange_creates_session_for_authenticated_owner():
    user_id = uuid4()
    db = Mock()
    db.execute = AsyncMock(return_value=Mock(scalar_one_or_none=Mock(return_value=None)))
    db.flush = AsyncMock()
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.add = Mock()
    db.add_all = Mock()

    await save_exchange(
        db,
        user_id=user_id,
        external_session_id="same-browser-session",
        user_query="Pergunta",
        assistant_response="Resposta",
        agents_used=["tutor"],
    )

    created_session = next(
        call.args[0]
        for call in db.add.call_args_list
        if call.args and isinstance(call.args[0], ConversationSession)
    )
    assert created_session.user_id == user_id
    assert created_session.external_session_id == "same-browser-session"

    query = db.execute.call_args.args[0]
    filtered_columns = {criterion.left.name for criterion in query.whereclause.clauses}
    assert {"user_id", "external_session_id"}.issubset(filtered_columns)
