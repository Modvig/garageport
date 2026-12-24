# Garage opener wiring

Most residential openers accept a **potential-free normally-open** contact on the wall-button or impulse terminals. Closing that contact for about 400 ms is the same as pressing the wall button.

Confirm the impulse terminals in your opener's manual before wiring. Labels vary by brand.

## Impulse sequence

On many openers the wall button is a toggle:

1. First pulse: door opens
2. Second pulse: door stops
3. Third pulse: door closes

## Do not

- Put 3.3 V, 5 V, 24 V, or mains onto the opener control terminals from the ESP32 or relay coil supply
- Use a power or accessory terminal as the trigger
- Disconnect existing control wires until you know what they are
- Wire the relay while the opener is powered

Leave existing wires in place. Add the relay **in parallel** across the impulse terminals.

## Relay wiring

ESP32 side:

- Relay VCC to ESP32 5 V or 3.3 V, matching the relay board
- Relay GND to ESP32 GND
- Relay IN to GPIO 26 by default
- Keep a pulldown or use an active-low board so the contact stays open during boot and reset. Firmware drives the safe level as early as it can, and the resistor or active-low board still has to cover the bootloader window.

Opener side, with the opener unplugged:

- Relay COM to one impulse terminal
- Relay NO to the other impulse terminal
- Do not connect relay NC

Use 2-core low-voltage cable. Keep control wiring away from mains.

## Example: Lindab / Marantec Comfort 50/60

One common layout uses connector **XB03**:

| Terminal | Function |
| --- | --- |
| 1 | GND |
| 2 | Impulse |
| 3 | +24 V DC, max 50 mA |
| 4 | Stop circuit |
| 70 | GND |
| 71 | Photocell |

On that unit the contact goes between terminals **1 and 2**. Do not use terminal 3 as the trigger, and leave terminal 4 alone unless you are diagnosing a stop-circuit fault.

## Bench test order

1. Flash firmware in dry-run and confirm serial logs show a pulse without moving the relay.
2. Power the ESP32 and relay with the opener still disconnected from the relay. Confirm the relay clicks only during a pulse and stays open at boot.
3. Unplug the opener from mains.
4. Connect COM/NO across the impulse terminals, leaving existing wires in place.
5. Power the opener again.
6. Enable live relay mode only after dry-run succeeded end to end.

## Optional door sensor

A magnetic reed switch on a spare GPIO lets `garage_status` report open or closed. Without it, status can only say whether the ESP32 is online and whether a pulse was sent.
