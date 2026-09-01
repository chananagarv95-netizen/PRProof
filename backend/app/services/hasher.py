import hashlib
import json
from app.schemas.review import ReviewResult

def canonical_serialize(review: ReviewResult) -> str:
    """Deterministic JSON serialization."""
    data = review.model_dump()
    return json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=True)

def compute_review_hash(canonical_json: str) -> str:
    """SHA-256 hash of canonical JSON, returned as 0x-prefixed hex."""
    hash_bytes = hashlib.sha256(canonical_json.encode('utf-8')).digest()
    return '0x' + hash_bytes.hex()
