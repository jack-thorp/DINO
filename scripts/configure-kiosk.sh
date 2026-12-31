#!/bin/bash
set -euo pipefail
# Compatibility entry point; one installer owns the full DINO kiosk setup.
exec bash "$(dirname "$0")/install-autostart.sh" "$@"
