# Raspberry Pi Setup

## Initial Setup

1.  Install Raspberry Pi OS Desktop (64-bit) and enable SSH
2.  Set the hostname (e.g. `wahoo-timer`)
3.  Copy the project to `~/Wahoo-Timer` on the Pi
4.  Install Chromium if needed: `sudo apt install chromium`
5.  With power disconnected, wire the five normally-open buttons to GPIO and ground (see below)

SSH into the Pi and run as your desktop user (not root):

```bash
cd ~/Wahoo-Timer
bash scripts/install-autostart.sh
```

The installer uses the current Linux user and project path. It sets up the server, physical buttons, Chromium, 2-hour display timeout, hidden cursor and black startup background. Missing dependencies are installed as needed (internet required for installation only).

Run `sudo raspi-config` and set Boot to Desktop and Auto Login to Enabled for the same user. Reboot:

```bash
sudo reboot
```

The device should open the home screen with physical buttons ready to use. No internet or SSH needed! The desktop panel and wallpaper are disabled. A brief blank screen or early OS boot graphics may still appear while the Pi starts.

## Buttons

Use BCM GPIO numbers, not physical pin numbers, in `button-controller.py`. All buttons connect to ground when pressed; do not connect them to 3.3V or 5V.

| Button | GPIO | Physical pin | Key |
| --- | --- | --- | --- |
| 1 | 17 | 11 | 1 |
| 2 | 27 | 13 | 2 |
| 3 | 22 | 15 | 3 |
| 4 | 23 | 16 | 4 |
| 5 | 24 | 18 | 5 |

Tap Button 1 to return home (on release). Hold it for 5 seconds to safely shut down the Pi. Wait until shutdown completes before disconnecting power. To start again, restore power.

The screen sleeps after 2 hours of inactivity; the Pi and timer keep running. A button wakes the display and may also perform its normal action.

## SSH Commands

Replace `USERNAME` and `HOSTNAME` with your Pi's login and hostname.

| Task | Command |
| --- | --- |
| Connect | `ssh USERNAME@HOSTNAME.local` |
| Server status | `systemctl status wahoo-server --no-pager` |
| Restart server | `sudo systemctl restart wahoo-server` |
| Server logs | `journalctl -u wahoo-server -b --no-pager -n 50` |
| Button status | `systemctl status wahoo-buttons --no-pager` |
| Restart buttons | `sudo systemctl restart wahoo-buttons` |
| Button logs | `journalctl -u wahoo-buttons -b --no-pager -n 50` |
| Reboot | `sudo reboot` |
| Shut down | `sudo shutdown -h now` |

## Updating Files

Run from the project folder on your computer:

```bash
scp -r config.json kiosk.css server.py home apps images scripts USERNAME@HOSTNAME.local:~/Wahoo-Timer/
```

Don't copy `data/` over existing device stats. Restart the server for Python server changes. For button-controller or startup changes, rerun `bash scripts/install-autostart.sh` and reboot. The installer copies the GPIO controller to a root-owned location for the service to use; copying the source file alone will not update the running service.

## Testing

**Test on Windows/Mac:** Run `python server.py` (or `python3 server.py`) and open http://127.0.0.1:8000/home/.

**Simulate buttons via SSH:**

```bash
cd ~/Wahoo-Timer
sudo modprobe uinput
sudo python3 scripts/button-controller.py
```

Press 1–5 to simulate a button or q to quit. Note: this mode does not shut down the Pi

**Test physical buttons manually:** Stop the service first so two controllers don't claim the same pins:

```bash
sudo systemctl stop wahoo-buttons
sudo python3 scripts/button-controller.py --gpio
```

Press Ctrl+C to stop testing, then `sudo systemctl start wahoo-buttons`.

**Test display sleep:** Run `bash scripts/install-autostart.sh 20` and reboot. Run the installer again without the 20 and reboot to restore the 2-hour timeout.

**View lifetime fish stats:**

```bash
python3 -m json.tool ~/Wahoo-Timer/data/wahoo-timer-stats.json
```

## Disable Automatic Startup

```bash
bash ~/Wahoo-Timer/scripts/disable-autostart.sh
sudo reboot
```

This disables both services and restores the desktop panel, wallpaper and regular cursor settings. Configuration backups remain available. SSH still works in kiosk mode.
