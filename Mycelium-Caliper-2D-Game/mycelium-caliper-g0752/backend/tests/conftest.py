import os
import sys
import tempfile
from pathlib import Path

# isolate progress file + make `app` importable when running `pytest` from backend/
os.environ["MYCELIUM_DATA_DIR"] = tempfile.mkdtemp(prefix="mycelium-test-")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client():
    from app.main import app
    return TestClient(app)


@pytest.fixture()
def pid(request):
    return ("player_" + request.node.name)[:60].replace("[", "_").replace("]", "_").replace("-", "_")
