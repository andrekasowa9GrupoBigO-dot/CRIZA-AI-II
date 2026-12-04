"""Idempotently seed immutable v1 snapshots from the approved legacy case catalogue.

Run from backend/: PYTHONPATH=. python -m scripts.seed_clinical_cases
"""
import asyncio
import hashlib
import json
from pathlib import Path

from sqlalchemy import select

from app.db.models import ClinicalCase, ClinicalCaseVersion
from app.db.session import AsyncSessionLocal
from app.schemas.clinical import ClinicalCaseWeights

SEED_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "clinical_cases_seed.json"


def _canonical_json(value: dict) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


async def seed() -> dict:
    payload = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    cases = payload["cases"]
    if len(cases) != 12:
        raise ValueError(f"Esperados 12 casos clínicos; encontrados {len(cases)}.")

    inserted_cases = 0
    inserted_versions = 0
    unchanged = 0

    async with AsyncSessionLocal() as db:
        for item in cases:
            legacy_id = item["id"]
            weights = ClinicalCaseWeights.model_validate(item["weights"]).model_dump()
            content = {key: value for key, value in item.items() if key not in {"weights"}}
            digest = hashlib.sha256(_canonical_json({"content": content, "weights": weights}).encode("utf-8")).hexdigest()

            result = await db.execute(select(ClinicalCase).where(ClinicalCase.legacy_case_id == legacy_id))
            case = result.scalar_one_or_none()
            if case is None:
                case = ClinicalCase(
                    legacy_case_id=legacy_id,
                    code=item["code"],
                    title=item["title"],
                    specialty=item["specialty"],
                    difficulty=item["difficulty"],
                    publication_status="published",
                )
                db.add(case)
                await db.flush()
                inserted_cases += 1
            else:
                case.code = item["code"]
                case.title = item["title"]
                case.specialty = item["specialty"]
                case.difficulty = item["difficulty"]

            existing = await db.execute(
                select(ClinicalCaseVersion).where(
                    ClinicalCaseVersion.case_id == case.id,
                    ClinicalCaseVersion.content_sha256 == digest,
                )
            )
            version = existing.scalar_one_or_none()
            if version is None:
                latest_result = await db.execute(
                    select(ClinicalCaseVersion.version_number)
                    .where(ClinicalCaseVersion.case_id == case.id)
                    .order_by(ClinicalCaseVersion.version_number.desc())
                    .limit(1)
                )
                latest = latest_result.scalar_one_or_none() or 0
                version = ClinicalCaseVersion(
                    case_id=case.id,
                    version_number=latest + 1,
                    content_sha256=digest,
                    content=content,
                    weights=weights,
                )
                db.add(version)
                await db.flush()
                inserted_versions += 1
            else:
                unchanged += 1

            case.current_version_id = version.id

        await db.commit()

    return {
        "catalogue_cases": len(cases),
        "inserted_cases": inserted_cases,
        "inserted_versions": inserted_versions,
        "unchanged_versions": unchanged,
    }


if __name__ == "__main__":
    print(asyncio.run(seed()))
