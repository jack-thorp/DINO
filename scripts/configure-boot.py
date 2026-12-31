"""Install or restore the quiet DINO boot splash on Raspberry Pi OS.

Keep original boot files and the original Plymouth theme. Preserve the root,
filesystem, video and other unrelated kernel parameters. Never overwrite boot
files changed independently since installation.
"""
import json
import os
from pathlib import Path
import subprocess
import sys

PROJECT = Path(__file__).resolve().parent.parent
STATE = Path("/var/lib/dino-boot")
THEME = Path("/usr/share/plymouth/themes/dino")
CONFIG_MARKER = "# DINO quiet boot (managed)"
MANAGED = {
    "quiet", "splash", "nosplash", "loglevel", "logo.nologo",
    "systemd.show_status", "vt.global_cursor_default",
    "plymouth.ignore-serial-consoles",
}


def boot_files():
    for directory in (Path("/boot/firmware"), Path("/boot")):
        config, cmdline = directory / "config.txt", directory / "cmdline.txt"
        if config.is_file() and cmdline.is_file():
            return config, cmdline
    raise SystemExit("No Raspberry Pi boot configuration found.")


def quiet_config(text):
    if CONFIG_MARKER in text:
        raise ValueError("Unexpected existing DINO boot marker; inspect config.txt.")
    # Add an unconditional firmware setting without deleting existing sections.
    return text.rstrip() + f"\n\n{CONFIG_MARKER}\n[all]\ndisable_splash=1\n"


def quiet_cmdline(text):
    lines = text.splitlines()
    if len(lines) != 1 or not lines[0].strip():
        raise ValueError("cmdline.txt must contain exactly one nonempty line.")
    arguments = []
    for token in lines[0].split():
        if token.split("=", 1)[0] in MANAGED:
            continue
        # Keep boot console output away from the graphical login VT.
        if token in ("console=tty0", "console=tty1"):
            token = "console=tty3"
        arguments.append(token)
    # Ensure that the surviving command line still contains its root device.
    if not any(arg.startswith("root=") for arg in arguments):
        raise ValueError("No root= parameter; refusing to edit cmdline.txt.")
    if not any(arg.startswith("console=tty") for arg in arguments):
        arguments.append("console=tty3")
    arguments.extend(["quiet", "splash", "loglevel=3", "logo.nologo",
                      "systemd.show_status=false", "vt.global_cursor_default=0",
                      "plymouth.ignore-serial-consoles"])
    return " ".join(arguments) + "\n"


def current_theme():
    result = subprocess.run(["plymouth-set-default-theme"], check=True,
                            text=True, capture_output=True).stdout.strip()
    if not result or "\n" in result:
        raise RuntimeError("Cannot determine current Plymouth theme.")
    return result


def set_theme(name):
    # Rebuild the initramfs so Plymouth has the new theme from early boot.
    subprocess.run(["plymouth-set-default-theme", "-R", name], check=True)


def write_if_changed(path, content):
    if path.read_text() != content:
        path.write_text(content)


def load_state(config, cmdline):
    state = json.loads((STATE / "state.json").read_text())
    if state["config_path"] != str(config) or state["cmdline_path"] != str(cmdline):
        raise RuntimeError("Boot partition location has changed; inspect the saved backup.")
    return state


def validate_current(config, cmdline, state):
    for path, original, updated in (
        (config, "config_original", "config_updated"),
        (cmdline, "cmdline_original", "cmdline_updated"),
    ):
        if path.read_text() not in (state[original], state[updated]):
            raise RuntimeError(f"{path} changed outside DINO. Refusing to overwrite it. "
                               f"Original configuration is in {STATE}/state.json.")


def install(config, cmdline):
    previous_theme = current_theme()
    if (STATE / "state.json").exists():
        state = load_state(config, cmdline)
        validate_current(config, cmdline, state)
    else:
        if previous_theme == "dino":
            raise RuntimeError("DINO Plymouth theme already active without a backup.")
        initial_config, initial_cmdline = config.read_text(), cmdline.read_text()
        state = {
            "config_path": str(config), "cmdline_path": str(cmdline),
            "config_original": initial_config, "cmdline_original": initial_cmdline,
            "config_updated": quiet_config(initial_config),
            "cmdline_updated": quiet_cmdline(initial_cmdline),
            "previous_theme": previous_theme,
        }
        STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
        (STATE / "state.json").write_text(json.dumps(state, indent=2) + "\n")
        # Recovery copies on the FAT boot partition can also be read on a Mac.
        for path, content in ((config, initial_config), (cmdline, initial_cmdline)):
            backup = path.with_name(path.name + ".dino-backup")
            if not backup.exists():
                backup.write_text(content)
    # Root-owned theme assets; do not point initramfs at a user-writable path.
    THEME.mkdir(mode=0o755, parents=True, exist_ok=True)
    assets_changed = False
    for source, filename in [
        (PROJECT / "scripts/plymouth/dino.plymouth", "dino.plymouth"),
        (PROJECT / "scripts/plymouth/dino.script", "dino.script"),
        (PROJECT / "images/DINO startup.png", "startup.png"),
    ]:
        target = THEME / filename
        # Normalize theme text even when a Windows checkout was copied by SCP.
        content = (source.read_text(encoding="utf-8-sig").encode("utf-8")
                   if source.suffix in {".plymouth", ".script"} else source.read_bytes())
        if not target.exists() or target.read_bytes() != content:
            target.write_bytes(content)
            assets_changed = True
        target.chmod(0o644)
    before_config, before_cmdline = config.read_text(), cmdline.read_text()
    if (previous_theme == "dino" and not assets_changed
            and before_config == state["config_updated"]
            and before_cmdline == state["cmdline_updated"]):
        print("DINO quiet boot already configured; no initramfs rebuild needed.")
        return
    try:
        write_if_changed(config, state["config_updated"])
        write_if_changed(cmdline, state["cmdline_updated"])
        set_theme("dino")
    except Exception:
        write_if_changed(config, before_config)
        write_if_changed(cmdline, before_cmdline)
        set_theme(previous_theme)
        raise
    print("DINO quiet boot installed. Original settings saved in", STATE)


def restore(config, cmdline):
    if not (STATE / "state.json").exists():
        print("No DINO boot changes to restore.")
        return
    state = load_state(config, cmdline)
    validate_current(config, cmdline, state)
    before_config, before_cmdline = config.read_text(), cmdline.read_text()
    previous_theme = current_theme()
    try:
        write_if_changed(config, state["config_original"])
        write_if_changed(cmdline, state["cmdline_original"])
        set_theme(state["previous_theme"])
    except Exception:
        write_if_changed(config, before_config)
        write_if_changed(cmdline, before_cmdline)
        set_theme(previous_theme)
        raise
    # Retain a copy of the initial settings for future troubleshooting.
    (STATE / "state.json").rename(STATE / "last-restored.json")
    print("Original boot configuration and Plymouth theme restored.")


def main():
    if os.geteuid() != 0:
        raise SystemExit("Use the DINO install/disable script as the desktop user.")
    model = Path("/proc/device-tree/model")
    if not model.is_file() or "Raspberry Pi" not in model.read_text():
        raise SystemExit("Quiet boot setup is intended only for Raspberry Pi OS hardware.")
    if len(sys.argv) != 2 or sys.argv[1] not in ("install", "disable"):
        raise SystemExit("Expected install or disable.")
    if sys.argv[1] == "install":
        install(*boot_files())
    elif (STATE / "state.json").exists():
        restore(*boot_files())
    else:
        print("No DINO boot changes to restore.")


if __name__ == "__main__":
    main()
