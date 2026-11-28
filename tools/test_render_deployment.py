"""Offline deployment smoke check against a clean copy of Git-tracked runtime files.

Run with .venv/bin/python tools/test_render_deployment.py. No provider requests or local .env.
"""
from __future__ import annotations

from contextlib import contextmanager
import json
import os
from pathlib import Path
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def running_server(root: Path):
    # No inherited provider credentials, model overrides or local .env.
    env = {k: os.environ[k] for k in ("PATH", "HOME", "SYSTEMROOT", "TMPDIR") if k in os.environ}
    env.update(HOST="0.0.0.0", PORT="0", PYTHONUNBUFFERED="1", PYTHONDONTWRITEBYTECODE="1")
    process = subprocess.Popen([sys.executable, "-u", "server.py"], cwd=root, env=env,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    lines = queue.Queue()

    def read_output():
        for line in process.stdout:
            lines.put(line)

    reader = threading.Thread(target=read_output, daemon=True)
    reader.start()
    output = []
    try:
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            try:
                line = lines.get(timeout=0.2)
            except queue.Empty:
                if process.poll() is not None:
                    break
                continue
            output.append(line)
            match = re.search(r"http://0\.0\.0\.0:(\d+)", line)
            if match:
                yield f"http://127.0.0.1:{match[1]}"
                return
        raise AssertionError("Server failed to start with Render-style HOST/PORT:\n" + "".join(output))
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
        reader.join(timeout=2)
        process.stdout.close()


class RenderDeploymentTest(unittest.TestCase):
    def test_clean_deployment(self):
        tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        def request(base, path, body=None):
            req = urllib.request.Request(base + path,
                                         data=None if body is None else json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json"})
            with opener.open(req, timeout=15) as response:
                return response.read()

        def api(base, path, body=None):
            return json.loads(request(base, path, body))

        with tempfile.TemporaryDirectory(prefix="rapport-render-") as tmp:
            deploy = Path(tmp)
            for name in tracked:
                path = Path(name)
                if name != "server.py" and (not name or path.parts[0] not in ("engine", "static", "data")):
                    continue
                if name.startswith(("data/sessions/", "data/reports/", "data/cache/")):
                    self.fail(f"Private runtime data is tracked: {name}")
                target = deploy / path
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / path, target)
            self.assertFalse((deploy / ".env").exists())

            with running_server(deploy) as base:
                status = api(base, "/api/status")
                self.assertTrue(status["mock_mode"])
                self.assertFalse(status["voice_ready"])
                self.assertFalse(status["own_voice_ready"])
                for path in ("/", "/style.css", "/app.js", "/lift3d.js", "/voice_nav.js"):
                    self.assertGreater(len(request(base, path)), 100, path)
                for path in ("/.env", "/data/rubric.json"):
                    with self.assertRaises(urllib.error.HTTPError) as error:
                        request(base, path)
                    self.assertEqual(error.exception.code, 404)
                    error.exception.close()
                self.assertTrue(api(base, "/api/characters")["characters"])
                self.assertTrue(api(base, "/api/rubric")["criteria"])
                self.assertTrue(api(base, "/api/report/sample", {})["is_sample"])
                profile = api(base, "/api/sample-profile")
                started = api(base, "/api/session/start", {"profile": profile, "channel": "text"})
                sid = started["session_id"]
                api(base, f"/api/session/{sid}/text", {"text": "What do you enjoy about your work?"})
                ended = api(base, f"/api/session/{sid}/end", {})
                self.assertTrue(ended["transcript"])
                report = api(base, f"/api/report/{sid}", {})
                self.assertIsInstance(report["receipts"], dict)
                self.assertTrue((deploy / "data" / "sessions" / f"{sid}.json").is_file())

            # Completed sessions load from disk when files remain (not a promise of free Render persistence).
            with running_server(deploy) as base:
                saved = api(base, "/api/sessions")["sessions"]
                self.assertIn(sid, [entry["id"] for entry in saved])
                self.assertIsInstance(api(base, f"/api/report/{sid}", {})["receipts"], dict)


if __name__ == "__main__":
    unittest.main(verbosity=2)
