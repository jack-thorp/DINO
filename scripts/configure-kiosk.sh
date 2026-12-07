#!/bin/bash
set -euo pipefail
# Run as the desktop user (jack), not sudo. Optional timeout for testing.
if [[ $(id -un) != jack ]]; then echo 'Run as jack, without sudo.' >&2; exit 1; fi
SECONDS_IDLE="${1:-7200}"
if [[ ! "$SECONDS_IDLE" =~ ^[1-9][0-9]*$ ]]; then echo 'Timeout must be a positive number of seconds.' >&2; exit 1; fi
for cmd in swayidle wlopm; do
    if ! command -v "$cmd" >/dev/null; then
        echo "Missing $cmd. Install with sudo apt install swayidle wlopm, then rerun." >&2; exit 1
    fi
done
python3 "$(dirname "$0")/configure-kiosk.py" "$SECONDS_IDLE"
echo "Kiosk settings saved. Reboot to apply. Idle timeout: $SECONDS_IDLE seconds."
