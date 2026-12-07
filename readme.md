# Raspberry Pi 5 Device

Version 0.4

A Raspberry Pi-powered device with a home screen for navigating between apps.

## Apps

### Wahoo Timer
A fishing-themed productivity timer that rewards sessions with virtual catches! View session catches at the weigh station and lifetime catches/record weights in the Fish Collection.

## Project layout

- `home/`: application launcher
- `apps/`: individual application files
- `images/`: shared/home images
- `config.json`: device preferences
- `kiosk.css`: shared cursor-hiding stylesheet
- `server.py`: localhost web server and statistics API
- `data/`: generated local statistics on device
- `scripts/`: Raspberry Pi installation, startup, and testing tools

## To Run Locally

Run `python3 server.py` (Windows: `python server.py`) and open http://127.0.0.1:8000/home/.

## Raspberry Pi

Run `bash scripts/install-autostart.sh` once as the desktop user, enable Desktop Auto Login, then reboot. See [setup and SSH commands](scripts/STARTUP.md).
