#!/usr/bin/env python3
"""Apply the saved brightness through the logged-in Wayland session.

Run as the DINO desktop user. Gammastep is a gamma-ramp (visual dimming)
controller, not a hardware backlight driver. The app uses its own dimming
fallback if the compositor/output cannot support gamma control.
"""
import fcntl
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import device_settings as settings

# Wlroots can leave the controller running even when an output rejects the
# gamma ramp. Treat those messages as failure and relinquish gamma control.
UNSUPPORTED = re.compile(
    r"zero outputs|do not support gamma|does not support gamma|"
    r"failed to (?:set|apply|start|connect)|gamma control.*(?:fail|not available)|"
    r"not supported|no gamma|unable to|error:",
    re.IGNORECASE,
)


class DisplayController:
    def __init__(self, runtime, executable):
        self.runtime = runtime
        self.executable = executable
        self.status_file = runtime / "dino-display-status.json"
        self.log_file = runtime / "dino-gammastep.log"
        self.child = None
        self.started = 0
        self.target = None
        self.mode = "app"
        self.applied = None
        self.last_status = 0

    def publish(self, force=False):
        now = time.monotonic()
        # Heartbeats live on the runtime filesystem, not the SD card.
        if force or now - self.last_status >= 1:
            settings.atomic_json(self.status_file, {
                "mode": self.mode, "appliedBrightness": self.applied,
                "updated": now,
            }, durable=False)
            self.last_status = now

    def stop_child(self):
        if self.child is not None:
            if self.child.poll() is None:
                self.child.terminate()
                try:
                    self.child.wait(timeout=1)
                except subprocess.TimeoutExpired:
                    self.child.kill()
                    self.child.wait(timeout=1)
            self.child = None

    def start_target(self, value):
        self.stop_child()
        self.target = value
        self.applied = None
        if value == 100:
            self.mode = "normal"
            self.applied = 100
        elif self.executable is None:
            self.mode = "app"
        else:
            self.mode = "pending"
            self.publish(force=True)
            level = f"{value / 100:.2f}"
            # Continuous, fixed neutral color temperature; both day and night
            # brightness are identical, so location/sunrise never alters it.
            command = [self.executable, "-m", "wayland", "-l", "0:0",
                       "-t", "6500:6500", "-b", f"{level}:{level}",
                       "-g", "1:1:1", "-r", "-P", "-c", "/dev/null"]
            try:
                with self.log_file.open("wb") as log:
                    self.child = subprocess.Popen(command, stdout=log,
                                                  stderr=subprocess.STDOUT)
                self.started = time.monotonic()
            except OSError:
                self.mode = "app"
        self.publish(force=True)

    def tick(self, value):
        if value != self.target:
            self.start_target(value)
        if self.child is not None:
            try:
                # Only read the tail of the temporary log.
                with self.log_file.open("rb") as stream:
                    stream.seek(max(0, self.log_file.stat().st_size - 8192))
                    output = stream.read().decode("utf-8", errors="replace")
            except OSError:
                output = ""
            if self.child.poll() is not None or UNSUPPORTED.search(output):
                self.stop_child()
                self.mode = "app"
                self.applied = None
                self.publish(force=True)
            elif self.mode == "pending" and time.monotonic() - self.started >= 0.9:
                self.mode = "system"
                self.applied = self.target
                self.publish(force=True)
        self.publish()

    def close(self):
        self.stop_child()
        try:
            self.status_file.unlink(missing_ok=True)
        except OSError:
            pass


def main():
    runtime = settings.runtime_directory()
    wayland = os.environ.get("WAYLAND_DISPLAY")
    if runtime is None or not wayland:
        return
    socket = Path(wayland) if Path(wayland).is_absolute() else runtime / wayland
    # One controller per logged-in session; never create multiple gamma clients.
    with (runtime / "dino-display.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        controller = DisplayController(runtime, shutil.which("gammastep"))
        stopped = False

        def stop(_signum, _frame):
            nonlocal stopped
            stopped = True

        for sig in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
            signal.signal(sig, stop)
        try:
            while not stopped and socket.exists():
                try:
                    target = settings.read_settings()["brightness"]
                except (OSError, ValueError, TypeError):
                    target = 100
                controller.tick(target)
                time.sleep(0.25)
        finally:
            controller.close()


if __name__ == "__main__":
    main()
