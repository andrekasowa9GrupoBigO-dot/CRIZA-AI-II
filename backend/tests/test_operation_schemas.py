from datetime import datetime, timezone
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.operation_schemas import (
    AsyncOperationError,
    AsyncOperationResponse,
    AsyncOperationStatus,
    RealtimeClientMessage,
    RealtimeServerEvent,
    UploadInspection,
)


def _operation(**overrides):
    values = {
        "operation_id": uuid4(),
        "status": AsyncOperationStatus.QUEUED,
        "progress_percent": 0,
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    }
    values.update(overrides)
    return values


def test_async_operation_accepts_queued_and_running_states():
    assert AsyncOperationResponse(**_operation()).status == AsyncOperationStatus.QUEUED
    running = AsyncOperationResponse(**_operation(
        status=AsyncOperationStatus.RUNNING,
        started_at=datetime.now(timezone.utc),
        progress_percent=35,
    ))
    assert running.progress_percent == 35


def test_async_operation_requires_consistent_terminal_metadata():
    finished = datetime.now(timezone.utc)
    succeeded = AsyncOperationResponse(**_operation(
        status=AsyncOperationStatus.SUCCEEDED,
        progress_percent=100,
        finished_at=finished,
        result={"resource_id": str(uuid4())},
    ))
    assert succeeded.finished_at == finished

    with pytest.raises(ValidationError):
        AsyncOperationResponse(**_operation(status=AsyncOperationStatus.FAILED))

    with pytest.raises(ValidationError):
        AsyncOperationResponse(**_operation(
            status=AsyncOperationStatus.SUCCEEDED,
            progress_percent=90,
            finished_at=finished,
        ))


def test_async_operation_error_is_typed_and_only_used_for_failed_state():
    error = AsyncOperationError(
        code="provider.timeout",
        message="O fornecedor excedeu o tempo limite.",
        retryable=True,
    )
    failed = AsyncOperationResponse(**_operation(
        status=AsyncOperationStatus.FAILED,
        finished_at=datetime.now(timezone.utc),
        error=error,
    ))
    assert failed.error.retryable is True

    with pytest.raises(ValidationError):
        AsyncOperationResponse(**_operation(error=error))


def test_upload_inspection_requires_size_and_sha256():
    valid = UploadInspection(
        filename="material.pdf",
        detected_media_type="application/pdf",
        size_bytes=1024,
        sha256="a" * 64,
    )
    assert valid.size_bytes == 1024

    with pytest.raises(ValidationError):
        UploadInspection(
            filename="material.pdf",
            detected_media_type="application/pdf",
            size_bytes=0,
            sha256="invalid",
        )


def test_realtime_client_messages_require_resource_scope_for_subscriptions():
    ping = RealtimeClientMessage(message_id=uuid4(), action="ping")
    assert ping.action == "ping"

    with pytest.raises(ValidationError):
        RealtimeClientMessage(message_id=uuid4(), action="subscribe")

    subscribed = RealtimeClientMessage(
        message_id=uuid4(),
        action="subscribe",
        operation_id=uuid4(),
    )
    assert subscribed.operation_id is not None


def test_realtime_server_event_has_version_sequence_and_correlation():
    event = RealtimeServerEvent(
        event_id=uuid4(),
        sequence=1,
        event_type="operation.progress",
        occurred_at=datetime.now(timezone.utc),
        operation_id=uuid4(),
        data={"progress_percent": 50},
    )
    assert event.protocol_version == 1
    assert event.sequence == 1

    with pytest.raises(ValidationError):
        RealtimeServerEvent(
            event_id=uuid4(),
            sequence=0,
            event_type="operation.progress",
            occurred_at=datetime.now(timezone.utc),
        )
