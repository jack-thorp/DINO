import argparse
import json
import math
import os
from pathlib import Path
import re
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "wahoo-timer-stats.json"
FISH = {'Blue Marlin': [150, 700], 'White Marlin': [40, 150], 'Yellowfin Tuna': [30, 200], 'Bluefin Tuna': [150, 700], 'Sailfish': [40, 90], 'King Mackerel': [10, 70], 'Tarpon': [60, 170], 'Red Snapper': [5, 50], 'Spanish Mackerel': [2, 10], 'Redfish': [5, 60], 'Wahoo': [15, 110], 'Barracuda': [10, 50], 'Mahi': [10, 55]}
LOCK = threading.Lock()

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

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def json_response(self, status, body):
        payload = json.dumps(body, allow_nan=False).encode()
        self.send_response(status); self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store"); self.send_header("Content-Length", str(len(payload)))
        self.end_headers(); self.wfile.write(payload)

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
            self.send_response(302); self.send_header("Location", "/home/"); self.end_headers(); return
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
        if urlsplit(self.path).path != "/api/wahoo-timer/catches": self.send_error(404); return
        # Accept only same-origin JSON requests
        host = self.headers.get("Host", "")
        allowed_hosts = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        origin = self.headers.get("Origin")
        if host not in allowed_hosts or (origin and origin != "http://" + host) or self.headers.get_content_type() != "application/json":
            self.json_response(403, {"error": "Local JSON requests only"}); return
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

if __name__ == "__main__":
    parser = argparse.ArgumentParser(); parser.add_argument("--port", type=int, default=8000); args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"Wahoo server: http://127.0.0.1:{args.port}/home/", flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
