"""Pydantic contracts for the C1.1 clinical domain foundation."""
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


ClinicalMode = Literal["study", "simulation", "challenge"]
ClinicalSessionStatus = Literal["active", "completed", "abandoned"]


class ClinicalCaseWeights(BaseModel):
    model_config = ConfigDict(extra="forbid")
    anamnesis: int = Field(ge=0, le=100)
    physicalExam: int = Field(ge=0, le=100)
    examSelection: int = Field(ge=0, le=100)
    clinicalReasoning: int = Field(ge=0, le=100)
    diagnosis: int = Field(ge=0, le=100)
    treatmentPlan: int = Field(ge=0, le=100)

    @model_validator(mode="after")
    def weights_total_one_hundred(self):
        if sum(self.model_dump().values()) != 100:
            raise ValueError("Os pesos de avaliação devem totalizar 100.")
        return self


class ClinicalCaseCatalogItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    legacy_case_id: str = Field(min_length=1, max_length=80)
    code: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=300)
    specialty: str = Field(min_length=1, max_length=120)
    difficulty: str = Field(min_length=1, max_length=40)
    publication_status: Literal["draft", "published", "archived"]
    current_version_id: UUID | None = None


class ClinicalCaseVersionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: dict = Field(min_length=1)
    weights: ClinicalCaseWeights


class ClinicalSessionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    case_version_id: UUID
    mode: ClinicalMode = "simulation"


class ClinicalSessionState(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    case_version_id: UUID
    mode: ClinicalMode
    status: ClinicalSessionStatus
    current_stage: int = Field(ge=0, le=8)
    unlocked_stage: int = Field(ge=0, le=8)

    @model_validator(mode="after")
    def current_stage_is_unlocked(self):
        if self.current_stage > self.unlocked_stage:
            raise ValueError("A etapa actual não pode exceder a etapa desbloqueada.")
        return self


class ClinicalStageResponseUpsert(BaseModel):
    model_config = ConfigDict(extra="forbid")
    stage_key: str = Field(min_length=1, max_length=80)
    response: dict = Field(default_factory=dict)


class ClinicalExamOrderCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    exam_legacy_id: str = Field(min_length=1, max_length=100)


class ClinicalAssessmentResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    score: int = Field(ge=0, le=100)
    pillar_scores: dict[str, int]
    evidence: dict = Field(default_factory=dict)

    @field_validator("pillar_scores")
    @classmethod
    def validate_pillar_scores(cls, value):
        required = {
            "anamnesis", "physicalExam", "examSelection",
            "clinicalReasoning", "diagnosis", "treatmentPlan",
        }
        if set(value) != required:
            raise ValueError("A avaliação deve conter exactamente os seis pilares clínicos.")
        if any(not isinstance(score, int) or score < 0 or score > 100 for score in value.values()):
            raise ValueError("Cada score de pilar deve ser um inteiro entre 0 e 100.")
        return value
