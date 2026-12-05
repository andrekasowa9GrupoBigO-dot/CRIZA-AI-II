from app.services.knowledge import extract_text, split_text, KnowledgeServiceError


def test_split_text_respects_chunk_size_and_overlap():
    text = ("Anatomia e fisiologia. " * 180).strip()
    chunks = split_text(text, chunk_size=300, overlap=40)
    assert len(chunks) > 1
    assert all(len(chunk) <= 300 for chunk in chunks)
    assert all(chunk.strip() for chunk in chunks)


def test_extract_text_from_utf8_txt():
    result = extract_text("apontamentos.txt", "Sistema cardiovascular".encode("utf-8"))
    assert result == "Sistema cardiovascular"


def test_extract_text_rejects_unsupported_format():
    try:
        extract_text("imagem.png", b"conteudo")
    except KnowledgeServiceError as exc:
        assert "Formato não suportado" in str(exc)
    else:
        raise AssertionError("Era esperada uma KnowledgeServiceError")


def test_extract_text_rejects_empty_document():
    try:
        extract_text("vazio.txt", b"   ")
    except KnowledgeServiceError as exc:
        assert "não contém texto" in str(exc)
    else:
        raise AssertionError("Era esperada uma KnowledgeServiceError")


def test_all_twelve_frontend_specialists_are_supported_by_the_graph():
    from app.agents.graph import SPECIALISTS, master_plan

    expected = {
        "tutor", "research", "anatomy", "clinical_skills", "pharmacology",
        "obstetrics", "pathology", "clinical_reasoning", "visualization_3d",
        "vision", "voice", "automation_memory",
    }
    assert set(SPECIALISTS) == expected
    for agent_name in expected:
        assert master_plan({"target_agent": agent_name}) == {"plan": [agent_name]}
