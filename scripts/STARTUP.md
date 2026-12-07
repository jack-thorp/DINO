# Raspberry Pi Setup

## Initial Setup

- Install Raspberry Pi OS Desktop (64-bit) and enable SSH
- Set the hostname (e.g. `wahoo-timer`)
- Copy the project to `~/Wahoo-Timer` on the Pi
- Install Chromium if needed: `sudo apt install chromium`

SSH into the Pi and run the following as your desktop user (not root):

```bash
cd ~/Wahoo-Timer
bash scripts/install-autostart.sh
```

The script uses the current Linux user and project path. 
    - It sets up the local server, launches Chromium on boot, sets the display timeout to 2 hours, hides the mouse and disables the desktop panel. 
    - Missing dependencies are installed as needed (requires internet). 

Run `sudo raspi-config` and set Boot to Desktop and Auto Login to Enabled for the same user. Then reboot:

```bash
sudo reboot
```

The device should boot directly into the home screen. Internet is not required to run the apps! 

Note: The cursor may appear for the first 10 seconds. The screen sleeps after 2 hours of inactivity; the Pi and timer continue running. A button wakes the screen and may also perform its normal action. System warnings may still appear.

## SSH Commands
Replace `USERNAME` and `HOSTNAME` with your Pi's login and hostname.

| Task | Command |
| --- | --- |
| Connect | `ssh USERNAME@HOSTNAME.local` |
| Server status | `systemctl status wahoo-server --no-pager` |
| Restart server | `sudo systemctl restart wahoo-server` |
| Server logs | `journalctl -u wahoo-server -b --no-pager -n 50` |
| Reboot | `sudo reboot` |
| Shut down | `sudo shutdown -h now` |

## Updating Files

Run from the project folder on your computer:

```bash
scp -r config.json kiosk.css server.py home apps images scripts USERNAME@HOSTNAME.local:~/Wahoo-Timer/
```

## Testing

**Test on Windows/Mac:** Run `python server.py` (or `python3 server.py`) and open http://127.0.0.1:8000/home/

**Test buttons via SSH:**

```bash
cd ~/Wahoo-Timer
sudo modprobe uinput
sudo python3 scripts/button-controller.py
```

Press 1–5 to simulate a button or q to quit

**Test display sleep:** Run `bash scripts/install-autostart.sh 20` from the project folder and reboot. Run the installer again without the 20 to restore the 2-hour timeout

**View lifetime fish stats:**

```bash
python3 -m json.tool ~/Wahoo-Timer/data/wahoo-timer-stats.json
```