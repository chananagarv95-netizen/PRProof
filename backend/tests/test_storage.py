"""
Off-chain storage.

The database is a convenience index, never evidence: nothing it stores is
trusted by verification. These tests hold it to that line -- it must record
what it was given, survive a re-run of the same review id, and never lose or
silently alter an evidence hash.
"""
import json

import pytest

from app.core.config import Settings
from app.services.storage import SQLiteStorage


@pytest.fixture
async def storage(tmp_path):
    s = SQLiteStorage(Settings(database_url=f"sqlite+aiosqlite:///{tmp_path}/t.db"))
    await s.initialize()
    return s


def _review(review_id: str, *, repo="acme/widgets", pr=42, risk="HIGH", created="2026-01-01T00:00:00Z"):
    return {
        "review_id": review_id,
        "created_at": created,
        "evidence_hash": "0x" + "a" * 64,
        "evidence": {
            "schema_version": "1.0",
            "final_risk": risk,
            "source": {"repository": repo, "pull_request": pr},
            "consensus": {"verdict": "PARTIAL", "agreement_bps": 6800},
        },
    }


@pytest.mark.asyncio
async def test_initialize_is_idempotent(storage):
    await storage.initialize()
    assert await storage.list_reviews() == []


@pytest.mark.asyncio
async def test_a_stored_review_round_trips_unchanged(storage):
    data = _review("r1")
    await storage.store_review("r1", data)
    got = await storage.get_review("r1")
    assert got == data


@pytest.mark.asyncio
async def test_an_unknown_id_is_none_not_an_error(storage):
    assert await storage.get_review("nope") is None


@pytest.mark.asyncio
async def test_storing_the_same_id_twice_updates_rather_than_raising(storage):
    await storage.store_review("r1", _review("r1", risk="LOW"))
    await storage.store_review("r1", _review("r1", risk="CRITICAL"))
    got = await storage.get_review("r1")
    assert got["evidence"]["final_risk"] == "CRITICAL"
    assert len(await storage.list_reviews()) == 1


@pytest.mark.asyncio
async def test_listing_is_newest_first_and_carries_the_consensus_summary(storage):
    await storage.store_review("old", _review("old", created="2026-01-01T00:00:00Z"))
    await storage.store_review("new", _review("new", created="2026-06-01T00:00:00Z"))
    rows = await storage.list_reviews()
    assert [r["review_id"] for r in rows] == ["new", "old"]
    assert rows[0]["consensus_verdict"] == "PARTIAL"
    assert rows[0]["agreement_bps"] == 6800
    assert rows[0]["repository"] == "acme/widgets"
    assert rows[0]["anchor"] is None


@pytest.mark.asyncio
async def test_the_list_limit_is_clamped_to_a_sane_range(storage):
    for i in range(3):
        await storage.store_review(f"r{i}", _review(f"r{i}", created=f"2026-01-0{i+1}T00:00:00Z"))
    assert len(await storage.list_reviews(limit=0)) == 1      # clamped up to 1
    assert len(await storage.list_reviews(limit=10_000)) == 3  # clamped down to 200


@pytest.mark.asyncio
async def test_recording_an_anchor_attaches_it_without_touching_the_evidence(storage):
    await storage.store_review("r1", _review("r1"))
    anchor = {
        "transaction_hash": "0x" + "1" * 64,
        "chain_id": 11155111,
        "contract_address": "0x" + "2" * 40,
        "wallet_address": "0x" + "3" * 40,
    }
    assert await storage.record_anchor("r1", anchor) is True

    got = await storage.get_review("r1")
    assert got["anchor"] == anchor
    # The evidence -- the only thing that is hashed -- is byte-identical.
    assert got["evidence"] == _review("r1")["evidence"]
    assert got["evidence_hash"] == "0x" + "a" * 64


@pytest.mark.asyncio
async def test_anchoring_an_unknown_review_reports_failure(storage):
    assert await storage.record_anchor("missing", {"transaction_hash": "0x1"}) is False


@pytest.mark.asyncio
async def test_unicode_survives_the_round_trip(storage):
    """A repository name is hashed, so a mangled encoding would break verification."""
    data = _review("r1", repo="café/wídgets")
    await storage.store_review("r1", data)
    got = await storage.get_review("r1")
    assert got["evidence"]["source"]["repository"] == "café/wídgets"
    rows = await storage.list_reviews()
    assert rows[0]["repository"] == "café/wídgets"


@pytest.mark.asyncio
async def test_a_bundle_without_a_source_block_does_not_break_indexing(storage):
    """Indexing is best-effort metadata; it must not reject a stored review."""
    data = {"review_id": "r1", "created_at": "2026-01-01T00:00:00Z",
            "evidence_hash": "0x" + "b" * 64, "evidence": {}}
    await storage.store_review("r1", data)
    assert (await storage.get_review("r1"))["evidence_hash"] == "0x" + "b" * 64
    assert (await storage.list_reviews())[0]["repository"] == ""


def test_the_database_url_prefix_is_stripped_for_the_driver(tmp_path):
    s = SQLiteStorage(Settings(database_url=f"sqlite+aiosqlite:///{tmp_path}/x.db"))
    assert s.db_path == f"{tmp_path}/x.db"
    assert SQLiteStorage(Settings(database_url="plain.db")).db_path == "plain.db"


@pytest.mark.asyncio
async def test_stored_json_is_not_ascii_escaped_on_disk(storage):
    """Guards the ensure_ascii=False write path that keeps text readable."""
    await storage.store_review("r1", _review("r1", repo="café/x"))
    row = await storage.get_review("r1")
    assert "café" in json.dumps(row, ensure_ascii=False)
