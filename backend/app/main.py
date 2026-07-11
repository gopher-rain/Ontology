import sys
import logging
from contextlib import asynccontextmanager

if sys.platform == "win32":
    import asyncio
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine
from app.config import settings
from app.models.ontology import Base
from app.routers import ontologies, instances, sparql, reasoning, validation

logging.basicConfig(level=getattr(logging, settings.log_level.upper(), logging.INFO),
                    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__), validation


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 启动时建表（MVP 阶段，后续用 Alembic 迁移替代）
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(title="Ontology API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)

app.include_router(ontologies.router)
app.include_router(instances.router)
app.include_router(sparql.router)
app.include_router(reasoning.router)
app.include_router(validation.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
