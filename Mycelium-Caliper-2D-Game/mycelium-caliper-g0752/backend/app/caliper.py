"""Vernier caliper maths.

Every width is a whole number of TENTHS of a millimetre (50 == 5.0 mm). Integer
arithmetic means "is this an exact match?" is never affected by float rounding.

A vernier caliper reads like this:
  * main scale   = the whole millimetres to the left of the vernier's zero line
  * vernier line = which of the 10 vernier lines lines up with a main-scale line
                   (each vernier line is worth 0.1 mm)
  * reading      = main + vernier / 10
"""
from __future__ import annotations

JAW_MIN = 0          # 0.0 mm
JAW_MAX = 120        # 12.0 mm
COARSE_STEP = 10     # 1.0 mm
FINE_STEP = 1        # 0.1 mm
CALIBRATED_JAW = 50  # 5.0 mm
ALLOWED_JAW_STEPS = (-COARSE_STEP, -FINE_STEP, FINE_STEP, COARSE_STEP)


def to_tenths(mm: float) -> int:
    """Convert millimetres (as written in level data) to integer tenths."""
    return round(float(mm) * 10.0)


def fmt_mm(tenths: int) -> str:
    """Format tenths of a millimetre as '5.7'."""
    return f"{tenths / 10:.1f}"


def reading(jaw: int) -> dict:
    """Full vernier reading for a jaw opening given in tenths of a millimetre."""
    if not JAW_MIN <= jaw <= JAW_MAX:
        raise ValueError(f"jaw opening {jaw} outside {JAW_MIN}..{JAW_MAX}")
    main = jaw // 10
    vernier = jaw % 10
    return {
        "jaw_tenths": jaw,
        "jaw_mm": jaw / 10,
        "main_mm": main,
        "vernier_index": vernier,
        # the main-scale tick that lines up with the vernier line
        "aligned_main_tick": main + vernier,
        "display": fmt_mm(jaw),
        "formula": f"{main} mm + {vernier} x 0.1 mm = {fmt_mm(jaw)} mm",
    }


def compare(jaw: int, width: int, tolerance: int) -> dict:
    """Compare jaw opening with a part (all in tenths of a mm).

    quality:
      exact - jaw equals the width exactly (grip refunds moves)
      ok    - within the part's tolerance (grip holds, no refund)
      off   - outside tolerance (grip slips)
    """
    diff = jaw - width
    if diff == 0:
        quality = "exact"
    elif abs(diff) <= tolerance:
        quality = "ok"
    else:
        quality = "off"
    return {
        "quality": quality,
        "diff_tenths": diff,
        "diff_mm": diff / 10,
        "within_tolerance": quality in ("exact", "ok"),
        "exact": quality == "exact",
    }
