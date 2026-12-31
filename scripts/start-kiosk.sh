#!/bin/bash
set -eu
# Run inside the logged-in labwc desktop session, not as root
URL=http://127.0.0.1:8000/startup/
# The service starts separately; wait for a successful local HTTP response
while ! /usr/bin/python3 -c 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:8000/startup/", timeout=2).close()' 2>/dev/null; do
    sleep 2
done
# Repeat the native hide action just before Chromium launches
wtype -M alt -M logo h -m logo -m alt || true
exec chromium --ozone-platform=wayland --kiosk --no-first-run --disable-notifications --disable-infobars --noerrdialogs \
    --password-store=basic --user-data-dir="$HOME/.config/wahoo-timer" "$URL"
