from uuid import uuid4
from pydantic import BaseModel, Field

class AgentAskRequest(BaseModel):
    query: str = Field(min_length=1, max_length=20000)
    session_id: str = Field(default_factory=lambda: str(uuid4()), max_length=255)
    target_agent: str | None = None
    context: dict = Field(default_factory=dict)

class AgentAskResponse(BaseModel):
    response: str
    mode: str
    session_id: str
    agents_used: list[str] = Field(default_factory=list)
    validation_notes: list[str] = Field(default_factory=list)
