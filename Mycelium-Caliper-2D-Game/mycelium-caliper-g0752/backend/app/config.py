"""Runtime configuration (override with environment variables)."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# Where player progress is stored (JSON file).
DATA_DIR = Path(os.environ.get("MYCELIUM_DATA_DIR", BASE_DIR / "data"))

# CORS: explicit origins (comma separated) PLUS any localhost / 127.0.0.1 port,
# so `python -m http.server 5173`, VS Code Live Server (5500), Vite (5173) etc. all work.
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5500,http://127.0.0.1:5500,"
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8080,http://127.0.0.1:8080",
    ).split(",")
    if o.strip()
]
CORS_ORIGIN_REGEX = os.environ.get("CORS_ORIGIN_REGEX", r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")

# In-memory game sessions
SESSION_TTL_SECONDS = int(os.environ.get("SESSION_TTL_SECONDS", 2 * 60 * 60))
MAX_SESSIONS = int(os.environ.get("MAX_SESSIONS", 2000))
