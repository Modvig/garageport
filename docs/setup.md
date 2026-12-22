# Setup

## 1. Secrets

```bash
cp .env.example .env
```

Fill in:

- `WIFI_SSID` / `WIFI_PASSWORD` for the 2.4 GHz `IoT` network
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

The deploy script sets `MCP_RESOURCE` to `https://garageport.michael-modvig.workers.dev/mcp`. Put `https://garageport.michael-modvig.workers.dev` in `.env` as `WORKER_URL`.

## 3. Firmware

`pio` is installed at `~/.local/bin/pio`. From the repo root:

```bash
cd /Users/michaelmodvig/Code/garageport
pio run -d firmware
```

Plug the ESP32 in with a **data** USB cable. Charge-only cables power the board and never create a serial port.

Find the board:

```bash
ls /dev/cu.usb*
pio device list
```

The ESP32 shows up as one of:

- `/dev/cu.usbserial-*`
- `/dev/cu.wchusbserial*`
- `/dev/cu.SLAB_USBtoUART`
- `/dev/cu.usbmodem*`

Ignore Bluetooth ports such as `/dev/cu.MichaelsHeadphones` and `/dev/cu.Bluetooth-Incoming-Port`. macOS keeps those even when the headphones are disconnected. PlatformIO auto-picks the first serial port it sees, which is why upload tried the headphones.

If `ls /dev/cu.usb*` prints `no matches found`, the Mac does not see the ESP32. Try another cable, another USB-C port, and hold **BOOT** while plugging in. Cheap ESP32 boards with a CH340 or CP2102 chip sometimes need that chip's macOS driver before a `cu.usb*` device appears.

Flash and watch logs:

```bash
pio run -d firmware -t upload
pio device monitor -d firmware
```

Exit the monitor with `Ctrl+C`. The ESP32 should join `IoT`, poll `/device/poll`, and log dry-run pulses.

## 4. Grok connector

1. Open [grok.com/connectors](https://grok.com/connectors).
2. Choose **New Connector**, then **Custom**.
3. Enter `https://<worker-host>/mcp`.
4. Complete the owner passphrase consent page.
5. Sign into the same Grok account in the Tesla.
6. Ask Grok to pulse the garage while watching the door.

Connectors need a signed-in Grok account in the car. Tesla lists software 2026.26 or later for connectors.

## 5. Live relay

After a successful dry-run:

1. Set `DRY_RUN=0` in `.env`.
2. Rebuild and flash the ESP32.
3. Keep a physical remote nearby for the first live pulse.
