from uuid import uuid4
from pydantic import BaseModel, Field, field_validator

class AgentAskRequest(BaseModel):
    query: str = Field(min_length=1, max_length=20000)
    session_id: str = Field(default_factory=lambda: str(uuid4()), max_length=255)
    target_agent: str | None = None
    context: dict = Field(default_factory=dict)

    @field_validator("session_id", mode="before")
    @classmethod
    def replace_legacy_default_session(cls, value):
        # The old shared sentinel would mix unrelated anonymous conversations.
        if value is None or value == "" or value == "default":
            return str(uuid4())
        return value

class AgentAskResponse(BaseModel):
    response: str
    mode: str
    session_id: str
    agents_used: list[str] = Field(default_factory=list)
    validation_notes: list[str] = Field(default_factory=list)


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=20000)
    top_k: int = Field(default=5, ge=1, le=10)


class ChatMessageRequest(BaseModel):
    conversation_id: str = Field(default_factory=lambda: str(uuid4()), max_length=255)
    message: str = Field(min_length=1, max_length=20000)
    history: list[dict] = Field(default_factory=list, max_length=12)
    student_profile: dict | None = None
    system_instruction: str | None = Field(default=None, max_length=12000)
    anatomy_context: dict | str | None = None
    agent_name: str | None = Field(default=None, max_length=100)
