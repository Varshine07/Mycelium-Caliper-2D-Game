"""Mycelium Caliper (G0752) - FastAPI backend.

Run (from the backend/ folder):
    python -m uvicorn app.main:app --reload --port 8000
Interactive docs: http://localhost:8000/docs
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .errors import install_handlers
from .routes import router

app = FastAPI(
    title="Mycelium Caliper (G0752) API",
    version="1.0.0",
    description=(
        "Authoritative game server for Mycelium Caliper. The browser sends intents "
        "(move, jaw, interact) and the server validates every action: wall and spore "
        "collisions, vernier reading, exact-width tolerance matching, part sorting, the strict "
        "move budget, refunds on exact matches only, and level progression."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=config.CORS_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
    max_age=600,
)

install_handlers(app)
app.include_router(router)


@app.get("/", include_in_schema=False)
def root() -> dict:
    return {"game": "Mycelium Caliper (G0752)", "docs": "/docs", "health": "/api/health"}
