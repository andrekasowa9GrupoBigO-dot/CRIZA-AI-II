"""Authenticated WebSocket transport for low-latency chat events.

Authentication is sent as the first JSON frame after the TLS WebSocket
handshake, avoiding bearer credentials in URL query strings and access logs.
"""
from __future__ import annotations

import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.api.auth import current_user
from app.db.session import AsyncSessionLocal
from app.repositories.conversations import save_exchange
from app.services.knowledge import KnowledgeServiceError, retrieve_knowledge
from app.agents.graph import SPECIALISTS, criza_graph
from app.core.model_gateway import ModelUnavailableError


router = APIRouter(prefix="/ws", tags=["Realtime"])


@router.websocket("/chat/{conversation_id}")
async def chat_websocket(websocket: WebSocket, conversation_id: str):
    await websocket.accept()
    try:
        try:
            auth_frame = await asyncio.wait_for(websocket.receive_json(), timeout=10)
        except (asyncio.TimeoutError, ValueError):
            await websocket.close(code=4401, reason="Autenticação não recebida.")
            return
        if not isinstance(auth_frame, dict) or auth_frame.get("type") != "auth":
            await websocket.close(code=4401, reason="Autenticação obrigatória.")
            return
        token = str(auth_frame.get("access_token") or "").strip()
        if not token:
            await websocket.close(code=4401, reason="Token ausente.")
            return

        async with AsyncSessionLocal() as db:
            try:
                user = await current_user(authorization=f"Bearer {token}", db=db)
            except Exception:
                await websocket.close(code=4401, reason="Sessão inválida ou expirada.")
                return

            await websocket.send_json({"type": "authenticated", "conversation_id": conversation_id})
            await websocket.send_json({
                "type": "voice_state",
                "conversation_id": conversation_id,
                "state": "LISTENING",
            })

            while True:
                incoming = await websocket.receive_text()
                query = incoming.strip()
                if not query:
                    await websocket.send_json({"type": "error", "text": "A mensagem não pode estar vazia."})
                    continue

                await websocket.send_json({
                    "type": "voice_state",
                    "conversation_id": conversation_id,
                    "state": "THINKING",
                })
                try:
                    knowledge = await retrieve_knowledge(
                        db, query, top_k=5, owner_user_id=user.id
                    )
                    result = await criza_graph.ainvoke({
                        "query": query,
                        "session_id": conversation_id,
                        "target_agent": None,
                        "context": {"knowledge": knowledge},
                    })
                    response_text = result["response"]
                    agents_used = list(result.get("outputs", {}).keys())
                    await save_exchange(
                        db,
                        user_id=user.id,
                        external_session_id=conversation_id,
                        user_query=query,
                        assistant_response=response_text,
                        agents_used=agents_used,
                    )
                    primary_agent = agents_used[0] if agents_used else "master-agent"
                    await websocket.send_json({
                        "type": "agent",
                        "conversation_id": conversation_id,
                        "agent_id": primary_agent,
                        "agent_name": SPECIALISTS.get(primary_agent, {}).get("label", primary_agent),
                    })
                    await websocket.send_json({
                        "type": "token",
                        "conversation_id": conversation_id,
                        "text": response_text,
                    })
                    await websocket.send_json({
                        "type": "complete",
                        "conversation_id": conversation_id,
                        "reply": response_text,
                        "agent_id": primary_agent,
                        "agent_name": SPECIALISTS.get(primary_agent, {}).get("label", primary_agent),
                        "sources": [],
                        "disclaimer": "Resposta para fins educativos; não substitui avaliação clínica.",
                    })
                    await websocket.send_json({
                        "type": "voice_state",
                        "conversation_id": conversation_id,
                        "state": "IDLE",
                    })
                except KnowledgeServiceError:
                    await db.rollback()
                    await websocket.send_json({
                        "type": "error",
                        "text": "O sistema de conhecimento não está disponível.",
                    })
                except ModelUnavailableError as exc:
                    await db.rollback()
                    await websocket.send_json({"type": "error", "text": str(exc)})
                except Exception:
                    await db.rollback()
                    await websocket.send_json({
                        "type": "error",
                        "text": "Não foi possível processar a mensagem.",
                    })
    except WebSocketDisconnect:
        return
    except Exception:
        try:
            await websocket.close(code=1011, reason="Erro interno no canal em tempo real.")
        except Exception:
            return
