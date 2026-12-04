"""HTTP contracts for the C1.2 clinical API core."""
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

ClinicalMode = Literal["study", "simulation", "challenge"]


class ClinicalCaseCard(BaseModel):
    id: str
    code: str
    title: str
    specialty: str
    difficulty: str
    estimatedMinutes: int
    challengeMinutes: int = 20
    summary: str
    weights: dict = Field(default_factory=dict)
    bookmarked: bool = False
    status: str = "new"
    activeSessionId: str | None = None
    activeStage: int | None = None
    lastCompletedSessionId: str | None = None
    bestScore: int | None = None
    attemptsCount: int = 0


class ClinicalCatalogResponse(BaseModel):
    specialties: list[str]
    summary: dict
    cases: list[ClinicalCaseCard]


class ClinicalCaseDetailResponse(BaseModel):
    case: dict


class ClinicalSessionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    case_id: str = Field(min_length=1, max_length=80)
    mode: ClinicalMode = "simulation"
    challenge_minutes: int | None = Field(default=None, ge=1, le=240)
    force_new: bool = False


class ClinicalStageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nextStage: int | None = Field(default=None, ge=1, le=8)
    responses: dict = Field(default_factory=dict)
    timerRemainingSeconds: int | None = Field(default=None, ge=0, le=86400)
    timerPaused: bool | None = None


class ClinicalExamRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    exam_id: str = Field(min_length=1, max_length=100)


class ClinicalBookmarkResponse(BaseModel):
    bookmarked: bool
    case_id: str


class ClinicalSessionEnvelope(BaseModel):
    session: dict
    caseData: dict


class ClinicalSessionsEnvelope(BaseModel):
    sessions: list[dict]
