# Currently used for SSH testing

from evdev import UInput, ecodes as e
import time

# Grab numbers 1-5 keys
keys = {str(i): getattr(e, f'KEY_{i}') for i in range(1, 6)}

# Creates a virtual keyboard for the Raspberry Pi
with UInput({e.EV_KEY: list(range(1, 59))}, name='Test Keyboard') as ui:

    time.sleep(2) #added so OS can register virtual keyboard

    print('Keyboard Controller: 1-5, q to quit')

    # while in terminal, continously listen for input
    while True:

        choice = input('Button: ').strip()
        if choice == 'q': break #exit keyboard controller

        if choice in keys:
            #simulate pressing corresponding keyboard key (1 = press)
            ui.write(e.EV_KEY, keys[choice], 1)
            ui.syn()

            #hold key down for a tiny period
            time.sleep(0.1)

            #simulate releasing corresponding keyboard key (0 = release)
            ui.write(e.EV_KEY, keys[choice], 0)
            ui.syn()
