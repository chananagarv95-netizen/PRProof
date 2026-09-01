from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import Settings
from app.api import github_routes, review_routes, health_routes
from app.services.storage import SQLiteStorage
import contextlib

settings = Settings()

@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    storage = SQLiteStorage(settings)
    await storage.initialize()
    yield
    # Shutdown

app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_routes.router, prefix="/api", tags=["health"])
app.include_router(github_routes.router, prefix="/api", tags=["github"])
app.include_router(review_routes.router, prefix="/api", tags=["reviews"])
