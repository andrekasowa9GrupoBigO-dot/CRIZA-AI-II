"""Canonical request and response contracts for the CRIZA FastAPI surface.

Keep these models aligned with the existing frontend consumers. New domain
contracts should be added here (or in a domain-specific schemas module) before
their endpoints are implemented.
"""
from datetime import datetime
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=10, max_length=256)
    provider: str = Field(default="local", pattern="^local$")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    avatarUrl: str | None = Field(default=None, max_length=2000)
    onboarding: dict | None = None


class OnboardingUpdate(BaseModel):
    onboarding: dict


class PublicUser(BaseModel):
    id: str
    email: EmailStr
    name: str
    provider: str
    avatarUrl: str = ""
    onboarding: dict = Field(default_factory=dict)


class AuthSessionResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: PublicUser


class UserEnvelope(BaseModel):
    user: PublicUser


class ProfilesEnvelope(BaseModel):
    profiles: list[PublicUser]


class ProfileEnvelope(BaseModel):
    profile: PublicUser


class OnboardingEnvelope(BaseModel):
    onboarding: dict


class OnboardingUpdateResponse(BaseModel):
    ok: Literal[True] = True
    onboarding: dict


class OkResponse(BaseModel):
    ok: Literal[True] = True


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
    mode: Literal["direct", "coordinated"]
    session_id: str
    agents_used: list[str] = Field(default_factory=list)
    validation_notes: list[str] = Field(default_factory=list)


class AgentCatalogItem(BaseModel):
    id: str
    name: str
    specialty: str
    description: str
    status: Literal["active", "planned"]
    mvp: bool


class AgentHistoryMessage(BaseModel):
    role: str
    content: str
    agent_name: str | None = None
    metadata: dict | None = None


class AgentHistoryResponse(BaseModel):
    session_id: str
    messages: list[AgentHistoryMessage]


class AgentHistoryDeleteResponse(BaseModel):
    session_id: str
    status: Literal["cleared"]
    removed: int = Field(ge=0)


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=20000)
    top_k: int = Field(default=5, ge=1, le=10)


class KnowledgeMatch(BaseModel):
    text: str
    document_id: str
    chunk_index: int
    title: str
    category: str
    similarity: float


class KnowledgeSearchResponse(BaseModel):
    query: str
    matches: list[KnowledgeMatch]
    results: list[KnowledgeMatch]
    count: int = Field(ge=0)


class KnowledgeDocumentItem(BaseModel):
    id: str
    document_id: str
    title: str
    filename: str | None = None
    category: str
    chunk_count: int = Field(ge=0)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class KnowledgeDocumentsResponse(BaseModel):
    documents: list[KnowledgeDocumentItem]


class KnowledgeUploadResponse(BaseModel):
    document_id: str
    filename: str
    chunks_created: int = Field(ge=0)
    embedding_dimensions: int = Field(gt=0)


class KnowledgeDeleteResponse(BaseModel):
    status: Literal["deleted"]
    doc_id: str


class ChatMessageRequest(BaseModel):
    conversation_id: str = Field(default_factory=lambda: str(uuid4()), max_length=255)
    message: str = Field(min_length=1, max_length=20000)
    history: list[dict] = Field(default_factory=list, max_length=12)
    student_profile: dict | None = None
    system_instruction: str | None = Field(default=None, max_length=12000)
    anatomy_context: dict | str | None = None
    agent_name: str | None = Field(default=None, max_length=100)


class ChatMessageResponse(BaseModel):
    response: str
    conversation_id: str
    agents_used: list[str] = Field(default_factory=list)
    mode: Literal["coordinated"]


class ConversationMessage(BaseModel):
    role: str
    content: str
    agent_name: str | None = None
    metadata: dict | None = None
    created_at: datetime


class ConversationResponse(BaseModel):
    session_id: str
    created_at: datetime
    updated_at: datetime
    messages: list[ConversationMessage]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    environment: str
