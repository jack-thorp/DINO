# Raspberry Pi 5 Device

Version 0.5

A Raspberry Pi-powered device with a home screen for navigating between apps!

## Apps

### Wahoo Timer
A fishing-themed productivity timer that rewards sessions with virtual catches! 
View your session catches at the weigh station, and lifetime catches/record weights in the Fish Collection!

## Project layout

- `home/`: app launcher
- `apps/`: individual app files
- `images/`: shared/home images
- `config.json`: device preferences
- `kiosk.css`: shared cursor-hiding stylesheet
- `server.py`: localhost web server and statistics API
- `data/`: generated local stats on device used in apps
- `scripts/`: Raspberry Pi installation, startup, and testing tools

## To Run Locally

Run `python3 server.py` (Windows: `python server.py`) and open http://127.0.0.1:8000/home/.

## Raspberry Pi

- Run `bash scripts/install-autostart.sh` once as the desktop user
- enable Desktop Auto Login, then reboot. 
- Five GPIO buttons start automatically. 
    - Hold Button 1 for five seconds to shut down. 
    - See [setup and SSH commands](scripts/STARTUP.md).
