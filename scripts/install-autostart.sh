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
for f in server.py device_settings.py shared/device-settings.js home/settings.js scripts/display-controller.py kiosk.css home/index.html home/styles.css home/app.js home/buttons.json apps/wahoo-timer/buttons.json apps/wahoo-timer/index.html shared/button-guide.js shared/button-guide.css startup/app.js startup/styles.css scripts/start-kiosk.sh scripts/button-controller.py scripts/wahoo-buttons.service scripts/configure-boot.py scripts/plymouth/dino.plymouth scripts/plymouth/dino.script startup/index.html apps/wahoo-timer/app.js apps/wahoo-timer/styles.css "images/home background.png" "apps/wahoo-timer/images/fishes/wahoo.png" "images/DINO startup.png" "images/DINO logo.png"; do
    [[ -f "$ROOT/$f" ]] || { echo "Missing $ROOT/$f" >&2; exit 1; }
done
# SCP copies bytes unchanged; normalize Windows line endings in the source
# files before installing the root-owned units and Plymouth theme.
find "$ROOT/scripts" -type f \( -name '*.sh' -o -name '*.py' -o -name '*.service' -o -name '*.plymouth' -o -name '*.script' \) -exec sed -i 's/\r$//' {} +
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
if ! command -v plymouth-set-default-theme >/dev/null; then missing+=(plymouth); fi
# The script theme renderer is provided by this package on Raspberry Pi OS.
if ! dpkg-query -W -f='${Status}' plymouth-themes 2>/dev/null | grep -q 'install ok installed'; then missing+=(plymouth-themes); fi
if (( ${#missing[@]} )); then sudo apt-get install -y "${missing[@]}"; fi
# Native Wayland gamma dimming is optional; the app has a visual fallback.
if ! command -v gammastep >/dev/null; then
    sudo apt-get install -y gammastep || echo 'Note: gammastep unavailable; DINO will use app dimming.'
fi
# Authorize only this exact orderly shutdown command for the kiosk user.
SERVICE="$(mktemp)"
POWER_RULE="$(mktemp)"
trap 'rm -f "$SERVICE" "$POWER_RULE"' EXIT
printf '# DINO managed single-press power button\n%s ALL=(root) NOPASSWD: /usr/bin/systemctl poweroff\n' "$DEVICE_USER" > "$POWER_RULE"
if sudo test -e /etc/sudoers.d/dino-poweroff && ! sudo cmp -s "$POWER_RULE" /etc/sudoers.d/dino-poweroff; then
    echo 'Existing /etc/sudoers.d/dino-poweroff differs; inspect it before installing.' >&2
    exit 1
fi
sudo visudo -cf "$POWER_RULE"
sudo install -o root -g root -m 0440 "$POWER_RULE" /etc/sudoers.d/dino-poweroff
sudo /usr/bin/python3 "$ROOT/scripts/configure-boot.py" install
python3 "$ROOT/scripts/configure-kiosk.py" user "$TIMEOUT"
sudo /usr/bin/python3 "$ROOT/scripts/configure-kiosk.py" panel disable
# Generate the service using the current desktop user and project path.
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
echo "DINO quiet startup installed. Idle timeout: $TIMEOUT seconds. Ensure Desktop Auto Login is enabled for $DEVICE_USER, then reboot"
