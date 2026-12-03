from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from app.agents.graph import criza_graph
from app.core.model_gateway import ModelUnavailableError
from app.db.session import get_db
from app.repositories.conversations import save_exchange
from app.schemas import AgentAskRequest, AgentAskResponse
from app.services.knowledge import KnowledgeServiceError, retrieve_knowledge

router = APIRouter(prefix="/agents", tags=["AI Agents"])

@router.post("/ask", response_model=AgentAskResponse)
async def ask_agents(payload: AgentAskRequest, db: AsyncSession = Depends(get_db)) -> AgentAskResponse:
    try:
        knowledge = await retrieve_knowledge(db, payload.query, top_k=5)
        agent_context = {**payload.context, "knowledge": knowledge}
        result = await criza_graph.ainvoke({"query": payload.query, "session_id": payload.session_id, "target_agent": payload.target_agent, "context": agent_context})
        agents_used = list(result.get("outputs", {}).keys())
        response_text = result["response"]
        await save_exchange(db, external_session_id=payload.session_id, user_query=payload.query, assistant_response=response_text, agents_used=agents_used)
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
