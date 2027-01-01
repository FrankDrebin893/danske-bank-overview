import json
import os
import shutil
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from danske_bank_overview.server import make_handler
from danske_bank_overview.service import Workspace, default_workspace_dir

from .helpers import HEADER_LINE, line, write_statement

ROOT = Path(__file__).resolve().parent.parent
SETTINGS = {
    "savings_target": 4000,
    "rules": [{"bank_category": "Løn og pension", "bank_subcategory": "Løn", "kind": "salary"}],
}


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.root / "data").mkdir()
        (self.root / "config").mkdir()
        shutil.copytree(ROOT / "web", self.root / "web")
        write_statement(
            self.root / "data" / "BankStatement-test.csv",
            [
                line("30.01.2026", "Lønoverførsel", "22.500,00", "22.500,00", category="Løn og pension", subcategory="Løn"),
                line("02.02.2026", "Rema 1000 )))) 12345", "-500,00", "22.000,00"),
                line("03.02.2026", "Ukendt butik", "-300,00", "21.700,00", category="Øvrige udgifter", subcategory="Andet"),
                line("04.02.2026", "Kiosk Hjørnet 11111", "-40,00", "21.660,00", category="Øvrige udgifter", subcategory="Andet"),
                line("05.02.2026", "Kiosk Hjørnet 22222", "-60,00", "21.600,00", category="Øvrige udgifter", subcategory="Andet"),
            ],
        )
        (self.root / "config" / "overview.json").write_text(json.dumps(SETTINGS), encoding="utf-8")

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), None)
        self.port = self.server.server_address[1]
        self.server.RequestHandlerClass = make_handler(Workspace(self.root), self.root / "web", self.port)
        thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, body=None, headers=None, raw=False):
        if body is None:
            data = None
        elif raw:
            data = body
        else:
            data = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, method=method)
        if body is not None and not raw:
            request.add_header("Content-Type", "application/json")
        for key, value in (headers or {}).items():
            request.add_header(key, value)
        try:
            with urllib.request.urlopen(request) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as error:
            with error:
                return error.code, error.read()

    def state(self):
        status, body = self.request("GET", "/api/state")
        self.assertEqual(status, 200)
        return json.loads(body)

    def test_state_and_static_files(self):
        state = self.state()
        self.assertTrue(state["configured"])
        self.assertEqual([p["id"] for p in state["periods"]], ["2026-01", "2026-02"])
        january, february = state["periods"]
        self.assertEqual((january["salary"], january["saved"], january["target"]), (22500, 22500, 4000))
        self.assertEqual((february["spend"], february["open"]), (900, True))
        self.assertEqual([group["name"] for group in state["groups"]], ["Dagligvarer", "Øvrige udgifter"])
        self.assertEqual(len(state["transactions"]), 5)
        self.assertEqual(self.request("GET", "/")[0], 200)
        self.assertEqual(self.request("GET", "/app.js")[0], 200)
        self.assertEqual(self.request("GET", "/favicon.svg")[0], 200)
        self.assertEqual(self.request("GET", "/../config/overview.json")[0], 404)

    def test_a_file_that_is_not_a_bank_export_is_named(self):
        (self.root / "data" / "andet.csv").write_text("a;b\n1;2\n", encoding="utf-8")
        state = self.state()
        self.assertEqual(len(state["warnings"]), 1)
        self.assertIn("andet.csv", state["warnings"][0])
        self.assertEqual(len(state["periods"]), 2)

    def test_unknown_mutations_are_refused(self):
        before = (self.root / "config" / "overview.json").read_text(encoding="utf-8")
        for method in ("POST", "PUT", "DELETE"):
            for path in ("/api/budget", "/api/state", "/api/override"):
                self.assertEqual(self.request(method, path, {"savings_target": 1})[0], 404, (method, path))
        for method in ("PUT", "DELETE"):
            for path in ("/api/setup", "/api/settings", "/api/upload"):
                self.assertEqual(self.request(method, path, {"savings_target": 1})[0], 404, (method, path))
        self.assertEqual((self.root / "config" / "overview.json").read_text(encoding="utf-8"), before)

    def test_setup_creates_config_for_new_workspace(self):
        (self.root / "config" / "overview.json").unlink()
        self.assertFalse(self.state()["configured"])
        status, body = self.request("POST", "/api/setup", {"savings_target": 5500})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["savings_target"], 5500)
        state = self.state()
        self.assertTrue(state["configured"])
        self.assertEqual(state["target"], 5500)

    def test_settings_save_and_validation(self):
        payload = {
            "savings_target": 6500,
            "category_colors": ["Dagligvarer", "Bolig", "Dagligvarer"],
            "rules": [
                {"bank_category": "Udeladt", "kind": "excluded"},
                {"bank_category": "Løn og pension", "bank_subcategory": "Løn", "kind": "salary"},
            ],
        }
        status, body = self.request("POST", "/api/settings", payload)
        self.assertEqual(status, 200)
        saved = json.loads(body)["settings"]
        self.assertEqual(saved["savings_target"], 6500)
        self.assertEqual(saved["category_colors"], ["Dagligvarer", "Bolig"])
        state = self.state()
        self.assertEqual(state["target"], 6500)
        self.assertEqual(state["settings"]["category_colors"], ["Dagligvarer", "Bolig"])
        self.assertEqual(len(state["settings"]["rules"]), 2)

        # Reject >6 category colors and invalid rule kinds
        bad_colors = {**payload, "category_colors": [f"Cat{i}" for i in range(7)]}
        self.assertEqual(self.request("POST", "/api/settings", bad_colors)[0], 400)
        bad_rule = {**payload, "rules": [{"bank_category": "X", "kind": "bogus"}]}
        self.assertEqual(self.request("POST", "/api/settings", bad_rule)[0], 400)

    def test_setup_rejects_invalid_target(self):
        self.assertEqual(self.request("POST", "/api/setup", {"savings_target": -100})[0], 400)
        self.assertEqual(self.request("POST", "/api/setup", {"savings_target": "abc"})[0], 400)

    def test_upload_valid_and_invalid_csv(self):
        csv_bytes = ("\n".join([HEADER_LINE, line("06.02.2026", "Bageren", "-45,00", "21.555,00")]) + "\n").encode("cp1252")
        status, body = self.request(
            "POST",
            "/api/upload",
            csv_bytes,
            headers={"Content-Type": "text/csv", "X-Filename": "..%2Ffebruary.csv"},
            raw=True,
        )
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"filename": "february.csv", "transactions": 1})
        self.assertTrue((self.root / "data" / "february.csv").exists())
        self.assertEqual(len(self.state()["transactions"]), 6)

        bad_status, _ = self.request(
            "POST",
            "/api/upload",
            b"not;a;bank;csv\n1;2;3;4\n",
            headers={"Content-Type": "text/csv", "X-Filename": "bad.csv"},
            raw=True,
        )
        self.assertEqual(bad_status, 400)
        self.assertFalse((self.root / "data" / "bad.csv").exists())

    def test_requests_from_other_sites_are_refused(self):
        self.assertEqual(self.request("GET", "/api/state", headers={"Host": "evil.example"})[0], 403)
        status, _ = self.request("POST", "/api/setup", {"savings_target": 1000}, {"Origin": "https://evil.example"})
        self.assertEqual(status, 403)
        status, _ = self.request("POST", "/api/upload", b"x", {"Origin": "https://evil.example", "X-Filename": "a.csv"}, raw=True)
        self.assertEqual(status, 403)

    def test_default_workspace_prefers_legacy_repo_or_env(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repo"
            custom = Path(tmp) / "custom"
            (repo / "data").mkdir(parents=True)
            with patch.dict(os.environ, {"DANSKE_BANK_OVERVIEW_HOME": str(custom)}, clear=False):
                self.assertEqual(default_workspace_dir(repo), custom.resolve())
            with patch.dict(os.environ, {"DANSKE_BANK_OVERVIEW_HOME": ""}, clear=False):
                (repo / "config").mkdir()
                (repo / "config" / "overview.json").write_text("{}", encoding="utf-8")
                self.assertEqual(default_workspace_dir(repo), repo)


if __name__ == "__main__":
    unittest.main()
