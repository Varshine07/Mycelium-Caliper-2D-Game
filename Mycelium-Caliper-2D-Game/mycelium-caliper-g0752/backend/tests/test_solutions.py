"""Replay the solver's proven solutions (from the original Godot project) through the
Python engine. Proves the rules were ported faithfully and that every level is winnable."""
import json
from pathlib import Path

import pytest

from app.engine import GameEngine, WON
from app.levels import LEVELS

SOLUTIONS = json.loads((Path(__file__).parent / "solutions.json").read_text())
DIRS = {0: "up", 1: "down", 2: "left", 3: "right"}
JAW = {4: -10, 5: -1, 6: 1, 7: 10}


def play(level, codes):
    e = GameEngine(level)
    for c in codes:
        if c in DIRS:
            e.try_move(DIRS[c])
        elif c in JAW:
            e.adjust_jaw(JAW[c])
        else:
            e.interact()
    return e


@pytest.mark.parametrize("level", range(len(LEVELS)))
def test_solution_wins_within_budget(level):
    e = play(level, SOLUTIONS[str(level)])
    assert e.status == WON, f"level {level} not won"
    assert e.moves_left > 0
    assert e.hull > 0
    assert e.star_rating() == 3  # the optimal solution earns three stars
    assert e.moves_used == LEVELS[level]["par"]  # solver's par == net moves used
