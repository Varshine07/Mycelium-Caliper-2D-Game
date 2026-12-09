"""The authoritative rulebook of Mycelium Caliper.

Knows nothing about HTTP or graphics. Each action method validates the action,
mutates the state and returns a list of "events" (small dicts) which the API
sends to the browser so it can animate what happened.

Rules in one place
  * Driving one tile costs 1 move. Bumping rock is free (nothing happens).
  * Bumping a dormant spore pod (S) bursts it: -3 moves, -1 hull, vehicle stays put.
  * Jaw clicks (+-1.0 mm / +-0.1 mm) cost 1 move. Jaws are locked while carrying.
  * Gripping costs 1 move. Within tolerance it holds; ONLY an exact match refunds moves.
  * Dropping into the correct bin sorts the part (free). A wrong bin costs 2 moves.
  * Calibration nodes (K) snap the jaws to 5.0 mm (not while carrying).
  * Win: sort every part. Lose: moves or hull reach zero.
"""
from __future__ import annotations

from typing import Any

from . import caliper
from .levels import get_level

DIRECTIONS: dict[str, tuple[int, int]] = {
    "up": (0, -1),
    "down": (0, 1),
    "left": (-1, 0),
    "right": (1, 0),
}

SPORE_EXTRA_MOVES = 2   # extra moves lost when a spore pod bursts (total 3)
REJECT_EXTRA_MOVES = 2  # moves lost when a bin rejects a part

SORT_POINTS = 100
EXACT_BONUS = 150
COMBO_BONUS = 50
MOVES_LEFT_POINTS = 10
HULL_LEFT_POINTS = 100

PLAYING, WON, LOST = "playing", "won", "lost"

Event = dict[str, Any]


class RuleError(Exception):
    """Raised when an action is not allowed at all (e.g. game already over)."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class GameEngine:
    def __init__(self, level_index: int):
        self.setup(level_index)

    # ------------------------------------------------------------------ setup
    def setup(self, index: int) -> None:
        self.level_index = index
        self.level = get_level(index)
        self.rows: list[str] = self.level["map"]
        self.grid_h = len(self.rows)
        self.grid_w = len(self.rows[0])
        ranges = self.level["bins"]

        self.bins: dict[str, dict[str, Any]] = {}
        self.bin_counts: dict[str, int] = {}
        self.start = (0, 0)
        self.intake = (0, 0)
        for y, row in enumerate(self.rows):
            assert len(row) == self.grid_w, "ragged map"
            for x, c in enumerate(row):
                if c == "R":
                    self.start = (x, y)
                elif c == "I":
                    self.intake = (x, y)
                elif c in ranges:
                    lo, hi = ranges[c]
                    self.bins[c] = {"pos": (x, y), "lo": caliper.to_tenths(lo), "hi": caliper.to_tenths(hi)}
                    self.bin_counts[c] = 0

        self.parts = [
            {"w": caliper.to_tenths(w), "tol": caliper.to_tenths(t)} for w, t in self.level["parts"]
        ]
        self.rover = self.start
        self.heading = "right"
        self.jaw = caliper.to_tenths(self.level["start_jaw"])
        self.part_index = 0
        self.carrying = False
        self.carry_bonus = 0
        self.budget = int(self.level["budget"])
        self.moves_left = self.budget
        self.max_hull = int(self.level["hull"])
        self.hull = self.max_hull
        self.score = 0
        self.combo = 0
        self.best_combo = 0
        self.status = PLAYING
        self.lose_reason = ""
        self.exact_count = 0
        self.slips = 0
        self.spore_hits = 0
        self.rejects = 0
        self.finish_bonus = 0
        self.actions = 0

    # ------------------------------------------------------------ map queries
    def tile_at(self, pos: tuple[int, int]) -> str:
        x, y = pos
        if x < 0 or y < 0 or x >= self.grid_w or y >= self.grid_h:
            return "#"
        c = self.rows[y][x]
        return "." if c == "R" else c

    def is_wall(self, pos: tuple[int, int]) -> bool:
        return self.tile_at(pos) == "#"

    def is_spore(self, pos: tuple[int, int]) -> bool:
        return self.tile_at(pos) == "S"

    # ------------------------------------------------------------ part queries
    def current_part(self) -> dict[str, int] | None:
        return self.parts[self.part_index] if self.part_index < len(self.parts) else None

    def bin_for_width(self, width: int) -> str:
        """Which bin accepts a part of this width? '' if none."""
        for letter, b in self.bins.items():
            if b["lo"] <= width <= b["hi"]:
                return letter
        return ""

    def grip_info(self) -> dict | None:
        part = self.current_part()
        if part is None:
            return None
        return caliper.compare(self.jaw, part["w"], part["tol"])

    @property
    def moves_used(self) -> int:
        return self.budget - self.moves_left

    def star_rating(self) -> int:
        """1-3 stars based on how close to the par number of moves was achieved."""
        par = int(self.level.get("par", self.budget))
        slack = max(self.budget - par, 1)
        used = self.moves_used
        if used <= par + max(2, int(slack * 0.25)):
            return 3
        if used <= par + int(slack * 0.65):
            return 2
        return 1

    # ---------------------------------------------------------------- actions
    def _require_playing(self) -> None:
        if self.status != PLAYING:
            raise RuleError("game_over", f"This game is already {self.status}. Restart or pick another level.")

    def try_move(self, direction: str) -> list[Event]:
        self._require_playing()
        if direction not in DIRECTIONS:
            raise RuleError("bad_direction", f"Unknown direction '{direction}'.")
        events: list[Event] = []
        self.actions += 1
        dx, dy = DIRECTIONS[direction]
        self.heading = direction
        target = (self.rover[0] + dx, self.rover[1] + dy)

        if self.is_wall(target):
            events.append({"type": "blocked", "pos": list(target)})
            return events

        if self.is_spore(target):
            # Bumping a dormant spore pod: it bursts, the vehicle stays where it is.
            self._spend(1 + SPORE_EXTRA_MOVES)
            self.hull -= 1
            self.spore_hits += 1
            self.combo = 0
            events.append({"type": "spore_hit", "pos": list(target), "hull": self.hull,
                           "cost": 1 + SPORE_EXTRA_MOVES})
        else:
            self._spend(1)
            origin = self.rover
            self.rover = target
            events.append({"type": "moved", "from": list(origin), "to": list(target)})
            if self.tile_at(target) == "K" and not self.carrying:
                self.jaw = caliper.CALIBRATED_JAW
                events.append({"type": "calibrated", "pos": list(target), "jaw": self.jaw})
        self._check_end(events)
        return events

    def adjust_jaw(self, delta: int) -> list[Event]:
        self._require_playing()
        if delta not in caliper.ALLOWED_JAW_STEPS:
            raise RuleError("bad_jaw_step", f"Jaw step must be one of {list(caliper.ALLOWED_JAW_STEPS)} tenths of a mm.")
        events: list[Event] = []
        self.actions += 1
        if self.carrying:
            events.append({"type": "jaw_locked"})
            return events
        new_jaw = max(caliper.JAW_MIN, min(caliper.JAW_MAX, self.jaw + delta))
        if new_jaw == self.jaw:
            events.append({"type": "jaw_limit"})
            return events
        self.jaw = new_jaw
        self._spend(1)
        events.append({"type": "jaw", "value": self.jaw, "delta": delta})
        self._check_end(events)
        return events

    def interact(self) -> list[Event]:
        """Grip a part at the intake, or drop the carried part into a bin."""
        self._require_playing()
        events: list[Event] = []
        self.actions += 1
        tile = self.tile_at(self.rover)
        if tile == "I":
            if self.carrying:
                events.append({"type": "hands_full"})
            else:
                self._try_grip(events)
        elif tile in self.bins:
            if self.carrying:
                self._try_drop(tile, events)
            else:
                events.append({"type": "no_part"})
        else:
            events.append({"type": "nothing_here"})
        self._check_end(events)
        return events

    # -------------------------------------------------------------- internals
    def _try_grip(self, events: list[Event]) -> None:
        part = self.current_part()
        assert part is not None
        self._spend(1)  # every grip attempt costs a move
        info = caliper.compare(self.jaw, part["w"], part["tol"])
        if info["quality"] == "exact":
            # EXACT MATCH: the only way to earn moves back.
            refund = int(self.level["refund"])
            self.carrying = True
            self.combo += 1
            self.best_combo = max(self.best_combo, self.combo)
            self.exact_count += 1
            self.carry_bonus = EXACT_BONUS + COMBO_BONUS * (self.combo - 1)
            self.moves_left += refund
            events.append({"type": "grip_exact", "refund": refund, "combo": self.combo})
        elif info["quality"] == "ok":
            self.carrying = True
            self.combo = 0
            self.carry_bonus = 0
            events.append({"type": "grip_ok", "diff": info["diff_tenths"]})
        else:
            self.combo = 0
            self.slips += 1
            events.append({"type": "grip_slip", "diff": info["diff_tenths"]})

    def _try_drop(self, letter: str, events: list[Event]) -> None:
        part = self.current_part()
        assert part is not None
        correct = self.bin_for_width(part["w"])
        if letter == correct:
            points = SORT_POINTS + self.carry_bonus
            self.score += points
            self.bin_counts[letter] += 1
            self.part_index += 1
            self.carrying = False
            self.carry_bonus = 0
            events.append({"type": "sorted", "bin": letter, "points": points, "width": part["w"]})
        else:
            self._spend(REJECT_EXTRA_MOVES)
            self.combo = 0
            self.carry_bonus = 0
            self.rejects += 1
            events.append({"type": "rejected", "bin": letter, "correct": correct, "cost": REJECT_EXTRA_MOVES})

    def _spend(self, amount: int) -> None:
        self.moves_left = max(0, self.moves_left - amount)

    def _check_end(self, events: list[Event]) -> None:
        if self.part_index >= len(self.parts):
            self.status = WON
            self.finish_bonus = self.moves_left * MOVES_LEFT_POINTS + self.hull * HULL_LEFT_POINTS
            self.score += self.finish_bonus
            events.append({"type": "win", "stars": self.star_rating()})
        elif self.hull <= 0:
            self.status = LOST
            self.lose_reason = "hull"
            events.append({"type": "lose", "reason": "hull"})
        elif self.moves_left <= 0:
            self.status = LOST
            self.lose_reason = "moves"
            events.append({"type": "lose", "reason": "moves"})

    # ---------------------------------------------------------- serialisation
    def layout(self) -> dict[str, Any]:
        """Static description of the level (never changes during play)."""
        lvl = self.level
        return {
            "index": self.level_index,
            "name": lvl["name"],
            "hint": lvl["hint"],
            "width": self.grid_w,
            "height": self.grid_h,
            "map": [row.replace("R", ".") for row in self.rows],
            "start": list(self.start),
            "intake": list(self.intake),
            "bins": {
                k: {"pos": list(v["pos"]), "lo": v["lo"], "hi": v["hi"]} for k, v in self.bins.items()
            },
            "budget": self.budget,
            "par": int(lvl["par"]),
            "refund": int(lvl["refund"]),
            "max_hull": self.max_hull,
            "parts_total": len(self.parts),
            "jaw_min": caliper.JAW_MIN,
            "jaw_max": caliper.JAW_MAX,
        }

    def state(self) -> dict[str, Any]:
        """Everything the browser needs to draw the current moment."""
        part = self.current_part()
        grip = self.grip_info()
        out: dict[str, Any] = {
            "status": self.status,
            "lose_reason": self.lose_reason,
            "rover": list(self.rover),
            "heading": self.heading,
            "jaw": self.jaw,
            "caliper": caliper.reading(self.jaw),
            "carrying": self.carrying,
            "moves_left": self.moves_left,
            "budget": self.budget,
            "moves_used": self.moves_used,
            "hull": self.hull,
            "max_hull": self.max_hull,
            "score": self.score,
            "combo": self.combo,
            "best_combo": self.best_combo,
            "part_index": self.part_index,
            "parts_total": len(self.parts),
            "parts_left": len(self.parts) - self.part_index,
            "current_part": None if part is None else {
                "index": self.part_index, "width": part["w"], "tolerance": part["tol"]},
            "queue": [{"index": i, "width": p["w"], "tolerance": p["tol"]}
                      for i, p in enumerate(self.parts) if i >= self.part_index],
            "grip": grip,
            "bin_counts": dict(self.bin_counts),
            "exact_count": self.exact_count,
            "slips": self.slips,
            "spore_hits": self.spore_hits,
            "rejects": self.rejects,
            "finish_bonus": self.finish_bonus,
            "actions": self.actions,
            "stars": self.star_rating() if self.status == WON else 0,
        }
        return out
