import argparse
import json
import html
import io
import math
import os
from pathlib import Path
import re
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote
import device_settings

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "wahoo-timer-stats.json"
FISH = {'Blue Marlin': [150, 700], 'White Marlin': [40, 150], 'Yellowfin Tuna': [30, 200], 'Bluefin Tuna': [150, 700], 'Sailfish': [40, 90], 'King Mackerel': [10, 70], 'Tarpon': [60, 170], 'Red Snapper': [5, 50], 'Spanish Mackerel': [2, 10], 'Redfish': [5, 60], 'Wahoo': [15, 110], 'Barracuda': [10, 50], 'Mahi': [10, 55]}
LOCK = threading.Lock()
SETTINGS_LOCK = threading.Lock()
BUILD = "0.7"
GUIDE_MARKER = "<!-- DINO_BUTTON_GUIDE -->"

def read_stats():
    if not DATA.exists():
        result = {"version": 1, "fish": {name: {"count": 0, "recordWeightLb": None} for name in FISH}, "processedCatchIds": {}}
        write_stats(result)
        return result
    
    result = json.loads(DATA.read_text(encoding="utf-8"))

    if result.get("version") != 1 or not isinstance(result.get("fish"), dict) or not isinstance(result.get("processedCatchIds"), dict):
        raise ValueError("Invalid stats file")
    
    for name in FISH:
        entry = result["fish"].setdefault(name, {"count": 0, "recordWeightLb": None})
        count, best = entry["count"], entry["recordWeightLb"]
        if type(count) is not int or count < 0 or (count == 0 and best is not None) or (count > 0 and (type(best) not in (int, float) or not math.isfinite(best) or best <= 0)):
            raise ValueError("Invalid fish stats")
    return result

def write_stats(result):
    DATA.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=DATA.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, allow_nan=False)
            f.write("\n"); f.flush(); os.fsync(f.fileno())
        os.replace(name, DATA)
        if os.name == "posix":
            dfd = os.open(DATA.parent, os.O_RDONLY)
            try: os.fsync(dfd)
            finally: os.close(dfd)
    finally:
        if os.path.exists(name): os.unlink(name)

def render_button_guide(page):
    """Read the screen's five actions at request time without a browser fetch."""
    try:
        actions = json.loads((page.parent / "buttons.json").read_text(encoding="utf-8-sig"))
        if not isinstance(actions, dict):
            raise ValueError("Expected a JSON object")
        if any(not isinstance(actions.get(str(i)), str) or not actions[str(i)].strip()
               for i in range(1, 6)):
            raise ValueError("Expected 5 nonempty button actions")
        entries = "".join(
            f"<div><dt>Button {i}</dt><dd>{html.escape(actions[str(i)])}</dd></div>"
            for i in range(1, 6)
        )
        return ('<aside class="dino-button-guide" data-dino-button-guide '
                'aria-label="Button controls" hidden><dl>' + entries + '</dl></aside>')
    except (OSError, ValueError, TypeError) as exc:
        raise ValueError(f"Invalid button guide for {page.parent.name}: {exc}") from exc


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def json_response(self, status, body):
        payload = json.dumps(body, allow_nan=False).encode()
        self.send_response(status); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers(); self.wfile.write(payload)

    def end_headers(self):
        # A local kiosk should always use the currently deployed source, not a
        # previous Chromium HTTP cache. Images may be cached only with validation.
        path = urlsplit(self.path).path
        if Path(path).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            self.send_header("Cache-Control", "no-cache")
        else:
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()

    def send_head(self):
        # Render guides directly in the initial HTML. Preserve the ordinary
        # directory redirect, and serve every other asset normally.
        urlpath = urlsplit(self.path).path
        page = Path(self.translate_path(self.path)).resolve()
        if page.is_dir() and urlpath.endswith("/"):
            page = page / "index.html"
        if page.name == "index.html" and page.is_file():
            try:
                relative = page.resolve().relative_to(ROOT)
            except ValueError:
                self.send_error(404)
                return None
            if relative.parts[0] in {"home", "apps"} and not any(part.startswith(".") for part in relative.parts):
                try:
                    source = page.read_text(encoding="utf-8-sig")
                except (OSError, UnicodeError):
                    self.send_error(500, "Unable to read page")
                    return None
                if GUIDE_MARKER in source:
                    try:
                        guide = render_button_guide(page)
                    except ValueError as exc:
                        self.log_error("%s", exc)
                        guide = ""  # Invalid instructions never take down an app.
                    payload = source.replace(GUIDE_MARKER, guide).encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(payload)))
                    self.send_header("X-DINO-Build", BUILD)
                    self.end_headers()
                    return io.BytesIO(payload)
        # Do not return a stale conditional response for deployed text/code.
        if Path(urlpath).suffix.lower() in {".js", ".css", ".json", ".html"}:
            for header in ("If-Modified-Since", "If-None-Match"):
                if header in self.headers:
                    del self.headers[header]
        return super().send_head()

    def allowed_file(self):
        path = Path(self.translate_path(self.path)).resolve()
        try: rel = path.relative_to(ROOT)
        except ValueError: return False
        return bool(rel.parts) and (rel.parts[0] in ("home", "apps", "images", "shared", "startup") or rel in (Path("config.json"), Path("kiosk.css"))) and not any(part.startswith(".") for part in rel.parts)

    def do_HEAD(self):
        if not self.allowed_file(): self.send_error(404); return
        super().do_HEAD()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/":
            self.send_response(302); self.send_header("Location", "/home/?v=070"); self.end_headers(); return
        if path == "/api/dino/build":
            self.json_response(200, {"version": BUILD})
            return
        if path == "/api/dino/settings":
            try:
                with SETTINGS_LOCK:
                    result = device_settings.public_settings()
                self.json_response(200, result)
            except (OSError, ValueError, TypeError) as exc:
                self.log_error("Settings read failed: %s", exc)
                self.json_response(500, {"error": "Device settings unavailable"})
            return
        if path == "/api/wahoo-timer/stats":
            try:
                with LOCK: result = read_stats()
                self.json_response(200, {"fish": result["fish"]})
            except (OSError, ValueError, TypeError, KeyError) as exc:
                self.log_error("Stats read failed: %s", exc); self.json_response(500, {"error": "Stats unavailable"})
            return
        if not self.allowed_file(): self.send_error(404); return
        super().do_GET()

    def do_POST(self):
        path = urlsplit(self.path).path
        if path not in ("/api/wahoo-timer/catches", "/api/dino/settings"):
            self.send_error(404)
            return
        # Accept only same-origin JSON requests
        host = self.headers.get("Host", "")
        allowed_hosts = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        origin = self.headers.get("Origin")
        if host not in allowed_hosts or (origin and origin != "http://" + host) or self.headers.get_content_type() != "application/json":
            self.json_response(403, {"error": "Local JSON requests only"}); return
        if path == "/api/dino/settings":
            self.update_device_settings()
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096: raise ValueError()
            event = json.loads(self.rfile.read(size)); ident, fish, weight = event["id"], event["fish"], event["weight"]
            if not isinstance(ident, str) or not re.fullmatch(r"[A-Za-z0-9-]{1,100}", ident) or fish not in FISH or type(weight) not in (int, float) or not math.isfinite(weight) or not FISH[fish][0] <= weight <= FISH[fish][1]: raise ValueError()
        except (ValueError, TypeError, KeyError):
            self.json_response(400, {"error": "Invalid catch"}); return
        try:
            with LOCK:
                result = read_stats(); entry = result["fish"][fish]
                previous = result["processedCatchIds"].get(ident)
                if previous is not None and previous != [fish, weight]:
                    self.json_response(409, {"error": "Catch ID conflict"}); return
                if previous is None:
                    entry["count"] += 1; entry["recordWeightLb"] = max(entry["recordWeightLb"] or 0, weight)
                    result["processedCatchIds"][ident] = [fish, weight]
                    write_stats(result)
            self.json_response(200, {"fish": result["fish"]})
        except (OSError, ValueError, TypeError, KeyError) as exc:
            self.log_error("Stats write failed: %s", exc); self.json_response(500, {"error": "Stats could not be saved"})

    def update_device_settings(self):
        """Only a validated brightness percentage may be written, never a command."""
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict) or set(body) != {"brightness"}:
                raise ValueError()
            if not device_settings.valid_brightness(body["brightness"]):
                raise ValueError()
        except (ValueError, TypeError, KeyError):
            self.json_response(400, {"error": "Brightness must be 20–100 in 10% steps"})
            return
        try:
            with SETTINGS_LOCK:
                state = device_settings.save_brightness(body["brightness"])
                result = device_settings.public_settings(state)
            self.json_response(200, result)
        except (OSError, ValueError, TypeError) as exc:
            self.log_error("Settings write failed: %s", exc)
            self.json_response(500, {"error": "Device settings could not be saved"})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(); parser.add_argument("--port", type=int, default=8000); args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"DINO {BUILD} server: http://127.0.0.1:{args.port}/home/", flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
