"""Generate structured interactive 3D educational tour scripts (not rendered videos)."""
from __future__ import annotations

import json
import re
from typing import Any

from app.core.model_gateway import ModelUnavailableError, model_gateway


def deterministic_tour(topic: str, language: str = "pt") -> dict[str, Any]:
    idiom = "Português" if language == "pt" else language
    return {
        "title": f"{topic} — Roteiro 3D Educativo ({idiom})",
        "organ_id": None,
        "scenes": [
            {
                "scene_id": 1,
                "camera_angle": "Vista interna 3D da anatomia humana",
                "visual_prompt": f"Representação 3D didática de {topic}",
                "narration": f"Vamos explorar {topic} passo a passo no Laboratório 3D do CRIZA.",
                "camera_move": "zoom suave para a estrutura correspondente",
            },
            {
                "scene_id": 2,
                "camera_angle": "Rotação 360° detalhada",
                "visual_prompt": f"{topic} com destaque funcional em 3D",
                "narration": f"Observe as relações anatómicas e funcionais essenciais de {topic}.",
                "camera_move": "rotação suave 360°",
            },
            {
                "scene_id": 3,
                "camera_angle": "Visão topográfica translúcida",
                "visual_prompt": f"{topic} integrado nos sistemas adjacentes",
                "narration": f"Observe como {topic} se articula com os tecidos e sistemas vizinhos.",
                "camera_move": "pan suave para contexto anatómico",
            },
            {
                "scene_id": 4,
                "camera_angle": "Resumo final em 3D",
                "visual_prompt": f"Síntese visual 3D de {topic}",
                "narration": f"Em resumo, compreender {topic} consolida a base anatómica e clínica.",
                "camera_move": "zoom de saída final",
            },
        ],
    }


def _parse_model_script(raw: str, fallback: dict[str, Any], topic: str) -> dict[str, Any]:
    match = re.search(r"\{[\s\S]*\}", raw)
    if not match:
        return fallback
    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError:
        return fallback
    scenes = parsed.get("scenes") if isinstance(parsed, dict) else None
    if not isinstance(scenes, list) or not scenes:
        return fallback
    normalized = []
    for index, scene in enumerate(scenes[:6], start=1):
        if not isinstance(scene, dict):
            continue
        normalized.append({
            "scene_id": index,
            "camera_angle": str(scene.get("camera_angle") or f"Enquadramento 3D {index}")[:300],
            "visual_prompt": str(scene.get("visual_prompt") or topic)[:2000],
            "narration": str(scene.get("narration") or f"Cena {index} sobre {topic}.")[:3000],
            "camera_move": str(scene.get("camera_move") or "zoom suave")[:300],
        })
    if not normalized:
        return fallback
    return {
        "title": str(parsed.get("title") or fallback["title"])[:300],
        "organ_id": parsed.get("organ_id"),
        "scenes": normalized,
    }


async def generate_interactive_tour(
    *, topic: str, language: str = "pt", context: str | None = None,
    organ_id: str | None = None, focus_organ: bool = False,
) -> dict[str, Any]:
    clean_topic = topic.strip()[:300]
    fallback = deterministic_tour(clean_topic, language)
    details = []
    if context:
        details.append(f"Contexto académico: {context[:3000]}")
    if organ_id:
        details.append(f"Identificador anatómico associado: {organ_id[:100]}")
    if focus_organ:
        details.append("Dar prioridade à estrutura anatómica indicada.")
    extra = "\n".join(details)
    prompt = (
        f"Produz um roteiro 3D educativo em JSON sobre {json.dumps(clean_topic, ensure_ascii=False)}. "
        f"{extra}\nDevolve JSON com title, organ_id e scenes; cada cena deve conter camera_angle, "
        f"visual_prompt, narration e camera_move. Produz 4 a 5 cenas em {language}. "
        "Não afirmes que foi renderizado um vídeo; descreve apenas instruções para uma visita 3D interactiva."
    )
    try:
        raw = await model_gateway.generate(
            system_instruction=(
                "És o planeador do Laboratório 3D do CRIZA AI. Produzes roteiros anatómicos e fisiológicos "
                "educativos, cientificamente rigorosos, em português quando solicitado. Devolve apenas JSON válido."
            ),
            prompt=prompt,
        )
        return _parse_model_script(raw, fallback, clean_topic)
    except ModelUnavailableError:
        return fallback
