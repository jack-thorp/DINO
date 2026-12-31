#!/bin/bash
set -eu
# Run in the existing labwc session as the desktop user.
# Native Plymouth/swaybg already display DINO's warm-up artwork. Open the
# launcher directly; a second browser splash would produce a redundant flash.
ROOT="$(cd -- "$(dirname -- "$0")/.." && pwd)"
URL=http://127.0.0.1:8000/home/?v=070
while ! /usr/bin/python3 -c '
import json, urllib.request
base = "http://127.0.0.1:8000"
with urllib.request.urlopen(base + "/api/dino/build", timeout=2) as r:
    assert json.load(r)["version"] == "0.7"
with urllib.request.urlopen(base + "/home/?v=070", timeout=2) as r:
    assert b"id=\"dino-logo\"" in r.read() and r.status == 200
' 2>/dev/null; do
    sleep 1
done
/usr/bin/python3 "$ROOT/scripts/display-controller.py" &
wtype -M alt -M logo h -m logo -m alt || true
# Keep the existing user profile/localStorage (pending fish catches), but use
# a fresh HTTP-cache directory to avoid cached 0.5/0.6 files from prior boots.
exec chromium --ozone-platform=wayland --kiosk --no-first-run --disable-notifications --disable-infobars --noerrdialogs \
    --disable-session-crashed-bubble --password-store=basic \
    --user-data-dir="$HOME/.config/wahoo-timer" --disk-cache-dir="$HOME/.cache/dino-http-v070" "$URL"
