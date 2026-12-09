"""Level definitions for Mycelium Caliper (G0752).

MAP LEGEND (15 columns x 9 rows, every row must have the same length)
    #  solid rock (wall)
    .  open hyphae tunnel
    R  vehicle start (also open tunnel)
    I  intake - incoming parts arrive here
    A B C D  sorting bins (each bin accepts one width range)
    S  dormant spore dead-end (DANGER - bumping it bursts the pod)
    K  calibration node - snaps the jaws to 5.0 mm when driven over (not while carrying)

FIELDS
    bins    letter -> [smallest width, largest width] in mm (inclusive)
    parts   [[width_mm, tolerance_mm], ...] in arrival order
    refund  moves given back for an EXACT jaw match
    hull    how many spore hits the vehicle can take
    budget  total moves allowed (strict)
    par     best known number of net moves (used for the star rating)

The `par` and `budget` numbers were produced by a breadth-first solver and every
level is proven winnable (see tests/test_solutions.py).
"""
from __future__ import annotations

from typing import Any

BINS_3 = {"A": [0.0, 3.9], "B": [4.0, 7.9], "C": [8.0, 12.0]}
BINS_4 = {"A": [0.0, 2.9], "B": [3.0, 5.9], "C": [6.0, 8.9], "D": [9.0, 12.0]}

LEVELS: list[dict[str, Any]] = [
    {
        "name": "Spore Nursery",
        "hint": "Drive to the intake (I), set the jaws to the part's width, grip it, then carry it to the right bin.",
        "map": [
            "###############",
            "#####A.S.C#####",
            "#####.###.#####",
            "#####.#S#.#####",
            "#S..R..I.....S#",
            "###.###.###.###",
            "###.###.###.###",
            "###K.S.B...S###",
            "###############",
        ],
        "bins": BINS_3,
        "parts": [[4.0, 0.5], [7.2, 0.5], [2.0, 0.5], [8.4, 0.5]],
        "start_jaw": 5.0,
        "refund": 3,
        "hull": 3,
        "budget": 70,
        "par": 43,
    },
    {
        "name": "Hyphae Crossing",
        "hint": "Sleeping spore pods plug some tunnels. Plan your route - every move counts.",
        "map": [
            "###############",
            "#######S#######",
            "##A......S..B##",
            "##.####.####.##",
            "#S....RI.....S#",
            "##.####.####.##",
            "##...S......C##",
            "#######S#######",
            "###############",
        ],
        "bins": BINS_3,
        "parts": [[6.3, 0.4], [3.0, 0.4], [9.1, 0.4], [5.8, 0.4]],
        "start_jaw": 5.0,
        "refund": 3,
        "hull": 3,
        "budget": 95,
        "par": 62,
    },
    {
        "name": "Glowcap Cavern",
        "hint": "Four bins now. The calibration node (K) snaps the jaws to 5.0 mm - handy, but it also resets your setting!",
        "map": [
            "###############",
            "#######S#######",
            "###A.S.....B###",
            "###.###SK##.###",
            "#S.....IR....S#",
            "###.###S###.###",
            "###D.....S.C###",
            "#######S#######",
            "###############",
        ],
        "bins": BINS_4,
        "parts": [[7.4, 0.3], [2.8, 0.3], [10.2, 0.3], [4.5, 0.3], [6.1, 0.3]],
        "start_jaw": 5.0,
        "refund": 2,
        "hull": 3,
        "budget": 110,
        "par": 79,
    },
    {
        "name": "Dormant Labyrinth",
        "hint": "Narrow tunnels and sleeping spores. Exact matches refund moves - find the cheap ones.",
        "map": [
            "###############",
            "#S#D..#K..C...#",
            "#S#.#S#.#####.#",
            "#.......#.....#",
            "#S#.###.#.#####",
            "#.#A#.RI#.....#",
            "#.#.#.#.#.#B#.#",
            "#...#.......#S#",
            "###############",
        ],
        "bins": BINS_4,
        "parts": [[3.7, 0.3], [8.2, 0.3], [5.9, 0.3], [11.0, 0.3], [1.5, 0.3]],
        "start_jaw": 5.0,
        "refund": 2,
        "hull": 3,
        "budget": 120,
        "par": 90,
    },
    {
        "name": "Pulse Veins",
        "hint": "Tolerances shrink to 0.2 mm and the hull can only take two spore hits.",
        "map": [
            "###############",
            "#S........#...#",
            "###.#.#.#.#.#.#",
            "#..S#...#.S.#.#",
            "#.#.#.#######.#",
            "#.#..S#IRK#B..#",
            "#.#.###.###.###",
            "#.S.CK...D...A#",
            "###############",
        ],
        "bins": BINS_4,
        "parts": [[4.6, 0.2], [9.8, 0.2], [2.3, 0.2], [7.7, 0.2], [5.1, 0.2], [11.4, 0.2]],
        "start_jaw": 5.0,
        "refund": 2,
        "hull": 2,
        "budget": 130,
        "par": 103,
    },
    {
        "name": "Mycelium Heart",
        "hint": "The final grove. Some parts allow zero tolerance - only an exact match will grip!",
        "map": [
            "###############",
            "#S..D.#K..S..S#",
            "#####.#K#C#S#.#",
            "#S.S#...#.#...#",
            "#.#####.#.###S#",
            "#.#...RI#..S..#",
            "#.#.###.#####.#",
            "#....A#...B...#",
            "###############",
        ],
        "bins": BINS_4,
        "parts": [[6.7, 0.1], [2.4, 0.0], [10.3, 0.1], [4.8, 0.1], [8.6, 0.0], [1.9, 0.1]],
        "start_jaw": 5.0,
        "refund": 2,
        "hull": 2,
        "budget": 128,
        "par": 106,
    },
]


def level_count() -> int:
    return len(LEVELS)


def get_level(index: int) -> dict[str, Any]:
    if not 0 <= index < len(LEVELS):
        raise IndexError(index)
    return LEVELS[index]
