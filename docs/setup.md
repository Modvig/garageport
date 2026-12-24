# Setup

## 1. Secrets

```bash
cp .env.example .env
```

Fill in:

- `WIFI_SSID` / `WIFI_PASSWORD` for a 2.4 GHz Wi-Fi network
- `DEVICE_TOKEN` as a long random string
- `OWNER_PASSPHRASE` as a second long random string
- `DRY_RUN=1` until the live test

Generate tokens with:

```bash
openssl rand -hex 32
```

## 2. Cloudflare Worker

```bash
npm install
cd cloud
npx wrangler login
npx wrangler kv namespace create OAUTH_KV
```

Put the KV id into `cloud/wrangler.jsonc`.

Set Worker secrets:

```bash
npx wrangler secret put DEVICE_TOKEN
npx wrangler secret put OWNER_PASSPHRASE
```

Deploy from the repo root:

```bash
npm run cloud:deploy
```

Copy the `*.workers.dev` URL Wrangler prints into `.env` as `WORKER_URL`, with no trailing slash. Then deploy again so `MCP_RESOURCE` becomes `https://<your-worker-host>/mcp`.

## 3. Firmware

From the repo root, with PlatformIO on your `PATH`:

```bash
pio run -d firmware
```

Plug the ESP32 in with a **data** USB cable. Charge-only cables power the board and never create a serial port.

Find the board:

```bash
pio device list
```

The ESP32 usually shows up as one of:

- `/dev/cu.usbserial-*`, `/dev/cu.wchusbserial*`, `/dev/cu.SLAB_USBtoUART`, or `/dev/cu.usbmodem*` on macOS
- `/dev/ttyUSB*` or `/dev/ttyACM*` on Linux
- a `COM` port on Windows

Ignore Bluetooth serial ports. PlatformIO can auto-pick the first serial port it sees, including those.

If no USB serial device appears, the computer does not see the ESP32. Try another cable, another USB port, and hold **BOOT** while plugging in. Cheap ESP32 boards with a CH340 or CP2102 chip sometimes need that chip's driver before a serial device appears.

Flash and watch logs:

```bash
pio run -d firmware -t upload
pio device monitor -d firmware
```

Exit the monitor with `Ctrl+C`. The ESP32 should join the Wi-Fi network from `.env`, poll `/device/poll`, and log dry-run pulses.

## 4. MCP connector

Add `https://<worker-host>/mcp` as a custom MCP connector in your assistant, then complete the owner passphrase consent page.

Grok:

1. Open [grok.com/connectors](https://grok.com/connectors).
2. Choose **New Connector**, then **Custom**.
3. Enter `https://<worker-host>/mcp`.
4. Complete the owner passphrase consent page.
5. For in-car use, sign into the same Grok account in the Tesla.
6. Ask Grok to pulse the garage while watching the door.

Connectors need a signed-in Grok account in the car. Tesla lists software 2026.26 or later for connectors.

Other MCP clients use the same `/mcp` URL and the same owner passphrase consent page.

## 5. Live relay

After a successful dry-run:

1. Set `DRY_RUN=0` in `.env`.
2. Rebuild and flash the ESP32.
3. Keep a physical remote nearby for the first live pulse.
