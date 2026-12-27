from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, SessionLocal, enable_rls_on_all_tables, engine
from .mcp_server import create_mcp_asgi_app, mcp
from .routes import router
from .seed import seed_database

mcp_asgi_app = create_mcp_asgi_app()


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_settings().validate_required()
    Base.metadata.create_all(bind=engine)
    enable_rls_on_all_tables()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    async with mcp.session_manager.run():
        yield


settings = get_settings()

app = FastAPI(
    title="Twiggy Genie API & MCP",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
app.mount("/mcp", mcp_asgi_app)
