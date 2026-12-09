"""Game session store (memory) and player progress store (JSON file)."""
from __future__ import annotations

import json
import os
import re
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import config
from .engine import GameEngine
from .levels import level_count

PLAYER_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


@dataclass
class GameSession:
    game_id: str
    player_id: str
    engine: GameEngine
    created: float = field(default_factory=time.time)
    touched: float = field(default_factory=time.time)
    recorded: bool = False  # win already saved to progress?
    lock: threading.Lock = field(default_factory=threading.Lock)


class SessionStore:
    """Thread-safe in-memory sessions with TTL expiry and a size cap."""

    def __init__(self, ttl: int = config.SESSION_TTL_SECONDS, max_sessions: int = config.MAX_SESSIONS):
        self._sessions: dict[str, GameSession] = {}
        self._lock = threading.Lock()
        self._ttl = ttl
        self._max = max_sessions

    def create(self, player_id: str, level_index: int) -> GameSession:
        with self._lock:
            self._evict()
            session = GameSession(uuid.uuid4().hex, player_id, GameEngine(level_index))
            self._sessions[session.game_id] = session
            return session

    def get(self, game_id: str) -> GameSession | None:
        with self._lock:
            s = self._sessions.get(game_id)
            if s is not None:
                s.touched = time.time()
            return s

    def _evict(self) -> None:
        now = time.time()
        for gid in [g for g, s in self._sessions.items() if now - s.touched > self._ttl]:
            del self._sessions[gid]
        while len(self._sessions) >= self._max:  # drop least recently used
            oldest = min(self._sessions.values(), key=lambda s: s.touched)
            del self._sessions[oldest.game_id]

    def __len__(self) -> int:
        return len(self._sessions)


class ProgressStore:
    """Per-player level progression, persisted to <DATA_DIR>/progress.json."""

    def __init__(self, path: Path | None = None):
        self._path = Path(path) if path else config.DATA_DIR / "progress.json"
        self._lock = threading.Lock()
        self._data: dict[str, Any] = {}
        self._load()

    def _load(self) -> None:
        try:
            self._data = json.loads(self._path.read_text("utf-8"))
        except (OSError, ValueError):
            self._data = {}

    def _save(self) -> None:
        try:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self._data, indent=2), "utf-8")
            os.replace(tmp, self._path)  # atomic
        except OSError:
            pass  # progress is best-effort; the game still works in memory

    @staticmethod
    def _blank() -> dict[str, Any]:
        return {"unlocked": 1, "levels": {}}

    def get(self, player_id: str) -> dict[str, Any]:
        with self._lock:
            p = self._data.get(player_id) or self._blank()
            return json.loads(json.dumps(p))  # deep copy

    def is_unlocked(self, player_id: str, level_index: int) -> bool:
        return level_index < self.get(player_id)["unlocked"]

    def record_win(self, player_id: str, level_index: int, score: int, stars: int, moves_used: int) -> dict[str, Any]:
        with self._lock:
            p = self._data.setdefault(player_id, self._blank())
            rec = p["levels"].get(str(level_index), {"best_score": 0, "stars": 0, "best_moves": None, "wins": 0})
            new_best = score > rec["best_score"]
            rec["best_score"] = max(rec["best_score"], score)
            rec["stars"] = max(rec["stars"], stars)
            rec["best_moves"] = moves_used if rec["best_moves"] is None else min(rec["best_moves"], moves_used)
            rec["wins"] = rec.get("wins", 0) + 1
            p["levels"][str(level_index)] = rec
            p["unlocked"] = max(p["unlocked"], min(level_index + 2, level_count()))
            self._save()
            return {"new_best": new_best, "progress": json.loads(json.dumps(p))}

    def reset(self, player_id: str) -> None:
        with self._lock:
            self._data.pop(player_id, None)
            self._save()
