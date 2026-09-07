import contextlib

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import github_routes, health_routes, review_routes
from app.core.deps import get_settings, get_storage

settings = get_settings()


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    await get_storage().initialize()
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    description="Verifiable evidence for AI-assisted code review.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,  # no cookies are used; keeps CORS tight
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)

@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    """
    Refuse oversized bodies before they are parsed.

    /api/verify accepts an arbitrary JSON document, so without a ceiling a
    single request could pin the process canonicalizing a hundred megabytes.
    Content-Length covers the ordinary case; the streaming branch catches a
    chunked body that declares no length at all.
    """
    limit = settings.max_request_bytes
    declared = request.headers.get("content-length")
    if declared is not None:
        try:
            if int(declared) > limit:
                return JSONResponse(
                    status_code=413,
                    content={"detail": f"Request body exceeds {limit} bytes."},
                )
        except ValueError:
            return JSONResponse(
                status_code=400, content={"detail": "Invalid Content-Length header."}
            )
    else:
        body = await request.body()
        if len(body) > limit:
            return JSONResponse(
                status_code=413,
                content={"detail": f"Request body exceeds {limit} bytes."},
            )
    return await call_next(request)


app.include_router(health_routes.router, prefix="/api", tags=["health"])
app.include_router(github_routes.router, prefix="/api", tags=["github"])
app.include_router(review_routes.router, prefix="/api", tags=["reviews"])
