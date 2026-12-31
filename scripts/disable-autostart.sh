#!/bin/bash
set -euo pipefail
if [[ $EUID -eq 0 ]]; then echo 'Run as the desktop user without sudo.' >&2; exit 1; fi
ROOT="$(cd -- "$(dirname -- "$0")/.." && pwd)"
sudo /usr/bin/python3 "$ROOT/scripts/configure-boot.py" disable
python3 "$ROOT/scripts/configure-kiosk.py" user disable
sudo /usr/bin/python3 "$ROOT/scripts/configure-kiosk.py" panel enable
POWER_RULE="$(mktemp)"
trap 'rm -f "$POWER_RULE"' EXIT
printf '# DINO managed single-press power button\n%s ALL=(root) NOPASSWD: /usr/bin/systemctl poweroff\n' "$(id -un)" > "$POWER_RULE"
if sudo test -e /etc/sudoers.d/dino-poweroff; then
    if sudo cmp -s "$POWER_RULE" /etc/sudoers.d/dino-poweroff; then
        sudo rm /etc/sudoers.d/dino-poweroff
    else
        echo 'Leaving modified /etc/sudoers.d/dino-poweroff intact; inspect manually.'
    fi
fi
sudo systemctl disable --now wahoo-server.service wahoo-buttons.service
echo 'DINO startup disabled; previous boot theme and desktop panel restored. Reboot. Prior configuration backups remain available.'
