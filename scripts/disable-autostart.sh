#!/bin/bash
set -euo pipefail
if [[ $EUID -eq 0 ]]; then echo 'Run as the desktop user without sudo.' >&2; exit 1; fi
ROOT="$(cd -- "$(dirname -- "$0")/.." && pwd)"
python3 "$ROOT/scripts/configure-kiosk.py" user disable
sudo /usr/bin/python3 "$ROOT/scripts/configure-kiosk.py" panel enable
sudo systemctl disable --now wahoo-server.service wahoo-buttons.service
echo 'Wahoo startup disabled and desktop panel restored. Reboot. Prior configuration backups remain available.'
