"""Internal setup helper: preserve unrelated settings, migrate tested Pi fixes."""
from datetime import datetime
from pathlib import Path
import re
import shutil
import shlex
import sys
import xml.etree.ElementTree as ET

LAUNCH = f"bash {shlex.quote(str(Path(__file__).resolve().parent / 'start-kiosk.sh'))} &"
LEGACY_LAUNCH = re.compile(r'bash /[^\s]+/Wahoo-Timer/scripts/start-kiosk\.sh &')
HIDE = '(sleep 10; wtype -M alt -M logo h -m logo -m alt) &'
PANEL = '/usr/bin/lwrespawn /usr/bin/wf-panel-pi &'
PANEL_MARK = '# Wahoo disabled panel: '
KEY = '    <keybind key="A-W-h">\n      <action name="HideCursor" />\n    </keybind>\n'
IDLE = re.compile(r"\s*(?:/usr/bin/)?swayidle\s+-w\s+timeout\s+\d+\s+'wlopm --off \\?\*'\s+resume\s+'wlopm --on \\?\*'\s*&\s*")
MARKERS = {'# Wahoo Timer kiosk', '# Wahoo display idle timeout', '# Wahoo hide cursor'}


def update(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        if path.read_text() == content:
            return
        backup = path.with_name(path.name + '.wahoo-backup.' + datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
        shutil.copy2(path, backup)
        print(f'Backup: {backup}')
    path.write_text(content)
    print(f'Updated: {path}')


def user_settings(home, system_rc, timeout=None):
    directory = home / '.config/labwc'
    autostart, rc = directory / 'autostart', directory / 'rc.xml'
    lines = autostart.read_text().splitlines() if autostart.exists() else []
    kept = []
    for line in lines:
        stripped = line.strip()
        if stripped in MARKERS or stripped in (LAUNCH, HIDE) or LEGACY_LAUNCH.fullmatch(stripped) or IDLE.fullmatch(line):
            continue
        if timeout is not None and not stripped.startswith('#') and re.search(r'\bswayidle\b', line):
            raise SystemExit('Unrecognized swayidle entry; inspect user autostart before changing it.')
        kept.append(line)
    if timeout is not None:
        kept += ['# Wahoo Timer kiosk', LAUNCH, '# Wahoo display idle timeout',
                 f"swayidle -w timeout {timeout} 'wlopm --off \\*' resume 'wlopm --on \\*' &",
                 '# Wahoo hide cursor', HIDE]
    text = rc.read_text() if rc.exists() else system_rc.read_text()
    # Remove obsolete settings from earlier experiments, and our exact shortcut.
    text = re.sub(r'(?m)^\s*<hideCursor(?:Delay)?>[^<]*</hideCursor(?:Delay)?>[ \t]*\n', '', text)
    text = text.replace(KEY, '')
    if timeout is not None:
        if re.search(r'<keybind\b[^>]*\bkey=[\"\']A-W-h[\"\']', text):
            raise SystemExit('Alt+Super+H is already bound; inspect rc.xml before continuing.')
        if text.count('<keyboard>') != 1:
            raise SystemExit('Unexpected labwc keyboard configuration.')
        text = text.replace('<keyboard>\n', '<keyboard>\n' + KEY, 1)
        if KEY not in text: raise SystemExit('Could not insert cursor shortcut.')
    ET.fromstring(text)  # Validate XML before writing anything.
    if timeout is not None or rc.exists(): update(rc, text)
    if timeout is not None or autostart.exists(): update(autostart, '\n'.join(kept).rstrip() + '\n')


def panel_settings(path, enable):
    lines = path.read_text().splitlines(keepends=True)
    found = False
    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped in (PANEL, '# ' + PANEL, PANEL_MARK + PANEL):
            found = True
            lines[i] = (PANEL if enable else PANEL_MARK + PANEL) + '\n'
    if not found:
        raise SystemExit('Expected wf-panel-pi startup entry not found; inspect system autostart.')
    update(path, ''.join(lines))


if __name__ == '__main__':
    if sys.argv[1] == 'user':
        user_settings(Path.home(), Path('/etc/xdg/labwc/rc.xml'), None if sys.argv[2] == 'disable' else int(sys.argv[2]))
    elif sys.argv[1] == 'panel':
        panel_settings(Path('/etc/xdg/labwc/autostart'), sys.argv[2] == 'enable')
    else:
        raise SystemExit('Unknown setup mode')
