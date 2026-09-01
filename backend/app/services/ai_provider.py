from abc import ABC, abstractmethod
from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult

class AIReviewProvider(ABC):
    @abstractmethod
    async def review(self, pr_info: PRInfo) -> ReviewResult:
        pass
    
    @property
    @abstractmethod
    def provider_name(self) -> str:
        pass
