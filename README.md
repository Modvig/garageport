# GaragePort

Voice and chat control for garage openers that accept a dry-contact impulse. Most residential units with a wall-button input work this way.

An MCP client or an Apple Shortcut calls a public TypeScript Worker on Cloudflare. The ESP32 stays on the home Wi-Fi, polls that Worker over HTTPS, and pulses a dry contact across the opener's impulse terminals. Any MCP-capable assistant can use the server, including Grok on Tesla when connectors are available in the car. Siri can run the same pulse and status actions through Shortcuts.

## What you need

- ESP32 DevKit
- 3.3 V optocoupled relay, or a PC817 used as a dry contact
- Cloudflare account
- An MCP client such as Grok, Claude, or ChatGPT, or an iPhone with Shortcuts
- USB data cable

## Setup

1. Copy `.env.example` to `.env` and fill in Wi-Fi, tokens, and the Worker URL.
2. Install cloud dependencies and start the Worker locally:

```bash
npm install
npm run cloud:dev
```

3. Build firmware (dry-run is the default):

```bash
pio run -d firmware
```

4. Plug in the ESP32 with a data cable, confirm a USB serial port exists, then flash:

```bash
pio device list
pio run -d firmware -t upload
pio device monitor -d firmware
```

See [docs/setup.md](docs/setup.md).

5. Follow [docs/setup.md](docs/setup.md) to deploy, add an MCP connector or Apple Shortcuts, and only then wire the opener.

## Safety

- Unplug the opener before touching its control terminals.
- Never put ESP32 voltage on the opener terminals.
- Leave existing control wires in place until they are identified.
- Impulse is a toggle: open, stop, close.
- Without a door sensor, the system reports **pulse sent**, never that the door is open.
- First flashes stay in dry-run until a pulse has been proven end to end.

See [docs/wiring.md](docs/wiring.md) for a dry-contact hookup. Confirm your opener's impulse terminals in its manual.

## License

MIT. See [LICENSE](LICENSE).
