# Setup

## 1. Secrets

```bash
cp .env.example .env
```

Fill in:

- `WIFI_SSID` / `WIFI_PASSWORD` for a 2.4 GHz Wi-Fi network
- `DEVICE_TOKEN` as a long random string
- `OWNER_PASSPHRASE` as a second long random string
- `SHORTCUTS_TOKEN` as a third long random string
- `DRY_RUN=1` until the live test
- `HUMAN_CONFIRMATION=0` to pulse immediately, or `1` to require owner confirmation on `/confirm`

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
npx wrangler secret put SHORTCUTS_TOKEN
```

Deploy from the repo root:

```bash
npm run cloud:deploy
```

Copy the `*.workers.dev` URL Wrangler prints into `.env` as `WORKER_URL`, with no trailing slash. `WORKER_URL` must start with `https://`. Then deploy again so `MCP_RESOURCE` becomes `https://<your-worker-host>/mcp`.

For local Worker runs, put `DEVICE_TOKEN`, `OWNER_PASSPHRASE`, and `SHORTCUTS_TOKEN` in `cloud/.dev.vars` as well.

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

To see or revoke authorized MCP clients, open `https://<worker-host>/access` and enter the owner passphrase. Five failed passphrase attempts lock consent and the access page for 15 minutes.

Set `HUMAN_CONFIRMATION=1` in `.env` and deploy again if a pulse should wait for you. The assistant or Shortcut then returns a `/confirm` link. Open it, enter the owner passphrase, and confirm. The ESP32 cannot fetch the pulse until that succeeds. Leave `HUMAN_CONFIRMATION=0` for immediate pulses, including in-car use.

## 5. Apple Shortcuts and Siri

Shortcuts call the Worker over HTTPS. Siri runs those shortcuts by name. This does not need a native iOS app.

Create `SHORTCUTS_TOKEN` as its own secret. Do not reuse `DEVICE_TOKEN` or `OWNER_PASSPHRASE`. Put the same value in `.env`, in `cloud/.dev.vars` for local Worker runs, and in the Worker with `npx wrangler secret put SHORTCUTS_TOKEN`. Then deploy again.

The Shortcuts API expects:

- `Authorization: Bearer <SHORTCUTS_TOKEN>`
- `GET https://<worker-host>/api/status`
- `POST https://<worker-host>/api/pulse`

Each JSON reply includes a `spoken` string that Shortcuts can show or speak. A pulse is the same wall-button impulse as MCP: it may open, stop, or close the door. The reply never claims the door moved.

On the iPhone:

1. Open **Shortcuts** and create a shortcut named **Garage status**.
2. Add **Get Contents of URL**.
3. Set the URL to `https://<worker-host>/api/status`.
4. Set Method to **GET**.
5. Add header `Authorization` with value `Bearer <SHORTCUTS_TOKEN>`.
6. Add **Get Dictionary Value**, key `spoken`.
7. Add **Show Result** or **Speak Text** using that value.
8. In the shortcut details, add the Siri phrase `Garage status`.

Then create **Pulse garage**:

1. Add **Ask for Confirmation** with the prompt `Pulse the garage opener?`
2. Add **Get Contents of URL**.
3. Set the URL to `https://<worker-host>/api/pulse`.
4. Set Method to **POST**.
5. Add header `Authorization` with value `Bearer <SHORTCUTS_TOKEN>`.
6. Speak or show the `spoken` value from the JSON reply.
7. In the shortcut details, add the Siri phrase `Pulse garage`.
8. Leave **Allow Running When Locked** off, so a locked phone cannot pulse the opener.

Ask Siri `Garage status` or `Pulse garage`. After a successful pulse, wait 60 seconds before pulsing again.

If `HUMAN_CONFIRMATION=1`, the pulse reply includes `confirmUrl`. Open that link and confirm before the ESP32 can fetch the command.

## 6. Device flash

The ESP32 firmware contains the Wi-Fi password and `DEVICE_TOKEN`. Anyone who can dump flash can read those values. After the live relay works, enable ESP32 flash encryption in Espressif release mode if the board is physically reachable. Flash encryption burns eFuses and is difficult to undo, so keep a serial backup plan and do it only on the installed board.

## 7. Live relay

After a successful dry-run:

1. Set `DRY_RUN=0` in `.env`.
2. Rebuild and flash the ESP32.
3. Keep a physical remote nearby for the first live pulse.
