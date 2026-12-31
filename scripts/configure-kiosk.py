"""Internal setup helper: preserve unrelated settings, migrate tested Pi fixes"""
from datetime import datetime
from pathlib import Path
import re
import shutil
import shlex
import sys
import struct
import xml.etree.ElementTree as ET

LAUNCH = f"bash {shlex.quote(str(Path(__file__).resolve().parent / 'start-kiosk.sh'))} &"
LEGACY_LAUNCH = re.compile(r'bash /[^\s]+/Wahoo-Timer/scripts/start-kiosk\.sh &')
HIDE = '(sleep 10; wtype -M alt -M logo h -m logo -m alt) &'  # migrate old entry
HIDE_EARLY = 'wtype -M alt -M logo h -m logo -m alt || true'
BLACK = "swaybg -c '#000000' &"  # migrate legacy entry
SPLASH_PATH = Path(__file__).resolve().parent.parent / 'images' / 'DINO startup.png'
SPLASH = f"swaybg -i {shlex.quote(str(SPLASH_PATH))} -m contain -c '#000000' &"
LEGACY_SPLASH = re.compile(r"^swaybg -i .*/Wahoo-Timer/images/DINO startup\.png['\"]? -m contain -c '#000000' &$")
DESKTOP = '/usr/bin/lwrespawn /usr/bin/pcmanfm --desktop --profile LXDE-pi &'
DESKTOP_MARK = '# Wahoo disabled desktop: '
ENV_BEGIN = '# Wahoo invisible cursor begin'
ENV_END = '# Wahoo invisible cursor end'
PANEL = '/usr/bin/lwrespawn /usr/bin/wf-panel-pi &'
PANEL_MARK = '# Wahoo disabled panel: '
KEY = '    <keybind key="A-W-h">\n      <action name="HideCursor" />\n    </keybind>\n'
IDLE = re.compile(r"\s*(?:/usr/bin/)?swayidle\s+-w\s+timeout\s+\d+\s+'wlopm --off \\?\*'\s+resume\s+'wlopm --on \\?\*'\s*&\s*")
MARKERS = {'# Wahoo Timer kiosk', '# Wahoo display idle timeout', '# Wahoo hide cursor', '# Wahoo black background', '# DINO startup background'}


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
        if stripped in MARKERS or stripped in (LAUNCH, HIDE, HIDE_EARLY, BLACK, SPLASH) or LEGACY_SPLASH.fullmatch(stripped) or LEGACY_LAUNCH.fullmatch(stripped) or IDLE.fullmatch(line):
            continue
        if timeout is not None and not stripped.startswith('#') and re.search(r'\bswayidle\b', line):
            raise SystemExit('Unrecognized swayidle entry; inspect user autostart before changing it.')
        kept.append(line)
    if timeout is not None:
        kept = ['# Wahoo hide cursor', HIDE_EARLY, '# DINO startup background', SPLASH] + kept
        kept += ['# Wahoo Timer kiosk', LAUNCH, '# Wahoo display idle timeout',
                 f"swayidle -w timeout {timeout} 'wlopm --off \\*' resume 'wlopm --on \\*' &"]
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
    cursor_theme(home, system_rc.parent / 'environment', timeout is not None)


def cursor_theme(home, system_environment, enable):
    environment = home / '.config/labwc/environment'
    if not enable and not environment.exists():
        return
    text = environment.read_text() if environment.exists() else (
        system_environment.read_text() if system_environment.exists() else '')
    text = re.sub(r'(?ms)^' + re.escape(ENV_BEGIN) + r'\n.*?^' + re.escape(ENV_END) + r'\n?', '', text).rstrip() + '\n'
    if not enable and not text.strip():
        text = ''
    if enable:
        theme = home / '.icons/WahooInvisible'
        cursors = theme / 'cursors'
        cursors.mkdir(parents=True, exist_ok=True)
        update(theme / 'index.theme', '[Icon Theme]\nName=Wahoo Invisible\nComment=Transparent kiosk cursor\n')
        size = 24
        kind = 0xfffd0002
        image = struct.pack('<7I', 0x72756358, 16, 0x10000, 1, kind, size, 28)
        image += struct.pack('<9I', 36, kind, size, 1, size, size, 0, 0, 0)
        image += bytes(size * size * 4)
        names = ('default left_ptr arrow top_left_arrow right_ptr crosshair cross hand hand1 hand2 pointer '
                 'text xterm ibeam wait watch progress left_ptr_watch help question_arrow not-allowed '
                 'forbidden no-drop move fleur grab grabbing all-scroll size_all size_ver size_hor '
                 'n-resize s-resize e-resize w-resize ne-resize nw-resize se-resize sw-resize '
                 'ns-resize ew-resize nesw-resize nwse-resize col-resize row-resize top_side bottom_side '
                 'left_side right_side top_left_corner top_right_corner bottom_left_corner bottom_right_corner '
                 'sb_h_double_arrow sb_v_double_arrow circle pirate plus pencil').split()
        for name in names:
            path = cursors / name
            if not path.exists() or path.read_bytes() != image:
                path.write_bytes(image)
        text = text.rstrip() + '\n\n' + ENV_BEGIN + '\nXCURSOR_THEME=WahooInvisible\n' + ENV_END + '\n'
    update(environment, text)


def panel_settings(path, enable):
    lines = path.read_text().splitlines(keepends=True)
    found = False
    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped in (DESKTOP, '# ' + DESKTOP, DESKTOP_MARK + DESKTOP):
            lines[i] = (DESKTOP if enable else DESKTOP_MARK + DESKTOP) + '\n'
        if stripped in (PANEL, '# ' + PANEL, PANEL_MARK + PANEL):
            found = True
            lines[i] = (PANEL if enable else PANEL_MARK + PANEL) + '\n'
    if not found:
        raise SystemExit('Expected wf-panel-pi startup entry not found; inspect system autostart.')
    if not enable and not any(line.strip() == DESKTOP_MARK + DESKTOP for line in lines):
        print('Note: standard PCManFM desktop entry not found; verify no wallpaper/desktop icons appear on boot.')
    update(path, ''.join(lines))


if __name__ == '__main__':
    if sys.argv[1] == 'user':
        user_settings(Path.home(), Path('/etc/xdg/labwc/rc.xml'), None if sys.argv[2] == 'disable' else int(sys.argv[2]))
    elif sys.argv[1] == 'panel':
        panel_settings(Path('/etc/xdg/labwc/autostart'), sys.argv[2] == 'enable')
    else:
        raise SystemExit('Unknown setup mode')
