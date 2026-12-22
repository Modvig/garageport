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
npm --prefix cloud install
npx --prefix cloud wrangler login
npx --prefix cloud wrangler kv namespace create OAUTH_KV
```

Put the KV id into `cloud/wrangler.jsonc`.

Set Worker secrets:

```bash
npx --prefix cloud wrangler secret put DEVICE_TOKEN
npx --prefix cloud wrangler secret put OWNER_PASSPHRASE
```

Deploy:

```bash
npm --prefix cloud run deploy
```

The deploy script sets `MCP_RESOURCE` to `https://garageport.michael-modvig.workers.dev/mcp`. Put `https://garageport.michael-modvig.workers.dev` in `.env` as `WORKER_URL`.

## 3. Firmware

```bash
pio run -d firmware
pio run -d firmware -t upload
pio device monitor -d firmware
```

The ESP32 should join `IoT`, poll `/device/poll`, and log dry-run pulses.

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
