"""HTTP-level tests (validation, errors, progression, CORS)."""
import json
from pathlib import Path

SOL = json.loads((Path(__file__).parent / "solutions.json").read_text())
DIRS = {0: "up", 1: "down", 2: "left", 3: "right"}
JAW = {4: -10, 5: -1, 6: 1, 7: 10}


def start(client, pid, level=0):
    r = client.post("/api/games", json={"level": level, "player_id": pid})
    assert r.status_code == 200, r.text
    return r.json()


def act(client, gid, code):
    if code in DIRS:
        return client.post(f"/api/games/{gid}/move", json={"direction": DIRS[code]})
    if code in JAW:
        return client.post(f"/api/games/{gid}/jaw", json={"delta": JAW[code]})
    return client.post(f"/api/games/{gid}/interact")


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_levels_listing_locks(client, pid):
    lv = client.get("/api/levels", params={"player_id": pid}).json()["levels"]
    assert len(lv) == 6 and lv[0]["unlocked"] and not lv[1]["unlocked"]


def test_level_layout(client):
    r = client.get("/api/levels/2").json()
    assert r["width"] == 15 and r["height"] == 9 and "R" not in "".join(r["map"])
    assert set(r["bins"]) == {"A", "B", "C", "D"}
    assert client.get("/api/levels/99").status_code == 404


def test_new_game_and_state(client, pid):
    g = start(client, pid)
    assert g["state"]["moves_left"] == 70 and g["state"]["caliper"]["display"] == "5.0"
    s = client.get(f"/api/games/{g['game_id']}").json()["state"]
    assert s["rover"] == g["level"]["start"]


def test_locked_level_refused(client, pid):
    r = client.post("/api/games", json={"level": 3, "player_id": pid})
    assert r.status_code == 403 and r.json()["error"]["code"] == "level_locked"


def test_validation_errors_have_envelope(client, pid):
    g = start(client, pid)
    r = client.post(f"/api/games/{g['game_id']}/move", json={"direction": "sideways"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"
    r = client.post(f"/api/games/{g['game_id']}/jaw", json={"delta": 5})
    assert r.status_code == 422
    r = client.post("/api/games", json={"level": 0, "player_id": "x"})
    assert r.status_code == 422


def test_unknown_game(client):
    r = client.post("/api/games/nope/move", json={"direction": "up"})
    assert r.status_code == 404 and r.json()["error"]["code"] == "no_such_game"


def test_server_validates_walls(client, pid):
    g = start(client, pid)
    r = client.post(f"/api/games/{g['game_id']}/move", json={"direction": "up"}).json()
    assert r["events"][0]["type"] == "blocked" and r["state"]["moves_left"] == 70


def test_measure_endpoint(client):
    r = client.get("/api/caliper/measure", params={"jaw": 73, "width": 73, "tolerance": 0}).json()
    assert r["reading"]["vernier_index"] == 3 and r["comparison"]["exact"]
    assert client.get("/api/caliper/measure", params={"jaw": 500}).status_code == 422


def test_full_level_flow_unlocks_next_and_persists(client, pid):
    g = start(client, pid, 0)
    gid = g["game_id"]
    last = None
    for c in SOL["0"]:
        r = act(client, gid, c)
        assert r.status_code == 200, r.text
        last = r.json()
    assert last["state"]["status"] == "won" and last["state"]["stars"] == 3
    assert last["progress"]["unlocked"] == 2 and last["new_best"] is True
    # actions after the win are refused
    assert act(client, gid, 3).status_code == 409
    lv = client.get("/api/levels", params={"player_id": pid}).json()["levels"]
    assert lv[1]["unlocked"] and lv[0]["stars"] == 3
    assert start(client, pid, 1)["level"]["index"] == 1
    # win is recorded once
    again = client.get(f"/api/progress/{pid}").json()
    assert again["levels"]["0"]["wins"] == 1


def test_lose_on_budget(client, pid):
    g = start(client, pid)
    gid = g["game_id"]
    for i in range(80):
        r = client.post(f"/api/games/{gid}/move", json={"direction": "right" if i % 2 == 0 else "left"})
        if r.status_code == 409:
            break
    s = client.get(f"/api/games/{gid}").json()["state"]
    assert s["status"] == "lost" and s["lose_reason"] == "moves" and s["moves_left"] == 0


def test_restart(client, pid):
    g = start(client, pid)
    gid = g["game_id"]
    client.post(f"/api/games/{gid}/move", json={"direction": "right"})
    r = client.post(f"/api/games/{gid}/restart").json()
    assert r["state"]["moves_left"] == 70 and r["state"]["rover"] == r["level"]["start"]


def test_reset_progress(client, pid):
    assert client.delete(f"/api/progress/{pid}").json()["unlocked"] == 1


def test_cors_preflight_and_headers(client):
    h = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
         "Access-Control-Request-Headers": "content-type"}
    r = client.options("/api/games", headers=h)
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "POST" in r.headers["access-control-allow-methods"]
    # any localhost port is allowed (VS Code Live Server etc.)
    r = client.get("/api/health", headers={"Origin": "http://127.0.0.1:5599"})
    assert r.headers["access-control-allow-origin"] == "http://127.0.0.1:5599"
    # foreign origins are not
    r = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in r.headers
