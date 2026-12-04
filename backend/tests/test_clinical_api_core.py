from fastapi.testclient import TestClient

from app.main import app


def test_clinical_catalog_and_session_routes_are_registered():
    paths = app.openapi()["paths"]
    expected = {
        ("/api/clinical/cases", "get"),
        ("/api/clinical/cases/{case_id}", "get"),
        ("/api/clinical/sessions", "get"),
        ("/api/clinical/sessions", "post"),
        ("/api/clinical/sessions/{session_id}", "get"),
        ("/api/clinical/sessions/{session_id}/stage", "post"),
        ("/api/clinical/sessions/{session_id}/exams", "post"),
        ("/api/clinical/bookmarks/{case_id}", "post"),
    }
    for path, method in expected:
        assert method in paths[path]


def test_clinical_operations_require_authenticated_bearer_identity():
    client = TestClient(app)
    endpoints = [
        ("GET", "/api/clinical/cases"),
        ("GET", "/api/clinical/cases/cc-01"),
        ("GET", "/api/clinical/sessions"),
        ("POST", "/api/clinical/sessions"),
        ("POST", "/api/clinical/bookmarks/cc-01"),
    ]
    for method, path in endpoints:
        response = client.request(method, path, json={} if method == "POST" else None)
        assert response.status_code == 401
        assert response.json()["detail"] == "Autenticação necessária."


def test_clinical_session_create_contract_rejects_client_owner_and_unknown_fields():
    from pydantic import ValidationError
    from app.clinical_api_schemas import ClinicalSessionCreateRequest

    payload = ClinicalSessionCreateRequest(case_id="cc-01", mode="simulation")
    assert payload.case_id == "cc-01"
    assert payload.force_new is False

    try:
        ClinicalSessionCreateRequest(case_id="cc-01", owner_user_id="forged-user")
    except ValidationError:
        pass
    else:
        raise AssertionError("O cliente não pode definir o proprietário da sessão.")


def test_clinical_stage_contract_bounds_progression():
    from pydantic import ValidationError
    from app.clinical_api_schemas import ClinicalStageRequest

    assert ClinicalStageRequest(nextStage=1).responses == {}
    try:
        ClinicalStageRequest(nextStage=9)
    except ValidationError:
        pass
    else:
        raise AssertionError("Etapas fora do intervalo devem ser rejeitadas.")


def test_clinical_assessment_is_deterministic_and_weighted():
    from app.services.clinical import evaluate_session_objective

    content = {
        "weights": {"anamnesis": 15, "physicalExam": 15, "examSelection": 15, "clinicalReasoning": 25, "diagnosis": 20, "treatmentPlan": 10},
        "anamnesis": {"hda": {"pertinence": "essential"}, "medicacao": {"pertinence": "essential"}},
        "physicalExam": {"maneuvers": {"inspection": {"pertinence": "essential"}}, "vitals": []},
        "exams": [{"id": "ecg", "appropriateness": "essential", "cost": 2}],
        "diagnosis": {"aliases": ["enfarte agudo do miocardio"], "referenceDiagnosis": "Enfarte agudo do miocárdio"},
        "hypotheses": {"expectedDifferentials": ["angina instável"]},
        "treatment": {"keywords": ["monitorização", "antiagregante"]},
    }
    responses = {"hypotheses": {"primary": "enfarte agudo do miocardio", "differentials": "angina instável"}, "diagnosis": {"finalDiagnosis": "Enfarte agudo do miocárdio", "justification": "Achados clínicos e exames compatíveis com o diagnóstico."}, "treatment": {"condutaInicial": "monitorização contínua", "farmacologico": "antiagregante plaquetário"}}
    args = (content, responses, [{"id": "ecg", "cost": 2}], ["hda", "medicacao"], ["inspection"], True, "simulation")
    first = evaluate_session_objective(*args)
    second = evaluate_session_objective(*args)
    assert first == second
    assert first["overallScore"] == 100
    assert first["pillarScores"]["diagnosis"] == 100


def test_clinical_investigation_and_finalize_contracts_reject_unknown_fields():
    from pydantic import ValidationError
    from app.clinical_api_schemas import ClinicalInvestigationRequest, ClinicalFinalizeRequest, ClinicalTutorRequest

    assert ClinicalInvestigationRequest(type="question", question="Quando começou?").type == "question"
    assert ClinicalFinalizeRequest().responses == {}
    assert ClinicalTutorRequest(message="Explique o achado.").message
    for factory in (
        lambda: ClinicalInvestigationRequest(type="vitals", owner_user_id="forged"),
        lambda: ClinicalFinalizeRequest(owner_user_id="forged"),
        lambda: ClinicalTutorRequest(message="Olá", owner_user_id="forged"),
    ):
        try:
            factory()
        except ValidationError:
            continue
        raise AssertionError("Campos de propriedade enviados pelo cliente devem ser rejeitados.")
