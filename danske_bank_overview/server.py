"""Local web server: a small JSON API over the workspace plus the static UI."""

from __future__ import annotations

import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

from .service import Workspace
from .statement import StatementError

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
}

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB


def make_handler(workspace: Workspace, web_dir: Path, port: int):
    allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    allowed_origins = {f"http://{host}" for host in allowed_hosts}

    class Handler(BaseHTTPRequestHandler):
        server_version = "DanskeBankOverview"
        protocol_version = "HTTP/1.1"  # keep-alive: no new connection per click

        def log_message(self, *args):
            pass

        def _send(self, status: int, body: bytes, content_type: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, status: int, payload) -> None:
            self._send(status, json.dumps(payload, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

        def _local_request(self) -> bool:
            # Other websites open in the browser must not be able to read or alter the figures.
            if self.headers.get("Host") not in allowed_hosts:
                return False
            origin = self.headers.get("Origin")
            return origin is None or origin in allowed_origins

        def _read_body(self) -> bytes | None:
            raw_len = self.headers.get("Content-Length")
            if raw_len is None:
                return b""
            try:
                length = int(raw_len)
            except ValueError:
                return None
            if length < 0 or length > MAX_UPLOAD_BYTES:
                return None
            return self.rfile.read(length)

        def do_GET(self):
            if not self._local_request():
                return self._json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
            path = self.path.split("?")[0]
            if path == "/api/state":
                return self._json(HTTPStatus.OK, workspace.state())
            name = "index.html" if path == "/" else path.lstrip("/")
            target = (web_dir / name).resolve()
            if web_dir.resolve() not in target.parents or target.suffix not in CONTENT_TYPES or not target.is_file():
                return self._json(HTTPStatus.NOT_FOUND, {"error": "not found"})
            self._send(HTTPStatus.OK, target.read_bytes(), CONTENT_TYPES[target.suffix])

        def do_POST(self):
            if not self._local_request():
                self.close_connection = True
                return self._json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
            path = self.path.split("?")[0]
            if path == "/api/setup":
                body = self._read_body()
                if body is None:
                    return self._json(HTTPStatus.BAD_REQUEST, {"error": "Ugyldig forespørgsel."})
                try:
                    payload = json.loads(body.decode("utf-8"))
                    settings = workspace.setup(payload.get("savings_target"))
                except (ValueError, UnicodeDecodeError, AttributeError) as error:
                    return self._json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
                return self._json(HTTPStatus.OK, {"ok": True, "savings_target": settings["savings_target"]})
            if path == "/api/settings":
                body = self._read_body()
                if body is None:
                    return self._json(HTTPStatus.BAD_REQUEST, {"error": "Ugyldig forespørgsel."})
                try:
                    payload = json.loads(body.decode("utf-8"))
                    saved = workspace.save_settings(payload)
                except (ValueError, UnicodeDecodeError, AttributeError) as error:
                    return self._json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
                return self._json(HTTPStatus.OK, {"ok": True, "settings": saved})
            if path == "/api/upload":
                body = self._read_body()
                if body is None:
                    return self._json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, {"error": "Filen er for stor (maks. 20 MB)."})
                filename = unquote(self.headers.get("X-Filename", "statement.csv"))
                try:
                    result = workspace.import_csv(filename, body)
                except (ValueError, StatementError) as error:
                    return self._json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
                return self._json(HTTPStatus.OK, result)
            self.close_connection = True
            self._json(HTTPStatus.NOT_FOUND, {"error": "not found"})

        def _refuse(self):
            self.close_connection = True  # the request body is left unread
            if not self._local_request():
                return self._json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
            self._json(HTTPStatus.NOT_FOUND, {"error": "not found"})

        do_PUT = do_DELETE = _refuse

    return Handler


def serve(root: Path, port: int, web_dir: Path | None = None) -> None:
    resolved_web = web_dir if web_dir is not None else Path(__file__).resolve().parent.parent / "web"
    workspace = Workspace(root)
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(workspace, resolved_web, port))
    print(f"DanskeBankOverview kører på http://127.0.0.1:{port}  (Ctrl+C for at stoppe)")
    print(f"Data og konfiguration: {workspace.root}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
