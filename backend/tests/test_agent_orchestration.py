from unittest.mock import AsyncMock

import pytest

from app.agents import graph


@pytest.mark.asyncio
async def test_semantic_master_plan_uses_model_selected_specialists(monkeypatch):
    generate = AsyncMock(return_value='{"agents":["pathology","clinical_reasoning"]}')
    monkeypatch.setattr(graph.model_gateway, "generate", generate)

    result = await graph.semantic_master_plan({
        "query": "Porque é que esta alteração celular produz os sinais descritos?",
        "context": {
            "history": [{"role": "user", "content": "Estamos a estudar inflamação."}],
        },
    })

    assert result == {"plan": ["pathology", "clinical_reasoning"]}
    assert "histórico" in generate.await_args.kwargs["prompt"].lower()


@pytest.mark.asyncio
async def test_semantic_master_plan_falls_back_when_model_output_is_invalid(monkeypatch):
    monkeypatch.setattr(
        graph.model_gateway,
        "generate",
        AsyncMock(return_value="Não consigo classificar."),
    )

    result = await graph.semantic_master_plan({"query": "Explica este conceito."})

    assert result == {"plan": ["tutor"]}


@pytest.mark.asyncio
async def test_direct_agent_selection_skips_semantic_planner(monkeypatch):
    generate = AsyncMock()
    monkeypatch.setattr(graph.model_gateway, "generate", generate)

    result = await graph.semantic_master_plan({
        "query": "Explica a anatomia.",
        "target_agent": "anatomy",
    })

    assert result == {"plan": ["anatomy"]}
    generate.assert_not_awaited()


@pytest.mark.asyncio
async def test_specialist_prompt_includes_history_and_pedagogical_quality_rules(monkeypatch):
    generate = AsyncMock(return_value="Resposta didáctica.")
    monkeypatch.setattr(graph.model_gateway, "generate", generate)

    await graph.execute_specialist(
        "tutor",
        {
            "query": "A minha resposta está correcta?",
            "context": {
                "history": [{"role": "assistant", "content": "Qual é a função dos alvéolos?"}],
                "knowledge": [],
            },
        },
    )

    prompt = generate.await_args.kwargs["prompt"]
    assert "função dos alvéolos" in prompt
    assert "AVALIAÇÃO PEDAGÓGICA" in prompt
    assert "CONTROLO DE QUALIDADE" in prompt
