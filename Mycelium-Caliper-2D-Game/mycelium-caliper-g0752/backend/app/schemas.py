"""Pydantic request / response models (they also drive the OpenAPI docs at /docs)."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


# ------------------------------------------------------------------ requests
class NewGameRequest(BaseModel):
    level: int = Field(0, ge=0, description="Zero-based level index")
    player_id: str = Field(..., description="Opaque player id (8-64 chars: letters, digits, _ or -)")


class MoveRequest(BaseModel):
    direction: Literal["up", "down", "left", "right"]


class JawRequest(BaseModel):
    delta: Literal[-10, -1, 1, 10] = Field(
        ..., description="Jaw change in tenths of a mm: -10/+10 = 1.0 mm, -1/+1 = 0.1 mm"
    )


# ----------------------------------------------------------------- responses
class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody


class LevelLayout(BaseModel):
    index: int
    name: str
    hint: str
    width: int
    height: int
    map: list[str]
    start: list[int]
    intake: list[int]
    bins: dict[str, dict[str, Any]]
    budget: int
    par: int
    refund: int
    max_hull: int
    parts_total: int
    jaw_min: int
    jaw_max: int


class LevelSummary(BaseModel):
    index: int
    name: str
    hint: str
    budget: int
    par: int
    parts_total: int
    max_hull: int
    unlocked: bool
    best_score: int = 0
    stars: int = 0
    best_moves: int | None = None


class LevelList(BaseModel):
    levels: list[LevelSummary]


class GameState(BaseModel):
    status: Literal["playing", "won", "lost"]
    lose_reason: str
    rover: list[int]
    heading: str
    jaw: int
    caliper: dict[str, Any]
    carrying: bool
    moves_left: int
    budget: int
    moves_used: int
    hull: int
    max_hull: int
    score: int
    combo: int
    best_combo: int
    part_index: int
    parts_total: int
    parts_left: int
    current_part: dict[str, int] | None
    queue: list[dict[str, int]]
    grip: dict[str, Any] | None
    bin_counts: dict[str, int]
    exact_count: int
    slips: int
    spore_hits: int
    rejects: int
    finish_bonus: int
    actions: int
    stars: int


class NewGameResponse(BaseModel):
    game_id: str
    level: LevelLayout
    state: GameState


class ActionResponse(BaseModel):
    events: list[dict[str, Any]]
    state: GameState
    progress: dict[str, Any] | None = Field(None, description="Present on the action that wins the level")
    new_best: bool = False


class ProgressResponse(BaseModel):
    player_id: str
    unlocked: int
    levels: dict[str, dict[str, Any]]


class MeasureResponse(BaseModel):
    reading: dict[str, Any]
    comparison: dict[str, Any] | None = None
