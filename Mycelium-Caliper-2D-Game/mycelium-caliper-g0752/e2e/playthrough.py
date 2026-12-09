"""End-to-end check: real browser (headless Chromium) + real backend.

Start the backend (port 8000) and a static server for frontend/ (port 5173) first, then:
    pip install playwright && playwright install chromium
    python e2e/playthrough.py [shots_dir]
Replays the solver's optimal solution for levels 1 and 2 with real key presses, checks the
level is won and the next level unlocks, and exercises the backend-offline error dialog.
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SOL = json.loads((ROOT / "backend/tests/solutions.json").read_text())
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "e2e" / "shots"
SHOTS.mkdir(parents=True, exist_ok=True)
URL = "http://localhost:5173/"
KEYS = {0: "ArrowUp", 1: "ArrowDown", 2: "ArrowLeft", 3: "ArrowRight",
        4: "KeyQ", 5: "KeyZ", 6: "KeyX", 7: "KeyE", 8: "Space", 9: "Space"}

problems = []


def scene_js(expr):
    return f"(() => {{ const g = window.__game; const s = g.scene.getScene('Game'); return {expr}; }})()"


def wait_idle(page, timeout=8000):
    page.wait_for_function(scene_js("!!s.hud && !s.busy && s.queue.length === 0"), timeout=timeout)


def play(page, level_idx, shot_prefix):
    page.wait_for_function(scene_js("!!s.state && !!s.hud"), timeout=10000)
    page.wait_for_timeout(500)
    page.screenshot(path=str(SHOTS / f"{shot_prefix}_start.png"))
    shot_carry = shot_spore = False
    for i, code in enumerate(SOL[str(level_idx)]):
        page.keyboard.press(KEYS[code])
        wait_idle(page)
        page.wait_for_timeout(35)
        carrying = page.evaluate(scene_js("s.state.carrying"))
        if carrying and not shot_carry and i > 12:
            shot_carry = True
            page.wait_for_timeout(250)
            page.screenshot(path=str(SHOTS / f"{shot_prefix}_carrying.png"))
    page.wait_for_function(scene_js("!!s.overlay && s.overlay.kind === 'win'"), timeout=8000)
    page.wait_for_timeout(900)
    page.screenshot(path=str(SHOTS / f"{shot_prefix}_win.png"))
    return page.evaluate(scene_js("({status: s.state.status, stars: s.state.stars, score: s.state.score, moves_left: s.state.moves_left})"))


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.on("console", lambda m: problems.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
    page.on("requestfailed", lambda r: problems.append(f"requestfailed: {r.url} {r.failure}"))

    # ---- menu + level 1 ----
    page.goto(URL)
    page.wait_for_function("window.__game && window.__game.scene.isActive('Menu')", timeout=10000)
    page.wait_for_function("(() => { const m = window.__game.scene.getScene('Menu'); return m.playBtn && m.playBtn.enabled; })()", timeout=10000)
    page.wait_for_timeout(600)
    page.screenshot(path=str(SHOTS / "01_menu.png"))
    renderer = page.evaluate("window.__game.config.renderType")  # 1 = CANVAS, 2 = WEBGL
    print("renderer type:", renderer, "(1 = CANVAS)")
    assert renderer == 1, "must be the Canvas 2D renderer"

    page.keyboard.press("Enter")
    page.wait_for_function("window.__game.scene.isActive('Game')", timeout=5000)
    r1 = play(page, 0, "02_level1")
    print("level 1 result:", r1)
    assert r1["status"] == "won" and r1["stars"] == 3

    # ---- next level (progression unlocked server-side) ----
    page.keyboard.press("Enter")  # NEXT LEVEL
    page.wait_for_function(scene_js("s.layout && s.layout.index === 1 && !!s.hud"), timeout=8000)
    r2 = play(page, 1, "03_level2")
    print("level 2 result:", r2)
    assert r2["status"] == "won"

    # ---- level select shows stars / unlocks ----
    page.evaluate("window.__game.scene.getScene('Game').scene.start('Levels')")
    page.wait_for_timeout(1200)
    page.screenshot(path=str(SHOTS / "04_levels.png"))

    # ---- lose path: bump a spore pod until hull/moves run out ----
    page.evaluate("window.__game.scene.getScene('Levels').scene.start('Game', {level: 0})")
    page.wait_for_function(scene_js("!!s.state && !!s.hud"), timeout=8000)
    for key in ["ArrowLeft"] * 3 + ["ArrowLeft"] * 3:
        page.keyboard.press(key); wait_idle(page); page.wait_for_timeout(60)
    page.wait_for_timeout(300)
    page.screenshot(path=str(SHOTS / "05_spore_hit.png"))
    page.wait_for_function(scene_js("!!s.overlay && s.overlay.kind === 'lose'"), timeout=8000)
    page.wait_for_timeout(600)
    page.screenshot(path=str(SHOTS / "05b_lose.png"))
    print("lose overlay shown after hull reached 0")
    print("after spore bumps: hull", page.evaluate(scene_js("s.state.hull")), "moves", page.evaluate(scene_js("s.state.moves_left")))
    # HowTo
    page.evaluate("window.__game.scene.getScene('Game').scene.start('HowTo')"); page.wait_for_timeout(500)
    page.screenshot(path=str(SHOTS / "06_howto.png"))

    # ---- backend offline -> error dialog with retry ----
    page2 = browser.new_page(viewport={"width": 1280, "height": 800})
    page2.goto(URL + "?api=http://localhost:9")
    page2.wait_for_selector("#net-error:not(.hidden)", timeout=10000)
    msg = page2.inner_text("#net-error-msg")
    print("offline dialog:", msg)
    assert "Cannot reach" in msg
    page2.screenshot(path=str(SHOTS / "07_offline.png"))
    page2.click("#net-dismiss")
    page2.wait_for_timeout(500)
    page2.screenshot(path=str(SHOTS / "08_offline_menu.png"))
    browser.close()

print("\nconsole/page problems:", problems or "none")
sys.exit(1 if problems else 0)
