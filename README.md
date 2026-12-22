# GaragePort

Voice control for a Lindab / Marantec Comfort 50/60 garage opener.

Tesla Grok calls a public TypeScript MCP server on Cloudflare. The ESP32 stays on the home `IoT` Wi-Fi, polls that server over HTTPS, and pulses a dry contact across opener terminals **1** and **2**.

Deployed Worker: `https://garageport.michael-modvig.workers.dev`  
MCP endpoint: `https://garageport.michael-modvig.workers.dev/mcp`

## What you need

- ESP32 DevKit
- 3.3 V optocoupled relay, or a PC817 used as a dry contact
- Cloudflare account
- Grok account signed in on the Tesla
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
cd /Users/michaelmodvig/Code/garageport
pio run -d firmware
```

4. Plug in the ESP32 with a data cable, confirm a `/dev/cu.usb*` port exists, then flash:

```bash
ls /dev/cu.usb*
pio run -d firmware -t upload
pio device monitor -d firmware
```

Ignore Bluetooth ports such as `/dev/cu.MichaelsHeadphones`. See [docs/setup.md](docs/setup.md).

5. Follow [docs/setup.md](docs/setup.md) to deploy, add the Grok connector, and only then wire the opener.

## Safety

- Unplug the opener before touching XB03.
- Never put ESP32 voltage on the opener terminals.
- Leave existing wires on terminals 1 and 3 in place until they are identified.
- Impulse is a toggle: open, stop, close.
- Without a door sensor, the system reports **pulse sent**, never that the door is open.
- First flashes stay in dry-run until a pulse has been proven end to end.

See [docs/wiring.md](docs/wiring.md) for the Lindab terminals.
