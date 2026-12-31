<div align="center">
  <img src="images/DINO%20logo.png" alt="DINO Logo" width="200">
  <h1>D.I.N.O.</h1>
  <h4><i>Desktop Interface for Numerous Operations</i> - Version 1.0</h4>
</div>

<p align="center">
  <img src="media/dino-loading.jpg" alt="DINO Loading" width="48%">
  <img src="media/dino-home.jpg" alt="DINO Home" width="48%">
</p>

**D.I.N.O.** is a Raspberry Pi-powered desktop device designed to house a growing collection of custom applications! The device features a custom 3D-printed enclosure, physical button controls, and a unified home interface.

---

### Current Apps

#### Wahoo Timer
<p align="left">
  <img src="media/wahoo-timer.jpg" alt="DINO Loading" width="30%">
  <img src="media/wahoo-timer-weigh-station.jpg" alt="DINO Home" width="30%">
</p>

A ***fishing-themed pomodoro timer*** that rewards sessions with virtual catches! 
View your session catches at the *Weigh Station*, and lifetime catches/record weights in the *Fish Collection*!

---

### Project layout

- `home/`: app launcher
- `apps/`: individual app files
- `images/`: shared/home images
- `config.json`: device preferences
- `kiosk.css`: shared cursor-hiding stylesheet
- `shared/`: common button guide and device settings code; each screen has its own `buttons.json`
- `startup/`: DINO warm-up screen and automatic launcher transition
- `server.py`: localhost web server, statistics and device settings API
- `device_settings.py`: persistent device preferences
- `data/`: generated local fish stats and saved device settings
- `scripts/`: Raspberry Pi installation, startup, and testing tools
- `enclosure/`: 3D-printed enclosure `.stl` files
- `git files`:
    - `gitignore`: git doesn't track these files
    - `gitattributes`: tells git how to treat files (maintain linux-compatible line endings for startup scripts)

### To Run Locally

Run `python3 server.py` (Windows: `python server.py`) and open http://127.0.0.1:8000/startup/ to preview startup, or http://127.0.0.1:8000/home/ to open the launcher directly.

### Raspberry Pi

- Run `bash scripts/install-autostart.sh` once as the desktop user
- Enable Desktop Auto Login, then reboot. DINO displays its warm-up splash while the local launcher initializes, then opens home directly. 
- Five GPIO buttons start automatically. The right-side guide holds for five seconds when each app opens
    - Home Button 5 opens Settings; select Brightness and adjust in 10% steps (20–100%). Changes save automatically
    - The separate power button performs an orderly shutdown with one short press
    - See [setup and SSH commands](scripts/STARTUP.md)

---

### Bill of Materials
- HMTECH 7 inch Raspberry Pi screen (800x480 HDMI) Portable Monitor
- Raspberry Pi 5
- microSD card
- XiaoR GEEK Raspberry Pi 5 Active Cooler
- STARELO 12 mm momentary push buttons (x5)
- APIELE 12 mm momentary illuminated button
- Raspberry Pi 27W USB-C PSU
- Flat micro-HDMI to HDMI cable
- Flat micro-UDB to USB A cable
- 3d printed enclosure (see `.stl` files)
- M3 × 14 mm screws (x4)
- Short M2.5 screws (x4)
