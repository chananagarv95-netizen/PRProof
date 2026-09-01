import json
from abc import ABC, abstractmethod
import aiosqlite
from app.core.config import Settings

class ReviewStorage(ABC):
    @abstractmethod
    async def store_review(self, review_id: str, data: dict) -> None: ...
    
    @abstractmethod
    async def get_review(self, review_id: str) -> dict | None: ...
    
    @abstractmethod  
    async def get_reviews_by_repo(self, owner: str, repo: str) -> list[dict]: ...
    
    @abstractmethod
    async def initialize(self) -> None: ...

class SQLiteStorage(ReviewStorage):
    def __init__(self, settings: Settings):
        # strip sqlite+aiosqlite:///
        db_url = settings.database_url
        if db_url.startswith("sqlite+aiosqlite:///"):
            self.db_path = db_url[len("sqlite+aiosqlite:///"):]
        else:
            self.db_path = db_url

    async def initialize(self) -> None:
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute("""
                CREATE TABLE IF NOT EXISTS reviews (
                    id TEXT PRIMARY KEY,
                    data JSON,
                    owner TEXT,
                    repo TEXT,
                    created_at TEXT
                )
            """)
            await db.commit()

    async def store_review(self, review_id: str, data: dict) -> None:
        owner = data.get("pr_info", {}).get("owner", "")
        repo = data.get("pr_info", {}).get("repo", "")
        created_at = data.get("created_at", "")
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                "INSERT INTO reviews (id, data, owner, repo, created_at) VALUES (?, ?, ?, ?, ?)",
                (review_id, json.dumps(data), owner, repo, created_at)
            )
            await db.commit()

    async def get_review(self, review_id: str) -> dict | None:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute("SELECT data FROM reviews WHERE id = ?", (review_id,)) as cursor:
                row = await cursor.fetchone()
                if row:
                    return json.loads(row[0])
        return None

    async def get_reviews_by_repo(self, owner: str, repo: str) -> list[dict]:
        async with aiosqlite.connect(self.db_path) as db:
            async with db.execute("SELECT data FROM reviews WHERE owner = ? AND repo = ?", (owner, repo)) as cursor:
                rows = await cursor.fetchall()
                return [json.loads(row[0]) for row in rows]
