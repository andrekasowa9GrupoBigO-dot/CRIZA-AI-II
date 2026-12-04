"""Real PostgreSQL integration tests for private RAG ownership."""
import os
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.db.models import KnowledgeDocument, UserAccount
from app.db.session import AsyncSessionLocal
from app.main import app


pytestmark = pytest.mark.skipif(
    not os.getenv("CRIZA_TEST_DATABASE_URL"),
    reason="Requires the PostgreSQL integration service configured in CI.",
)


@pytest.mark.asyncio
async def test_knowledge_documents_are_isolated_between_authenticated_users():
    suffix = uuid4().hex
    email_a = f"student-a-{suffix}@example.com"
    email_b = f"student-b-{suffix}@example.test"
    document_global = uuid4()
    document_a = uuid4()
    document_b = uuid4()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        try:
            registration_a = await client.post(
                "/api/auth/register",
                json={"name": "Student A", "email": email_a, "password": "secure-password-a"},
            )
            registration_b = await client.post(
                "/api/auth/register",
                json={"name": "Student B", "email": email_b, "password": "secure-password-b"},
            )
            assert registration_a.status_code == 201
            assert registration_b.status_code == 201
            token_a = registration_a.json()["access_token"]
            token_b = registration_b.json()["access_token"]
            user_a = registration_a.json()["user"]["id"]
            user_b = registration_b.json()["user"]["id"]

            async with AsyncSessionLocal() as db:
                db.add_all([
                    KnowledgeDocument(
                        id=document_global,
                        owner_user_id=None,
                        title=f"Global {suffix}",
                        category="Clínica",
                        filename="global.txt",
                        mime_type="text/plain",
                        chunk_count=0,
                    ),
                    KnowledgeDocument(
                        id=document_a,
                        owner_user_id=UUID(user_a),
                        title=f"Private A {suffix}",
                        category="Clínica",
                        filename="a.txt",
                        mime_type="text/plain",
                        chunk_count=0,
                    ),
                    KnowledgeDocument(
                        id=document_b,
                        owner_user_id=UUID(user_b),
                        title=f"Private B {suffix}",
                        category="Clínica",
                        filename="b.txt",
                        mime_type="text/plain",
                        chunk_count=0,
                    ),
                ])
                await db.commit()

            response_a = await client.get(
                "/api/knowledge/documents",
                headers={"Authorization": f"Bearer {token_a}"},
            )
            response_b = await client.get(
                "/api/knowledge/documents",
                headers={"Authorization": f"Bearer {token_b}"},
            )
            assert response_a.status_code == 200
            assert response_b.status_code == 200

            ids_a = {item["id"] for item in response_a.json()["documents"]}
            ids_b = {item["id"] for item in response_b.json()["documents"]}
            assert str(document_global) in ids_a and str(document_a) in ids_a
            assert str(document_b) not in ids_a
            assert str(document_global) in ids_b and str(document_b) in ids_b
            assert str(document_a) not in ids_b

            cross_user_delete = await client.delete(
                f"/api/knowledge/documents/{document_b}",
                headers={"Authorization": f"Bearer {token_a}"},
            )
            assert cross_user_delete.status_code == 404
        finally:
            async with AsyncSessionLocal() as db:
                await db.execute(delete(KnowledgeDocument).where(
                    KnowledgeDocument.id.in_([document_global, document_a, document_b])
                ))
                await db.execute(delete(UserAccount).where(UserAccount.email.in_([email_a, email_b])))
                await db.commit()
