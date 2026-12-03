from fastapi import APIRouter, HTTPException

from app.agents.graph import criza_graph
from app.core.model_gateway import ModelUnavailableError
from app.schemas import AgentAskRequest, AgentAskResponse

router = APIRouter(prefix="/agents", tags=["AI Agents"])


@router.post("/ask", response_model=AgentAskResponse)
async def ask_agents(payload: AgentAskRequest) -> AgentAskResponse:
    try:
        result = await criza_graph.ainvoke({
            "query": payload.query,
            "session_id": payload.session_id,
            "target_agent": payload.target_agent,
            "context": payload.context,
        })
        agents_used = list(result.get("outputs", {}).keys())
        return AgentAskResponse(
            response=result["response"],
            mode="direct" if payload.target_agent else "coordinated",
            session_id=payload.session_id,
            agents_used=agents_used,
            validation_notes=result.get("validation_notes", []),
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Erro interno na execução dos agentes.") from exc
