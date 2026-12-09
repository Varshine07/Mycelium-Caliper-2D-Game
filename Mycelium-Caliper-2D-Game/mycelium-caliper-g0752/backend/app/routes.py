"""REST API routes. All game rules are enforced here via the engine - the browser
only sends *intents* (move left, change jaw, interact) and draws what comes back."""
from __future__ import annotations

from typing import Callable

from fastapi import APIRouter, Query, Request

from . import caliper
from .engine import GameEngine, RuleError, WON
from .errors import ApiError
from .levels import LEVELS, level_count
from .schemas import (
    ActionResponse, ErrorResponse, JawRequest, LevelLayout, LevelList, LevelSummary, MeasureResponse,
    MoveRequest, NewGameRequest, NewGameResponse, GameState, ProgressResponse,
)
from .store import PLAYER_ID_RE, GameSession, ProgressStore, SessionStore

router = APIRouter(prefix="/api")

sessions = SessionStore()
progress = ProgressStore()

ERRORS = {404: {"model": ErrorResponse}, 409: {"model": ErrorResponse}, 403: {"model": ErrorResponse},
          422: {"model": ErrorResponse}}


def _check_player(player_id: str) -> str:
    if not PLAYER_ID_RE.match(player_id or ""):
        raise ApiError(422, "bad_player_id", "player_id must be 8-64 characters: letters, digits, _ or -.")
    return player_id


def _check_level(index: int) -> None:
    if not 0 <= index < level_count():
        raise ApiError(404, "no_such_level", f"Level {index} does not exist (0..{level_count() - 1}).")


def _session(game_id: str) -> GameSession:
    s = sessions.get(game_id)
    if s is None:
        raise ApiError(404, "no_such_game", "Game not found or expired. Start a new game.")
    return s


# ------------------------------------------------------------------- health
@router.get("/health", tags=["meta"])
def health() -> dict:
    """Liveness probe used by the browser to show the connection status."""
    return {"status": "ok", "game": "Mycelium Caliper (G0752)", "levels": level_count(),
            "active_games": len(sessions)}


# ------------------------------------------------------------------- levels
@router.get("/levels", response_model=LevelList, tags=["levels"])
def list_levels(player_id: str = Query(..., description="Player id, to include unlock state and best scores")):
    """All levels with this player's unlock state, best score and stars."""
    _check_player(player_id)
    prog = progress.get(player_id)
    out = []
    for i, lvl in enumerate(LEVELS):
        rec = prog["levels"].get(str(i), {})
        out.append(LevelSummary(
            index=i, name=lvl["name"], hint=lvl["hint"], budget=lvl["budget"], par=lvl["par"],
            parts_total=len(lvl["parts"]), max_hull=lvl["hull"], unlocked=i < prog["unlocked"],
            best_score=rec.get("best_score", 0), stars=rec.get("stars", 0), best_moves=rec.get("best_moves"),
        ))
    return LevelList(levels=out)


@router.get("/levels/{index}", response_model=LevelLayout, responses=ERRORS, tags=["levels"])
def get_level(index: int):
    """Static layout of one level (map, bins, budget...)."""
    _check_level(index)
    return GameEngine(index).layout()


# ------------------------------------------------------------------ caliper
@router.get("/caliper/measure", response_model=MeasureResponse, responses=ERRORS, tags=["caliper"])
def measure(
    jaw: int = Query(..., description="Jaw opening in tenths of a mm (0-120)"),
    width: int | None = Query(None, description="Optional part width in tenths of a mm"),
    tolerance: int = Query(0, ge=0, description="Part tolerance in tenths of a mm"),
):
    """Vernier reading for a jaw opening, optionally compared with a part."""
    if not caliper.JAW_MIN <= jaw <= caliper.JAW_MAX:
        raise ApiError(422, "jaw_out_of_range", f"jaw must be {caliper.JAW_MIN}..{caliper.JAW_MAX} tenths of a mm.")
    cmp = caliper.compare(jaw, width, tolerance) if width is not None else None
    return MeasureResponse(reading=caliper.reading(jaw), comparison=cmp)


# -------------------------------------------------------------------- games
@router.post("/games", response_model=NewGameResponse, responses=ERRORS, tags=["games"])
def new_game(body: NewGameRequest):
    """Start a new attempt at a level. Locked levels are refused (level progression)."""
    _check_player(body.player_id)
    _check_level(body.level)
    if not progress.is_unlocked(body.player_id, body.level):
        raise ApiError(403, "level_locked", "Finish the previous level to unlock this one.")
    s = sessions.create(body.player_id, body.level)
    return {"game_id": s.game_id, "level": s.engine.layout(), "state": s.engine.state()}


@router.get("/games/{game_id}", response_model=ActionResponse, responses=ERRORS, tags=["games"])
def get_game(game_id: str):
    """Current state of a game."""
    s = _session(game_id)
    with s.lock:
        return {"events": [], "state": s.engine.state()}


def _run(game_id: str, action: Callable[[GameEngine], list]) -> dict:
    s = _session(game_id)
    with s.lock:
        try:
            events = action(s.engine)
        except RuleError as e:
            raise ApiError(409, e.code, e.message)
        out: dict = {"events": events, "state": s.engine.state(), "progress": None, "new_best": False}
        if s.engine.status == WON and not s.recorded:
            s.recorded = True
            rec = progress.record_win(s.player_id, s.engine.level_index, s.engine.score,
                                      s.engine.star_rating(), s.engine.moves_used)
            out["progress"] = rec["progress"]
            out["new_best"] = rec["new_best"]
        return out


@router.post("/games/{game_id}/move", response_model=ActionResponse, responses=ERRORS, tags=["actions"])
def move(game_id: str, body: MoveRequest):
    """Drive one tile. Validated server-side: walls block (free), spore pods burst (-3 moves, -1 hull)."""
    return _run(game_id, lambda e: e.try_move(body.direction))


@router.post("/games/{game_id}/jaw", response_model=ActionResponse, responses=ERRORS, tags=["actions"])
def jaw(game_id: str, body: JawRequest):
    """Adjust the vernier jaws by 1.0 mm or 0.1 mm. Costs 1 move; locked while carrying."""
    return _run(game_id, lambda e: e.adjust_jaw(body.delta))


@router.post("/games/{game_id}/interact", response_model=ActionResponse, responses=ERRORS, tags=["actions"])
def interact(game_id: str):
    """Grip a part (at the intake) or drop the carried part (in a bin)."""
    return _run(game_id, lambda e: e.interact())


@router.post("/games/{game_id}/restart", response_model=NewGameResponse, responses=ERRORS, tags=["games"])
def restart(game_id: str):
    """Reset the same game to its starting state."""
    s = _session(game_id)
    with s.lock:
        s.engine.setup(s.engine.level_index)
        s.recorded = False
        return {"game_id": s.game_id, "level": s.engine.layout(), "state": s.engine.state()}


# ----------------------------------------------------------------- progress
@router.get("/progress/{player_id}", response_model=ProgressResponse, tags=["progress"])
def get_progress(player_id: str):
    """Level unlock state and best scores for a player."""
    _check_player(player_id)
    return {"player_id": player_id, **progress.get(player_id)}


@router.delete("/progress/{player_id}", response_model=ProgressResponse, tags=["progress"])
def reset_progress(player_id: str):
    """Forget all progress for a player."""
    _check_player(player_id)
    progress.reset(player_id)
    return {"player_id": player_id, **progress.get(player_id)}
