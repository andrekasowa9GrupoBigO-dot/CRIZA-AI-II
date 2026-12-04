import json
from pathlib import Path
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.db.models import (
    ClinicalAssessment,
    ClinicalBookmark,
    ClinicalCase,
    ClinicalCaseVersion,
    ClinicalExamOrder,
    ClinicalFeedback,
    ClinicalResponse,
    ClinicalSession,
)
from app.schemas.clinical import (
    ClinicalAssessmentResult,
    ClinicalCaseWeights,
    ClinicalSessionCreate,
    ClinicalSessionState,
    ClinicalStageResponseUpsert,
)

SEED_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "clinical_cases_seed.json"


def test_case_weights_require_exactly_one_hundred_percent():
    valid = {
        "anamnesis": 15,
        "physicalExam": 15,
        "examSelection": 15,
        "clinicalReasoning": 25,
        "diagnosis": 20,
        "treatmentPlan": 10,
    }
    assert ClinicalCaseWeights(**valid).clinicalReasoning == 25

    invalid = {**valid, "diagnosis": 19}
    with pytest.raises(ValidationError):
        ClinicalCaseWeights(**invalid)


def test_session_contract_rejects_owner_injection_and_invalid_modes():
    session = ClinicalSessionCreate(case_version_id=uuid4(), mode="simulation")
    assert session.mode == "simulation"

    with pytest.raises(ValidationError):
        ClinicalSessionCreate(case_version_id=uuid4(), owner_user_id=uuid4())

    with pytest.raises(ValidationError):
        ClinicalSessionCreate(case_version_id=uuid4(), mode="admin")


def test_session_state_cannot_advance_beyond_unlocked_stage():
    state = ClinicalSessionState(
        id=uuid4(),
        case_version_id=uuid4(),
        mode="study",
        status="active",
        current_stage=2,
        unlocked_stage=2,
    )
    assert state.current_stage == 2

    with pytest.raises(ValidationError):
        ClinicalSessionState(
            id=uuid4(),
            case_version_id=uuid4(),
            mode="study",
            status="active",
            current_stage=3,
            unlocked_stage=2,
        )


def test_stage_response_is_typed_and_rejects_extra_fields():
    payload = ClinicalStageResponseUpsert(stage_key="anamnesis", response={"notes": "Dor há 2 dias"})
    assert payload.response["notes"]

    with pytest.raises(ValidationError):
        ClinicalStageResponseUpsert(stage_key="anamnesis", response={}, owner_user_id=str(uuid4()))


def test_assessment_requires_six_bounded_pillar_scores():
    scores = {
        "anamnesis": 80,
        "physicalExam": 75,
        "examSelection": 90,
        "clinicalReasoning": 70,
        "diagnosis": 85,
        "treatmentPlan": 80,
    }
    result = ClinicalAssessmentResult(score=80, pillar_scores=scores)
    assert len(result.pillar_scores) == 6

    with pytest.raises(ValidationError):
        ClinicalAssessmentResult(score=80, pillar_scores={"diagnosis": 120})


def test_seed_catalogue_contains_twelve_unique_cases_and_valid_weights():
    payload = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    cases = payload["cases"]

    assert len(cases) == 12
    assert len({case["id"] for case in cases}) == 12
    assert len({case["code"] for case in cases}) == 12

    for case in cases:
        ClinicalCaseWeights.model_validate(case["weights"])
        assert case["presentation"]
        assert case["diagnosis"]["referenceDiagnosis"]


def test_orm_metadata_declares_isolated_clinical_tables_and_owner_foreign_keys():
    expected = {
        "clinical_case_catalog",
        "clinical_case_versions",
        "clinical_student_sessions",
        "clinical_student_responses",
        "clinical_student_exam_orders",
        "clinical_student_assessments",
        "clinical_student_feedback",
        "clinical_student_bookmarks",
    }
    assert expected.issubset(ClinicalCase.metadata.tables)

    session_fks = {fk.target_fullname for fk in ClinicalSession.__table__.foreign_keys}
    assert "user_accounts.id" in session_fks
    assert "clinical_case_versions.id" in session_fks

    assert ClinicalAssessment.__table__.constraints
    assert ClinicalBookmark.__table__.constraints
    assert ClinicalResponse.__table__.constraints
    assert ClinicalExamOrder.__table__.constraints
    assert ClinicalFeedback.__table__.constraints
    assert ClinicalCaseVersion.__table__.constraints
