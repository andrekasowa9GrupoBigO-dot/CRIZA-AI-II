"""Read-only audit of the legacy Express clinical_state.json before C1 cutover.

This tool deliberately does not import, rewrite, or delete legacy data.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


def audit(path: Path) -> dict:
    raw = path.read_bytes()
    payload = json.loads(raw.decode("utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("users"), dict):
        raise ValueError("Formato inválido: esperado objecto JSON com a propriedade 'users'.")
    users = payload["users"]
    summary = {"users": len(users), "sessions": 0, "completed": 0, "in_progress": 0, "abandoned": 0, "bookmarks": 0, "malformed_sessions": 0}
    entries = []
    for legacy_id, bucket in users.items():
        if not isinstance(bucket, dict):
            entries.append({"legacy_user": hashlib.sha256(str(legacy_id).encode()).hexdigest()[:12], "valid": False})
            continue
        sessions = bucket.get("sessions") or {}
        bookmarks = bucket.get("bookmarks") or []
        if not isinstance(sessions, dict) or not isinstance(bookmarks, list):
            entries.append({"legacy_user": hashlib.sha256(str(legacy_id).encode()).hexdigest()[:12], "valid": False})
            continue
        local = {"sessions": len(sessions), "completed": 0, "in_progress": 0, "abandoned": 0, "bookmarks": len(bookmarks), "malformed_sessions": 0}
        for session in sessions.values():
            if not isinstance(session, dict) or not session.get("caseId"):
                local["malformed_sessions"] += 1
                continue
            state = session.get("status")
            if state not in {"completed", "in_progress", "abandoned"}:
                local["malformed_sessions"] += 1
                continue
            local[state] += 1
        for key in ("sessions", "completed", "in_progress", "abandoned", "bookmarks", "malformed_sessions"):
            summary[key] += local[key]
        entries.append({"legacy_user": hashlib.sha256(str(legacy_id).encode()).hexdigest()[:12], **local})
    return {"source": str(path), "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw), "summary": summary, "users": entries, "mode": "READ_ONLY_NO_IMPORT"}


def main() -> None:
    parser = argparse.ArgumentParser(description="Audita, sem alterar, o estado clínico legado.")
    parser.add_argument("source", type=Path, help="Caminho para data/clinical_state.json")
    args = parser.parse_args()
    if not args.source.is_file():
        raise SystemExit(f"Ficheiro não encontrado: {args.source}")
    try:
        print(json.dumps(audit(args.source), ensure_ascii=False, indent=2))
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
        raise SystemExit(f"Auditoria interrompida: {exc}") from exc


if __name__ == "__main__":
    main()
