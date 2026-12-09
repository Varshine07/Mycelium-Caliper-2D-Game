"""Rule tests against the pure engine."""
import pytest

from app import caliper
from app.engine import GameEngine, RuleError, PLAYING, WON, LOST


def at(level, pos):
    e = GameEngine(level)
    e.rover = pos
    return e


# ---------------------------------------------------------------- caliper
def test_vernier_reading():
    r = caliper.reading(57)
    assert (r["main_mm"], r["vernier_index"], r["aligned_main_tick"], r["display"]) == (5, 7, 12, "5.7")
    assert caliper.reading(0)["display"] == "0.0"
    assert caliper.reading(120)["display"] == "12.0"
    with pytest.raises(ValueError):
        caliper.reading(121)


def test_compare_exact_ok_off():
    assert caliper.compare(72, 72, 5)["quality"] == "exact"
    assert caliper.compare(75, 72, 5)["quality"] == "ok"
    assert caliper.compare(69, 72, 2)["quality"] == "off"
    assert caliper.compare(71, 72, 0)["quality"] == "off"  # zero tolerance: only exact


# ---------------------------------------------------------------- movement
def test_wall_bump_is_free_and_blocks():
    e = GameEngine(0)  # rover at (4,4); up is rock
    ev = e.try_move("up")
    assert ev[0]["type"] == "blocked"
    assert e.moves_left == e.budget and e.rover == (4, 4)


def test_move_costs_one():
    e = GameEngine(0)
    e.try_move("right")
    assert e.rover == (5, 4) and e.moves_left == e.budget - 1


def test_spore_collision_rules():
    e = GameEngine(0)
    e.rover = (3, 4)
    e.combo = 2
    e.try_move("left")  # (2,4) is open tunnel, (1,4) is a spore pod
    assert e.rover == (2, 4)
    ev = e.try_move("left")
    assert ev[0]["type"] == "spore_hit"
    assert e.rover == (2, 4)  # stays put
    assert e.hull == 2 and e.combo == 0
    assert e.moves_left == e.budget - 1 - 3  # one step + burst cost 3


def test_spore_kills_when_hull_zero():
    e = GameEngine(4)  # hull 2
    e.rover = (2, 1)
    for _ in range(2):
        e.rover = (2, 1)
        e.try_move("left")  # (1,1) is S
    assert e.status == LOST and e.lose_reason == "hull"


def test_calibration_node_snaps_jaw_when_free_handed():
    e = GameEngine(0)
    e.jaw = 90
    e.rover = (3, 6)
    e.try_move("down")  # (3,7) = K
    assert e.jaw == 50


def test_calibration_node_ignored_while_carrying():
    e = GameEngine(0)
    e.jaw = 90
    e.carrying = True
    e.rover = (3, 6)
    e.try_move("down")
    assert e.jaw == 90


# ---------------------------------------------------------------- jaws
def test_jaw_steps_cost_one_and_clamp():
    e = GameEngine(0)
    e.adjust_jaw(10)
    assert e.jaw == 60 and e.moves_left == e.budget - 1
    e.jaw = 120
    ev = e.adjust_jaw(1)
    assert ev[0]["type"] == "jaw_limit" and e.moves_left == e.budget - 1  # no cost at limit


def test_jaw_step_validated():
    with pytest.raises(RuleError):
        GameEngine(0).adjust_jaw(5)


def test_jaw_locked_while_carrying():
    e = GameEngine(0)
    e.carrying = True
    assert e.adjust_jaw(1)[0]["type"] == "jaw_locked"
    assert e.jaw == 50


# ---------------------------------------------------------------- grip / refund
def test_exact_grip_refunds_only_on_exact():
    e = at(0, (7, 4))  # intake; part 0 = 4.0 +-0.5
    e.jaw = 40
    ev = e.interact()
    assert ev[0]["type"] == "grip_exact" and e.carrying
    assert e.moves_left == e.budget - 1 + 3  # grip costs 1, refund 3


def test_in_tolerance_grip_no_refund():
    e = at(0, (7, 4))
    e.jaw = 43
    ev = e.interact()
    assert ev[0]["type"] == "grip_ok" and e.carrying
    assert e.moves_left == e.budget - 1


def test_slip_costs_move_no_carry_no_refund():
    e = at(0, (7, 4))
    e.jaw = 50
    ev = e.interact()
    assert ev[0]["type"] == "grip_slip" and not e.carrying
    assert e.moves_left == e.budget - 1 and e.slips == 1


def test_zero_tolerance_only_exact_grips():
    e = at(5, (7, 5))
    e.part_index = 1  # 2.4 mm, tol 0.0
    e.jaw = 25
    assert e.interact()[0]["type"] == "grip_slip"
    e.jaw = 24
    assert e.interact()[0]["type"] == "grip_exact"


# ---------------------------------------------------------------- sorting
def test_sort_correct_bin_scores_free():
    e = at(0, (7, 7))  # bin B
    e.carrying = True
    e.carry_bonus = 0
    e.part_index = 0  # 4.0 -> B
    before = e.moves_left
    ev = e.interact()
    assert ev[0]["type"] == "sorted" and e.part_index == 1 and e.score == 100
    assert e.moves_left == before and not e.carrying


def test_exact_sort_bonus_and_combo():
    e = at(0, (7, 4))
    e.jaw = 40
    e.interact()
    assert e.carry_bonus == 150 and e.combo == 1


def test_wrong_bin_costs_two_and_keeps_part():
    e = at(0, (5, 1))  # bin A
    e.carrying = True
    e.part_index = 0  # 4.0 belongs in B
    before = e.moves_left
    ev = e.interact()
    assert ev[0]["type"] == "rejected" and ev[0]["correct"] == "B"
    assert e.moves_left == before - 2 and e.carrying and e.part_index == 0 and e.rejects == 1


def test_bin_ranges_inclusive():
    e = GameEngine(0)
    assert e.bin_for_width(39) == "A" and e.bin_for_width(40) == "B"
    assert e.bin_for_width(79) == "B" and e.bin_for_width(80) == "C" and e.bin_for_width(120) == "C"


def test_nothing_here_and_hands_full_and_no_part():
    e = GameEngine(0)
    assert e.interact()[0]["type"] == "nothing_here"
    e.rover = e.intake
    e.carrying = True
    assert e.interact()[0]["type"] == "hands_full"
    e.rover = (7, 7)
    e.carrying = False
    assert e.interact()[0]["type"] == "no_part"


# ---------------------------------------------------------------- budget
def test_strict_budget_loses_at_zero():
    e = GameEngine(0)
    e.moves_left = 1
    e.try_move("right")
    assert e.status == LOST and e.lose_reason == "moves" and e.moves_left == 0


def test_exact_refund_can_save_the_last_move():
    e = at(0, (7, 4))
    e.moves_left = 1
    e.jaw = 40
    e.interact()
    assert e.status == PLAYING and e.moves_left == 3


def test_no_refund_on_ok_grip_at_last_move_loses():
    e = at(0, (7, 4))
    e.moves_left = 1
    e.jaw = 42
    e.interact()
    assert e.status == LOST


def test_actions_refused_after_game_over():
    e = GameEngine(0)
    e.moves_left = 1
    e.try_move("right")
    for fn in (lambda: e.try_move("left"), lambda: e.adjust_jaw(1), e.interact):
        with pytest.raises(RuleError) as ei:
            fn()
        assert ei.value.code == "game_over"


# ---------------------------------------------------------------- stars
def test_star_rating_monotonic():
    e = GameEngine(0)
    e.moves_left = e.budget - e.level["par"]
    assert e.star_rating() == 3
    e.moves_left = 5
    assert e.star_rating() == 1
