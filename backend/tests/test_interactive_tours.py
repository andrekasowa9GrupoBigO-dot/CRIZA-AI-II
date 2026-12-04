import json

from app.services.interactive_tours import (
    _parse_model_script,
    deterministic_tour,
)


def test_deterministic_tour_has_four_complete_educational_scenes():
    tour = deterministic_tour("Sistema cardiovascular", "pt")
    assert "Sistema cardiovascular" in tour["title"]
    assert len(tour["scenes"]) == 4
    for scene in tour["scenes"]:
        assert {"scene_id", "camera_angle", "visual_prompt", "narration", "camera_move"} <= set(scene)


def test_model_tour_json_is_normalized_and_bounded():
    fallback = deterministic_tour("Coração")
    raw = json.dumps({
        "title": "Tour do coração",
        "organ_id": "heart",
        "scenes": [
            {"camera_angle": "Vista anterior", "visual_prompt": "Coração", "narration": "Introdução", "camera_move": "Zoom"}
            for _ in range(8)
        ],
    })
    result = _parse_model_script(raw, fallback, "Coração")
    assert result["title"] == "Tour do coração"
    assert result["organ_id"] == "heart"
    assert len(result["scenes"]) == 6
    assert [scene["scene_id"] for scene in result["scenes"]] == list(range(1, 7))


def test_invalid_model_json_uses_deterministic_fallback():
    fallback = deterministic_tour("Pulmões")
    assert _parse_model_script("não é JSON", fallback, "Pulmões") == fallback
