"""
Off-chain evidence storage.

The abstraction exists so an IPFS provider can be added without touching call
sites. No IPFS implementation ships yet, and no CID is ever synthesised -- a
fabricated CID would be indistinguishable from a real one to a reader, which is
exactly the class of dishonesty this project is meant to rule out.
"""
from __future__ import annotations

import json
from abc import ABC, abstractmethod

import aiosqlite

from app.core.config import Settings


class ReviewStorage(ABC):
    @abstractmethod
    async def initialize(self) -> None: ...

    @abstractmethod
    async def store_review(self, review_id: str, data: dict) -> None: ...

    @abstractmethod
    async def get_review(self, review_id: str) -> dict | None: ...

    @abstractmethod
    async def list_reviews(self, limit: int = 50) -> list[dict]: ...

    @abstractmethod
    async def record_anchor(self, review_id: str, anchor: dict) -> bool: ...


class SQLiteStorage(ReviewStorage):
    def __init__(self, settings: Settings):
        url = settings.database_url
        prefix = "sqlite+aiosqlite:///"
        self.db_path = url[len(prefix):] if url.startswith(prefix) else url

    async def initialize(self) -> None:
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                """
                CREATE TABLE IF NOT EXISTS reviews (
                    id            TEXT PRIMARY KEY,
                    repository    TEXT NOT NULL,
                    pull_request  INTEGER NOT NULL,
                    evidence_hash TEXT NOT NULL,
                    final_risk    TEXT NOT NULL,
                    created_at    TEXT NOT NULL,
                    data          TEXT NOT NULL,
                    anchor        TEXT
                )
                """
            )
            await db.execute(
                "CREATE INDEX IF NOT EXISTS idx_reviews_created ON reviews(created_at DESC)"
            )
            await db.commit()

    async def store_review(self, review_id: str, data: dict) -> None:
        evidence = data.get("evidence", {})
        source = evidence.get("source", {})
        async with aiosqlite.connect(self.db_path) as db:
            # Upsert: re-running the same review id must not raise.
            await db.execute(
                """
                INSERT INTO reviews (id, repository, pull_request, evidence_hash,
                                     final_risk, created_at, data)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    evidence_hash = excluded.evidence_hash,
                    final_risk    = excluded.final_risk,
                    data          = excluded.data
                """,
                (
                    review_id,
                    source.get("repository", ""),
                    int(source.get("pull_request", 0) or 0),
                    data.get("evidence_hash", ""),
                    evidence.get("final_risk", "UNKNOWN"),
                    data.get("created_at", ""),
                    json.dumps(data, ensure_ascii=False),
                ),
            )
            await db.commit()

    async def get_review(self, review_id: str) -> dict | None:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                "SELECT data, anchor FROM reviews WHERE id = ?", (review_id,)
            ) as cursor:
                row = await cursor.fetchone()
        if not row:
            return None
        data = json.loads(row[0])
        if row[1]:
            data["anchor"] = json.loads(row[1])
        return data

    async def list_reviews(self, limit: int = 50) -> list[dict]:
        limit = max(1, min(limit, 200))
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute(
                """
                SELECT id, repository, pull_request, evidence_hash, final_risk,
                       created_at, data, anchor
                FROM reviews ORDER BY created_at DESC LIMIT ?
                """,
                (limit,),
            ) as cursor:
                rows = await cursor.fetchall()

        out = []
        for r in rows:
            data = json.loads(r[6])
            consensus = (data.get("evidence") or {}).get("consensus") or {}
            out.append(
                {
                    "review_id": r[0],
                    "repository": r[1],
                    "pull_request": r[2],
                    "evidence_hash": r[3],
                    "final_risk": r[4],
                    "created_at": r[5],
                    "consensus_verdict": consensus.get("verdict"),
                    "agreement_bps": consensus.get("agreement_bps"),
                    "anchor": json.loads(r[7]) if r[7] else None,
                }
            )
        return out

    async def record_anchor(self, review_id: str, anchor: dict) -> bool:
        """
        Record the transaction a wallet used to anchor this evidence.

        This is a convenience pointer for the UI only. It is NOT evidence: the
        stored transaction hash is never trusted by verification, which reads
        the chain directly.
        """
        async with aiosqlite.connect(self.db_path) as db:
            cursor = await db.execute(
                "UPDATE reviews SET anchor = ? WHERE id = ?",
                (json.dumps(anchor, ensure_ascii=False), review_id),
            )
            await db.commit()
            return cursor.rowcount > 0
