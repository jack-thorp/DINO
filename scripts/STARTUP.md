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

The installer uses the current Linux user and project path. It sets up the server, physical buttons, Chromium, the 2-hour display timeout, hidden cursor, and the DINO warm-up splash. Missing dependencies (including Plymouth) are installed as needed; internet is required for installation only. It backs up the original boot configuration and Plymouth theme before changing them. Keep SSH enabled for recovery.

Run `sudo raspi-config` and set Boot to Desktop and Auto Login to Enabled for the same user. Reboot:

```bash
sudo reboot
```

The intended sequence is firmware initialization → DINO warm-up screen (Plymouth) → matching labwc splash background → home. Chromium opens the home page directly; the separate browser warm-up preview is not shown during normal boot. The installer recognizes both the older PCManFM desktop launcher and current Raspberry Pi OS `pcmanfm-pi` wrapper and disables them along with the panel, without changing display-manager or network settings. A short black display-mode/HDMI handoff can still occur before the compositor takes over; this needs to be checked on the physical device. No internet is needed during normal operation.

The splash works on Raspberry Pi OS with labwc, Plymouth and its script theme renderer. The installer rebuilds the initramfs only if the theme or managed boot configuration changes; a rebuild may take a few minutes. It does not reformat the SD card or change the GPIO wiring. Do not interrupt the installer or reboot until it finishes. If boot log suppression needs further tuning, SSH is available. The kernel's root device and unrelated boot arguments are preserved.

## Buttons

Use BCM GPIO numbers, not physical pin numbers, in `button-controller.py`. All buttons connect to ground when pressed; do not connect them to 3.3V or 5V.

| Button | GPIO | Physical pin | Key |
| --- | --- | --- | --- |
| 1 | 17 | 11 | 1 |
| 2 | 27 | 13 | 2 |
| 3 | 22 | 15 | 3 |
| 4 | 23 | 16 | 4 |
| 5 | 24 | 18 | 5 |

Tap Button 1 to return home (on release). Hold it for 5 seconds to safely shut down the Pi. The separate Pi power button now performs a safe shutdown after one short press and release. The installer overrides only the labwc power-key binding and installs a narrowly scoped sudoers rule for `systemctl poweroff`; it does not change the firmware or GPIO wiring. Wait until shutdown completes before pressing the power button to boot again or disconnecting power.

## Settings

On the home screen, Button 5 opens Settings. Buttons 2/3 move up/down the settings list; Button 4 selects Brightness. In adjustment mode use 2 to decrease and 3 to increase, 4 to finish editing, 1 to go back and 5 to exit. Brightness ranges from 20% to 100% in 10% steps. Changes are saved automatically in `data/device-settings.json` and used on subsequent boots. Do not overwrite this data file when deploying.

The installer attempts to install Gammastep, which applies neutral, system-wide Wayland gamma dimming when the display driver supports it. This adjusts the displayed image, not the monitor's physical backlight, and is not a guarantee of lower power consumption. On unsupported devices (or local previews), all DINO pages use a visual dimming fallback. The Settings screen reports which mode is active. No root privileges are granted to the settings API.

After boot, verify the saved brightness and display mode:
```bash
curl -s http://127.0.0.1:8000/api/dino/settings
cat /run/user/$(id -u)/dino-display-status.json
cat /run/user/$(id -u)/dino-gammastep.log
grep -A5 'DINO power key begin' ~/.config/labwc/rc.xml
```
The gamma log exists only after attempting dimming below 100%. Verify the real display visually and test the separate power button after the installer and reboot complete.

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
scp -r config.json kiosk.css server.py device_settings.py home apps images shared startup scripts USERNAME@HOSTNAME.local:~/Wahoo-Timer/
```

Don't copy `data/` over existing device stats. Each app and the homepage have a `buttons.json` file with the five displayed button actions. Update that JSON when changing the button behavior. The local server renders those labels into the initial page HTML; the guide slides in when the page is visible, holds for five seconds on the right, then slides out. To add a future app, include `shared/button-guide.css`, `shared/button-guide.js`, the HTML placeholder `<!-- DINO_BUTTON_GUIDE -->`, `shared/device-settings.js` for shared brightness, and a local `buttons.json` with keys `1` through `5`. The server disables caching of application code and HTML so deployments take effect. Restart the server for Python server changes. For button-controller or startup changes, rerun `bash scripts/install-autostart.sh` and reboot. The installer copies the GPIO controller to a root-owned location for the service to use; copying the source file alone will not update the running service.

## Verifying a Deployment

Check the actual server before rebooting:

```bash
sudo systemctl restart wahoo-server
curl -s http://127.0.0.1:8000/api/dino/build
curl -s 'http://127.0.0.1:8000/home/?v=070' | grep -E 'dino-logo|data-dino-button-guide'
curl -s http://127.0.0.1:8000/apps/wahoo-timer/ | grep 'data-dino-button-guide'
grep -nE 'pcmanfm|wf-panel' /etc/xdg/labwc/autostart
```

The build should report 0.7, both pages should contain all five guide labels, and the desktop launchers should be commented out before rebooting. After boot, `pgrep -af 'pcmanfm|wf-panel-pi'` should not show the normal desktop or panel running. Use `Ctrl+Alt+T` (with a connected keyboard) or SSH for maintenance.

### Windows line endings

The repository's `.gitattributes` keeps scripts and service/theme files LF. Prefer transferring an update ZIP and extracting it directly on the Pi to preserve those bytes. If the installer itself errors with an invalid Bash option, repair the script files once, then rerun:

```bash
find scripts -type f \( -name '*.sh' -o -name '*.py' -o -name '*.service' -o -name '*.plymouth' -o -name '*.script' \) -exec sed -i 's/\r$//' {} +
bash scripts/install-autostart.sh
```

## Testing

**Test on Windows/Mac:** Run `python server.py` (or `python3 server.py`) and open http://127.0.0.1:8000/startup/ to test the warm-up and automatic transition, or http://127.0.0.1:8000/home/ to open the launcher directly.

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

This disables both services, restores the previous Plymouth theme, boot parameters, desktop panel, wallpaper, regular cursor settings and original labwc power-key binding. It removes the DINO-specific shutdown authorization if unchanged. The installer stores original boot settings in `/var/lib/dino-boot/state.json` and retains a restored copy in `last-restored.json`. If the boot files were independently edited since installation, the helper refuses to overwrite those newer edits; reconcile the files with the saved settings before retrying. SSH still works in kiosk mode. Before making boot changes, back up your SD card. If SSH is unavailable after a boot issue, use another computer to copy `config.txt.dino-backup` over `config.txt` and `cmdline.txt.dino-backup` over `cmdline.txt` on the boot partition (these are first-install recovery copies). The original Plymouth theme can then be restored using the documented disable script once the Pi is accessible.
