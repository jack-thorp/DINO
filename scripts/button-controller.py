"""Translate physical buttons or SSH input into keyboard events 1-5."""
import argparse
import os
import time
import subprocess
from contextlib import ExitStack
from queue import Queue, Empty

from evdev import UInput, ecodes as e

# Keyboard Button number -> BCM GPIO
PINS = {
    1: 17, 
    2: 27, 
    3: 22, 
    4: 23, 
    5: 24
}
SHUTDOWN_HOLD_SECONDS = 5
KEYS = {i: getattr(e, f'KEY_{i}') for i in PINS}

def press_key(ui, number):
    print(f'Button {number} -> KEY_{number}', flush=True)
    ui.write(e.EV_KEY, KEYS[number], 1)
    ui.syn()
    try:
        time.sleep(0.1)
    finally:
        ui.write(e.EV_KEY, KEYS[number], 0)
        ui.syn()


def ssh_mode(ui):
    print('Keyboard Controller: 1-5 (q to quit)')
    while True:
        choice = input('Button: ').strip()
        if choice == 'q':
            return
        if choice in ('1', '2', '3', '4', '5'):
            press_key(ui, int(choice))


def gpio_mode(ui):
    # Use the GPIO
    os.environ['GPIOZERO_PIN_FACTORY'] = 'lgpio'
    from gpiozero import Button

    events = Queue()
    with ExitStack() as stack:
        buttons = {}
        for number, pin in PINS.items():
            buttons[number] = stack.enter_context(
                Button(pin, pull_up=True, bounce_time=0.05)
            )

        def callback(number, pressed):
            def handle():
                events.put((number, pressed, time.monotonic()))
            return handle

        for number, button in buttons.items():
            button.when_pressed = callback(number, True)
            button.when_released = callback(number, False)

        print('GPIO controller ready. Ctrl+C to exit.', flush=True)

        for number, button in buttons.items():
            print(f'Button {number}: GPIO {PINS[number]} '
                  f'({"pressed" if button.is_pressed else "released"})', flush=True)

        home_started = None
        shutdown_sent = False

        while True:
            try:
                number, pressed, stamp = events.get(timeout=0.05)
            except Empty:
                number = None

            if number == 1:
                if pressed and home_started is None and not shutdown_sent:
                    home_started = stamp
                elif not pressed:
                    if home_started is not None and not shutdown_sent:
                        if stamp - home_started < SHUTDOWN_HOLD_SECONDS:
                            press_key(ui, 1)
                        else:
                            shutdown_sent = True
                    home_started = None

            elif number is not None and pressed and not shutdown_sent:
                press_key(ui, number)

            if (home_started is not None and not shutdown_sent
                    and time.monotonic() - home_started >= SHUTDOWN_HOLD_SECONDS
                    and buttons[1].is_pressed):
                shutdown_sent = True
                
            if shutdown_sent:
                print('Button 1 held: shutting down safely.', flush=True)
                try:
                    subprocess.run(['/usr/bin/systemctl', 'poweroff'], check=True)
                except (OSError, subprocess.CalledProcessError) as exc:
                    print(f'Shutdown failed: {exc}', flush=True)
                    home_started = None
                    shutdown_sent = False
                    continue
                while True:
                    time.sleep(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--gpio', action='store_true', help='Use physical GPIO buttons instead of SSH input')
    args = parser.parse_args()
    try:
        # Advertise a full keyboard, as in the original controller
        with UInput({e.EV_KEY: list(range(1, 59))}, name='Wahoo Keyboard') as ui:
            time.sleep(2)  # Allow the desktop to register the virtual keyboard
            if args.gpio:
                gpio_mode(ui)
            else:
                ssh_mode(ui)
    except (KeyboardInterrupt, EOFError):
        print('\nController stopped.')


if __name__ == '__main__':
    main()
