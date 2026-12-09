#!/bin/bash
set -euo pipefail
# Run as the desktop user, not sudo.
ROOT="$(cd -- "$(dirname -- "$0")/.." && pwd)"
if [[ $EUID -eq 0 ]]; then
    echo 'Run as the desktop user, without sudo' >&2; exit 1
fi
DEVICE_USER="$(id -un)"
if [[ "$ROOT" != "$HOME/Wahoo-Timer" || ! "$ROOT" =~ ^[a-zA-Z0-9_./-]+$ || ! "$DEVICE_USER" =~ ^[a-zA-Z0-9_-]+$ ]]; then
    echo 'Install in ~/Wahoo-Timer using a standard Linux username and home path.' >&2; exit 1
fi
TIMEOUT="${1:-7200}"
if [[ ! "$TIMEOUT" =~ ^[1-9][0-9]*$ ]]; then echo 'Timeout must be positive seconds.' >&2; exit 1; fi
for f in server.py kiosk.css home/index.html home/styles.css scripts/start-kiosk.sh scripts/button-controller.py scripts/wahoo-buttons.service; do
    [[ -f "$ROOT/$f" ]] || { echo "Missing $ROOT/$f" >&2; exit 1; }
done
for cmd in chromium labwc python3; do
    command -v "$cmd" >/dev/null || { echo "Missing $cmd" >&2; exit 1; }
done
missing=()
for cmd in swayidle wlopm wtype swaybg; do
    command -v "$cmd" >/dev/null || missing+=("$cmd")
done
if ! /usr/bin/python3 -c 'import evdev' 2>/dev/null; then missing+=(python3-evdev); fi
for module in gpiozero lgpio; do
    if ! /usr/bin/python3 -c "import $module" 2>/dev/null; then missing+=("python3-$module"); fi
done
if (( ${#missing[@]} )); then sudo apt-get install -y "${missing[@]}"; fi
python3 "$ROOT/scripts/configure-kiosk.py" user "$TIMEOUT"
sudo /usr/bin/python3 "$ROOT/scripts/configure-kiosk.py" panel disable
# Generate the service using the current desktop user and project path.
SERVICE="$(mktemp)"
trap 'rm -f "$SERVICE"' EXIT
sed -e "s|@DEVICE_USER@|$DEVICE_USER|g" -e "s|@PROJECT_ROOT@|$ROOT|g" \
    "$ROOT/scripts/wahoo-server.service" > "$SERVICE"
sudo install -m 644 "$SERVICE" /etc/systemd/system/wahoo-server.service
# The GPIO service needs uinput and shutdown privileges. Install its script
# as a root-owned copy rather than executing a user-writable file as root.
sudo install -d -m 755 /usr/local/lib/wahoo
sudo install -m 644 "$ROOT/scripts/button-controller.py" /usr/local/lib/wahoo/button-controller.py
sudo install -m 644 "$ROOT/scripts/wahoo-buttons.service" /etc/systemd/system/wahoo-buttons.service
sudo systemctl daemon-reload
sudo systemctl enable wahoo-server.service wahoo-buttons.service
echo "Startup installed. Idle timeout: $TIMEOUT seconds. Ensure Desktop Auto Login is enabled for $DEVICE_USER, then reboot"
