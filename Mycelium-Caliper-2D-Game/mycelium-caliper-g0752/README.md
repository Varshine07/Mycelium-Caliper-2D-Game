# Mycelium Caliper (G0752)

A 2D browser puzzle game set in subterranean fungal groves. You drive a small vehicle through glowing
hyphae tunnels, dial a **vernier caliper** to the exact width of each incoming part, and sort the parts
into the right bins before your **strict move budget** runs out. Only an **exact** width match refunds
moves, and you must avoid the **dormant spore dead-ends**.

* **Frontend** – HTML + CSS + JavaScript with **Phaser 3** (Canvas 2D renderer only – no WebGL, no 3D). All art is
  drawn procedurally in code and all sound is synthesised, so there are no image/audio files to load.
* **Backend** – Python + **FastAPI**. The server is authoritative: it validates every move, computes the vernier
  reading, does the exact-width tolerance matching, sorts parts, enforces the move budget / refunds / collisions
  and tracks level progression. The browser only sends *intents* and draws what the server answers.
* The two apps are completely separate and talk over **HTTP REST + JSON** (CORS configured).

```
mycelium-caliper-g0752/
├── backend/                 FastAPI game server
│   ├── app/
│   │   ├── main.py          app, CORS, routers
│   │   ├── routes.py        REST endpoints
│   │   ├── engine.py        THE RULEBOOK (movement, grip, refund, sorting, budget, win/lose)
│   │   ├── caliper.py       vernier reading + tolerance comparison (integer tenths of a mm)
│   │   ├── levels.py        the 6 levels
│   │   ├── store.py         in-memory sessions + JSON-persisted player progress
│   │   ├── schemas.py       request/response models (drive the /docs page)
│   │   ├── errors.py        uniform {"error": {code, message}} responses
│   │   └── config.py        env-var configuration (CORS, data dir, TTL)
│   ├── tests/               45 pytest tests (rules, API, CORS, replay of proven solutions)
│   ├── data/                progress.json is written here at runtime
│   └── requirements.txt
├── frontend/                Phaser game (static files)
│   ├── index.html
│   ├── css/style.css
│   ├── lib/phaser.min.js    Phaser 3.90 (vendored, MIT)
│   └── js/                  config, api client, audio, ui/ (art, caliper, hud ...), scenes/
├── e2e/playthrough.py       real-browser test: plays levels through the real backend
└── .vscode/tasks.json       "Run both" task
```

## Requirements

* Python 3.10+ (developed on 3.13)
* A modern browser (Chrome, Edge, Firefox, Safari)
* Nothing else for the frontend – Phaser is included in `frontend/lib/`

## Setup & run (two independent terminals)

**Terminal 1 – backend** (http://localhost:8000)

```bash
cd backend
python -m venv .venv
# Windows:  .venv\Scripts\activate        macOS/Linux:  source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

**Terminal 2 – frontend** (http://localhost:5173)

```bash
cd frontend
python -m http.server 5173
```

Open **http://localhost:5173** and press PLAY. (In VS Code: *Terminal → Run Task → "Run both"*, or use the
Live Server extension on `frontend/index.html` – any `localhost` / `127.0.0.1` port is allowed by CORS.)

Interactive API docs: **http://localhost:8000/docs** (Swagger) · http://localhost:8000/redoc

Pointing the frontend at a different backend: `http://localhost:5173/?api=http://localhost:9000`
(or set `window.MYCELIUM_API_BASE` before `js/config.js`). Open the game through `http://`, not `file://`.

## How to play

1. Drive to the **intake (I)**. Every step costs **1 move**.
2. Set the jaws to the part's **required width**: `Q/E` = ∓1.0 mm, `Z/X` = ∓0.1 mm. Each click costs **1 move**.
   The vernier shows the reading: *main scale mm + the vernier line that lines up × 0.1 mm*.
3. **Grip** (`SPACE`, 1 move). Inside the part's tolerance the grip holds; an **exact** match **refunds moves**
   (and scores bonus + combo). Outside tolerance the part slips.
4. Carry it to the bin whose width range contains it and press `SPACE`. A wrong bin costs 2 moves.
5. **Never bump a dormant spore pod (S)**: −3 moves and −1 hull. Rock walls just block you (free).
6. Calibration nodes (**K**) snap the jaws to 5.0 mm (jaws are locked while carrying).

Win by sorting every part; lose when moves **or** hull reach zero. 1–3 stars compare your moves with par.

| Action | Keys |
|---|---|
| Drive | Arrows / WASD (or the on-screen D-pad) |
| Jaws ∓1.0 / ∓0.1 mm | Q / E · Z / X |
| Grip / drop | SPACE or ENTER |
| Restart · Pause · Mute | R · ESC · M |

Levels unlock one after another (enforced by the server). Progress, stars and best scores are stored by the
backend per anonymous player id (kept in the browser's localStorage) in `backend/data/progress.json`.

## Game rules (implemented in `backend/app/engine.py`)

| Rule | Value |
|---|---|
| Drive one tile | −1 move; rock = blocked, free |
| Spore pod collision | −3 moves, −1 hull, vehicle stays put |
| Jaw click (±1.0 / ±0.1 mm) | −1 move; clamped to 0.0–12.0 mm; no cost at the limit |
| Grip attempt | −1 move (always) |
| Exact grip refund | + level refund (3 on levels 1–2, otherwise 2) – **only** on exact match |
| Grip within tolerance | holds, no refund, combo resets |
| Wrong bin | −2 moves, part stays in claw |
| Sort | +100, +150 exact bonus, +50 per extra combo step; finish bonus 10/move left + 100/hull left |

All widths are integers in **tenths of a millimetre**, so "exact match" is never a floating-point question.

## REST API

Base URL `http://localhost:8000`. JSON in/out. Full schemas at `/docs`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | liveness + number of levels |
| GET | `/api/levels?player_id=…` | all levels with unlock state, stars, best score |
| GET | `/api/levels/{index}` | static layout (map, bins, budget, par…) |
| GET | `/api/caliper/measure?jaw=57&width=57&tolerance=2` | vernier reading (+ optional comparison with a part) |
| POST | `/api/games` `{level, player_id}` | start a game → `{game_id, level, state}` (403 if level locked) |
| GET | `/api/games/{id}` | current state |
| POST | `/api/games/{id}/move` `{direction: up\|down\|left\|right}` | drive one tile |
| POST | `/api/games/{id}/jaw` `{delta: -10\|-1\|1\|10}` | adjust jaws (tenths of mm) |
| POST | `/api/games/{id}/interact` | grip at the intake / drop in a bin |
| POST | `/api/games/{id}/restart` | reset the same game |
| GET / DELETE | `/api/progress/{player_id}` | read / reset progress |

Action endpoints return `{ "events": [...], "state": {...}, "progress": null | {...}, "new_best": bool }`.
`events` describe what happened (`moved`, `blocked`, `spore_hit`, `jaw`, `grip_exact`, `grip_ok`, `grip_slip`,
`sorted`, `rejected`, `calibrated`, `win`, `lose`, …) and drive the animations. `progress` is filled on the
action that wins a level.

```bash
curl -X POST localhost:8000/api/games -H 'Content-Type: application/json' \
     -d '{"level":0,"player_id":"demo_player_01"}'
curl -X POST localhost:8000/api/games/<game_id>/move -H 'Content-Type: application/json' -d '{"direction":"right"}'
curl "localhost:8000/api/caliper/measure?jaw=57&width=57&tolerance=0"
```

**Errors** always look like `{"error": {"code": "...", "message": "..."}}`:
`validation_error` (422), `bad_player_id` (422), `no_such_level` / `no_such_game` (404),
`level_locked` (403), `game_over` (409).

**Frontend error/loading handling:** a spinner appears if a call takes > 250 ms; network failures and 5xx show a
dialog with *Retry* / *Dismiss* (and the command to start the backend). A retried action first re-reads the game
so a move whose reply was lost is never applied twice. If a session expires the level restarts cleanly.

## Configuration (backend environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `CORS_ORIGINS` | localhost/127.0.0.1 on 5173, 5500, 3000, 8080 | comma-separated allowed origins |
| `CORS_ORIGIN_REGEX` | any `localhost` / `127.0.0.1` port | extra allowed-origin regex |
| `MYCELIUM_DATA_DIR` | `backend/data` | where `progress.json` is stored |
| `SESSION_TTL_SECONDS` | 7200 | idle game sessions expire |
| `MAX_SESSIONS` | 2000 | oldest idle sessions are evicted beyond this |

## Tests

```bash
cd backend && python -m pytest -q          # 45 tests
```

Covers the rules (walls, spores, budget, exact-only refunds, zero-tolerance parts, calibration), the vernier
maths, API validation/errors, progression, CORS preflight, and **replays an optimal solution for every level**
through the engine (each must win with 3 stars).

Browser integration test (needs both servers running and `pip install playwright && playwright install chromium`):

```bash
python e2e/playthrough.py
```

It opens the game in headless Chromium, confirms the Canvas renderer, plays levels 1–2 with real key presses
against the real backend, checks the next level unlocks, the lose screen, and the backend-offline dialog, and
fails on any console error.

## Adding a level

Edit `backend/app/levels.py` (ASCII map: `#` rock, `.` tunnel, `R` start, `I` intake, `A–D` bins, `S` spore pod,
`K` calibration node; 15×9 tiles). Make sure it is winnable, then restart the backend.

## Credits

Phaser 3 © Photon Storm, MIT licence (`frontend/lib/PHASER-LICENSE.md`). Everything else is original.
