"""Reusable contracts for future uploads, background operations and realtime events.

These models define stable envelopes only. They do not activate endpoints,
workers, object storage or WebSocket connections.
"""
from datetime import datetime
from enum import Enum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AsyncOperationStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"


class AsyncOperationError(BaseModel):
    code: str = Field(min_length=1, max_length=80, pattern=r"^[a-z0-9_.-]+$")
    message: str = Field(min_length=1, max_length=500)
    retryable: bool = False


class AsyncOperationResponse(BaseModel):
    """Public status envelope; result payloads remain domain-specific."""

    model_config = ConfigDict(extra="forbid")

    operation_id: UUID
    status: AsyncOperationStatus
    progress_percent: int = Field(default=0, ge=0, le=100)
    created_at: datetime
    updated_at: datetime
    started_at: datetime | None = None
    finished_at: datetime | None = None
    error: AsyncOperationError | None = None
    result: dict | None = None

    @model_validator(mode="after")
    def validate_terminal_state(self):
        terminal = self.status in {
            AsyncOperationStatus.SUCCEEDED,
            AsyncOperationStatus.FAILED,
            AsyncOperationStatus.CANCELLED,
        }
        if terminal and self.finished_at is None:
            raise ValueError("Operações em estado terminal exigem finished_at.")
        if not terminal and self.finished_at is not None:
            raise ValueError("Operações não terminais não podem ter finished_at.")
        if self.status == AsyncOperationStatus.FAILED and self.error is None:
            raise ValueError("Operações failed exigem um erro tipado.")
        if self.status != AsyncOperationStatus.FAILED and self.error is not None:
            raise ValueError("O campo error só é permitido no estado failed.")
        if self.status == AsyncOperationStatus.SUCCEEDED and self.progress_percent != 100:
            raise ValueError("Operações succeeded devem apresentar progresso de 100%.")
        return self


class UploadInspection(BaseModel):
    """Internal inspection result; never exposes a storage key or public URL."""

    model_config = ConfigDict(extra="forbid")

    filename: str = Field(min_length=1, max_length=255)
    detected_media_type: str = Field(min_length=1, max_length=127)
    size_bytes: int = Field(gt=0)
    sha256: str = Field(pattern=r"^[a-fA-F0-9]{64}$")


class RealtimeClientMessage(BaseModel):
    """Client command envelope. Authentication is performed at handshake."""

    model_config = ConfigDict(extra="forbid")

    protocol_version: Literal[1] = 1
    message_id: UUID
    action: Literal["ping", "subscribe", "unsubscribe"]
    operation_id: UUID | None = None

    @model_validator(mode="after")
    def validate_subscription_target(self):
        if self.action in {"subscribe", "unsubscribe"} and self.operation_id is None:
            raise ValueError("subscribe e unsubscribe exigem operation_id.")
        if self.action == "ping" and self.operation_id is not None:
            raise ValueError("ping não aceita operation_id.")
        return self


class RealtimeServerEvent(BaseModel):
    """Server event envelope with ordering and correlation metadata."""

    model_config = ConfigDict(extra="forbid")

    protocol_version: Literal[1] = 1
    event_id: UUID
    sequence: int = Field(ge=1)
    event_type: Literal[
        "operation.progress",
        "operation.completed",
        "operation.failed",
        "system.pong",
    ]
    occurred_at: datetime
    operation_id: UUID | None = None
    data: dict = Field(default_factory=dict)
