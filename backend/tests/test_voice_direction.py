from app.services.voice import _apply_vocal_direction


def test_interrogative_sentences_receive_curious_direction():
    result = _apply_vocal_direction("Qual é a função do coração? O que acontece depois?")

    assert result.startswith("[thoughtful]")
    assert result.count("[curious]") == 2
    assert "[curious] Qual é a função do coração?" in result
    assert "[curious] O que acontece depois?" in result


def test_statements_keep_their_wording_without_question_direction():
    source = "O coração bombeia o sangue. Esta é uma função essencial."

    result = _apply_vocal_direction(source)

    assert result == "[thoughtful] O coração bombeia o sangue. Esta é uma função essencial."


def test_empty_text_stays_empty():
    assert _apply_vocal_direction("   ") == ""
