"""Persistent, validated DINO settings; shared by the HTTP server and display agent."""
import json
import os
from pathlib import Path
import tempfile
import time

ROOT = Path(__file__).resolve().parent
SETTINGS = ROOT / "data" / "device-settings.json"
MIN_BRIGHTNESS = 20
MAX_BRIGHTNESS = 100
STEP = 10
DEFAULT = {"version": 1, "brightness": 100}


def valid_brightness(value):
    return (type(value) is int and MIN_BRIGHTNESS <= value <= MAX_BRIGHTNESS
            and value % STEP == 0)


def read_settings():
    try:
        data = json.loads(SETTINGS.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return DEFAULT.copy()
    if (not isinstance(data, dict) or data.get("version") != 1
            or not valid_brightness(data.get("brightness"))):
        raise ValueError("Invalid device settings file")
    return data


def atomic_json(path, data, durable=True):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(data, stream, indent=2, allow_nan=False)
            stream.write("\n")
            if durable:
                stream.flush()
                os.fsync(stream.fileno())
        os.replace(name, path)
        if durable and os.name == "posix":
            dfd = os.open(path.parent, os.O_RDONLY)
            try: os.fsync(dfd)
            finally: os.close(dfd)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def save_brightness(value):
    if not valid_brightness(value):
        raise ValueError("Brightness must be 20–100 in 10% steps")
    state = read_settings()
    if state["brightness"] != value:
        state["brightness"] = value
        atomic_json(SETTINGS, state)
    return state


def runtime_directory():
    # The system service and logged-in compositor run under the same user.
    if os.name != "posix" or not hasattr(os, "getuid"):
        return None
    path = Path("/run/user") / str(os.getuid())
    return path if path.is_dir() else None


def display_status():
    directory = runtime_directory()
    if directory is not None:
        try:
            status = json.loads((directory / "dino-display-status.json").read_text(encoding="utf-8"))
            age = time.monotonic() - status["updated"]
            if (0 <= age <= 4 and status["mode"] in ("system", "app", "pending", "normal")
                    and (status["appliedBrightness"] is None
                         or valid_brightness(status["appliedBrightness"]))):
                return status
        except (OSError, ValueError, TypeError, KeyError):
            pass
    return {"mode": "app", "appliedBrightness": None}


def public_settings(state=None):
    state = read_settings() if state is None else state
    status = display_status()
    return {"brightness": state["brightness"], "minimum": MIN_BRIGHTNESS,
            "maximum": MAX_BRIGHTNESS, "step": STEP, "mode": status["mode"],
            "appliedBrightness": status["appliedBrightness"]}
