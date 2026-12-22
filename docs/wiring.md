# Lindab / Marantec Comfort 50/60 wiring

The garage operator is a Lindab unit based on Marantec Comfort 50/60. Control terminals are on connector **XB03**.

| Terminal | Function |
| --- | --- |
| 1 | GND |
| 2 | Impulse |
| 3 | +24 V DC, max 50 mA |
| 4 | Stop circuit |
| 70 | GND |
| 71 | Photocell |

## Required contact

The opener expects a **potential-free normally-open** contact between terminals **1 and 2**. Closing that contact for about 400 ms is the same as pressing the wall impulse button.

Impulse sequence:

1. First pulse: door opens
2. Second pulse: door stops
3. Third pulse: door closes

## Do not

- Put 3.3 V, 5 V, 24 V, or mains onto XB03 from the ESP32 or relay coil supply
- Use terminal 3 as the trigger
- Disconnect the existing wires on terminals 1 and 3 until you know what they are
- Touch terminal 4 unless you are diagnosing a stop-circuit fault
- Wire the relay while the opener is powered

On the photographed unit, terminal 3 already has a brown wire and terminal 1 already has blue plus green/yellow. Leave those wires in place. Add the relay **in parallel** on terminals 1 and 2.

## Relay wiring

ESP32 side:

- Relay VCC to ESP32 5 V or 3.3 V, matching the relay board
- Relay GND to ESP32 GND
- Relay IN to GPIO 26 by default
- Keep a pulldown or use an active-low board so the contact stays open during boot and reset

Opener side, with the opener unplugged:

- Relay COM to terminal 1
- Relay NO to terminal 2
- Do not connect relay NC

Use 2-core low-voltage cable. Keep control wiring away from 230 V mains.

## Bench test order

1. Flash firmware in dry-run and confirm serial logs show a pulse without moving the relay.
2. Power the ESP32 and relay with the opener still disconnected from the relay. Confirm the relay clicks only during a pulse and stays open at boot.
3. Unplug the opener from mains.
4. Connect COM/NO across terminals 1 and 2, leaving existing wires in place.
5. Power the opener again.
6. Enable live relay mode only after dry-run succeeded end to end.

## Optional door sensor

A magnetic reed switch on a spare GPIO lets `garage_status` report open or closed. Without it, status can only say whether the ESP32 is online and whether a pulse was sent.
