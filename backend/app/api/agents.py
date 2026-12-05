from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from app.agents.graph import criza_graph
from app.api.auth import current_user
from app.core.model_gateway import ModelUnavailableError
from app.db.session import get_db
from app.db.models import ConversationMessage, ConversationSession, UserAccount
from app.repositories.conversations import get_recent_history, save_exchange
from app.schemas import (
    AgentAskRequest, AgentAskResponse, AgentCatalogItem,
    AgentHistoryDeleteResponse, AgentHistoryResponse,
    ChatMessageRequest, ChatMessageResponse,
)
from app.services.knowledge import KnowledgeServiceError, retrieve_knowledge

router = APIRouter(prefix="/agents", tags=["AI Agents"])
chat_router = APIRouter(prefix="/chat", tags=["Chat"])

AGENTS_CATALOG = [
    {"id": "master-agent", "name": "Coordenador Clínico", "specialty": "Orquestração", "description": "Encaminha intenções para os agentes especializados.", "status": "active", "mvp": True},
    {"id": "medical-tutor", "name": "Tutor Médico", "specialty": "Ensino médico", "description": "Apoia estudo clínico e explicação de conceitos.", "status": "active", "mvp": True},
    {"id": "medical-research", "name": "Investigação Científica", "specialty": "Investigação científica", "description": "Pesquisa e síntese de literatura médica.", "status": "active", "mvp": True},
    {"id": "anatomy-physiology", "name": "Anatomia e Fisiologia", "specialty": "Anatomia e fisiologia", "description": "Modelos anatómicos e fisiológicos 3D.", "status": "active", "mvp": True},
    {"id": "clinical-diagnosis", "name": "Diagnóstico Clínico", "specialty": "Diagnóstico clínico", "description": "Organização de raciocínio clínico educativo.", "status": "planned", "mvp": False},
    {"id": "radiology", "name": "Assistente de Radiologia", "specialty": "Radiologia", "description": "Análise educativa de modalidades de imagem.", "status": "planned", "mvp": False},
    {"id": "pharmacology", "name": "Especialista em Farmacologia", "specialty": "Farmacologia", "description": "Mecanismos, interações e princípios farmacológicos.", "status": "planned", "mvp": False},
    {"id": "nursing", "name": "Mentor de Enfermagem", "specialty": "Enfermagem", "description": "Apoio educativo a práticas de enfermagem.", "status": "planned", "mvp": False},
    {"id": "genetics", "name": "Especialista em Genética", "specialty": "Genética médica", "description": "Conceitos hereditários e variantes genéticas.", "status": "planned", "mvp": False},
    {"id": "emergency", "name": "Medicina de Emergência", "specialty": "Medicina de emergência", "description": "Priorização clínica educativa em situações agudas.", "status": "planned", "mvp": False},
    {"id": "surgery", "name": "Assistente de Cirurgia", "specialty": "Cirurgia", "description": "Apoio a anatomia e preparação cirúrgica.", "status": "planned", "mvp": False},
    {"id": "public-health", "name": "Analista de Saúde Pública", "specialty": "Saúde pública", "description": "Epidemiologia, vigilância e políticas de saúde.", "status": "planned", "mvp": False},
]


@router.get("", response_model=list[AgentCatalogItem])
async def list_agents():
    return AGENTS_CATALOG


@router.post("/ask", response_model=AgentAskResponse)
async def ask_agents(payload: AgentAskRequest, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)) -> AgentAskResponse:
    try:
        history = await get_recent_history(
            db, user_id=user.id, external_session_id=payload.session_id, limit=12
        )
        knowledge = await retrieve_knowledge(
            db, payload.query, top_k=5, agent_name=payload.target_agent
        )
        agent_context = {**payload.context, "history": history, "knowledge": knowledge}
        result = await criza_graph.ainvoke({"query": payload.query, "session_id": payload.session_id, "target_agent": payload.target_agent, "context": agent_context})
        agents_used = list(result.get("outputs", {}).keys())
        response_text = result["response"]
        await save_exchange(db, user_id=user.id, external_session_id=payload.session_id, user_query=payload.query, assistant_response=response_text, agents_used=agents_used)
        return AgentAskResponse(response=response_text, mode="direct" if payload.target_agent else "coordinated", session_id=payload.session_id, agents_used=agents_used, validation_notes=result.get("validation_notes", []))
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="O sistema de conhecimento não está disponível.") from exc
    except ValueError as exc:
        await db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ModelUnavailableError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SQLAlchemyError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível guardar a conversa. Verifique a base de dados.") from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=500, detail="Erro interno na execução dos agentes.") from exc


@router.get("/history/{session_id}", response_model=AgentHistoryResponse)
async def get_agent_history(session_id: str, limit: int = 20, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Return persisted messages using the response shape expected by the legacy client."""
    try:
        result = await db.execute(
            select(ConversationSession).where(ConversationSession.external_session_id == session_id, ConversationSession.user_id == user.id)
        )
        session = result.scalar_one_or_none()
        if session is None:
            raise HTTPException(status_code=404, detail="Conversa não encontrada.")
        rows = await db.execute(
            select(ConversationMessage)
            .where(ConversationMessage.session_id == session.id)
            .order_by(ConversationMessage.created_at.asc())
            .limit(max(1, min(limit, 100)))
        )
        return {
            "session_id": session_id,
            "messages": [
                {"role": item.role, "content": item.content, "agent_name": item.agent_name, "metadata": item.message_metadata}
                for item in rows.scalars().all()
            ],
        }
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=503, detail="Base de dados indisponível.") from exc


@router.delete("/history/{session_id}", response_model=AgentHistoryDeleteResponse)
async def delete_agent_history(session_id: str, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Delete one persisted conversation and its messages."""
    try:
        result = await db.execute(
            select(ConversationSession).where(ConversationSession.external_session_id == session_id, ConversationSession.user_id == user.id)
        )
        session = result.scalar_one_or_none()
        if session is None:
            raise HTTPException(status_code=404, detail="Conversa não encontrada.")
        count_result = await db.execute(
            select(func.count(ConversationMessage.id)).where(ConversationMessage.session_id == session.id)
        )
        removed = int(count_result.scalar_one())
        await db.delete(session)
        await db.commit()
        return {"session_id": session_id, "status": "cleared", "removed": removed}
    except SQLAlchemyError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível limpar o histórico.") from exc


@chat_router.post("/message", response_model=ChatMessageResponse)
async def legacy_chat_message(payload: ChatMessageRequest, user: UserAccount = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Temporary compatibility route for the existing chat frontend; served by FastAPI."""
    conversation_id = payload.conversation_id
    context = {
        "history": [
            item for item in payload.history
            if isinstance(item, dict)
            and item.get("role") in {"user", "assistant"}
            and item.get("content")
        ][-12:],
        "student_profile": payload.student_profile,
        "system_instruction": payload.system_instruction,
        "anatomy_context": payload.anatomy_context,
        "agent_name": payload.agent_name,
    }
    try:
        persisted_history = await get_recent_history(
            db, user_id=user.id, external_session_id=conversation_id, limit=12
        )
        if persisted_history:
            context["history"] = persisted_history
        knowledge = await retrieve_knowledge(db, payload.message, top_k=5)
        context["knowledge"] = knowledge
        result = await criza_graph.ainvoke({
            "query": payload.message,
            "session_id": conversation_id,
            "target_agent": None,
            "context": context,
        })
        response_text = result["response"]
        await save_exchange(
            db,
            user_id=user.id,
            external_session_id=conversation_id,
            user_query=payload.message,
            assistant_response=response_text,
            agents_used=list(result.get("outputs", {}).keys()),
        )
        return {
            "response": response_text,
            "conversation_id": conversation_id,
            "agents_used": list(result.get("outputs", {}).keys()),
            "mode": "coordinated",
        }
    except KnowledgeServiceError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="O sistema de conhecimento não está disponível.") from exc
    except ModelUnavailableError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SQLAlchemyError as exc:
        await db.rollback()
        raise HTTPException(status_code=503, detail="Não foi possível guardar a conversa.") from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=500, detail="Erro interno no chat.") from exc
