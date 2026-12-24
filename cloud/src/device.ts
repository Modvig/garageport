import { bearerToken, timingSafeEqual } from "./crypto";
import { parseDeviceAck } from "./device-ack";
import { garageHub } from "./hub";

function unauthorized(): Response {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

function deviceAuthorized(request: Request, env: Env): boolean {
  const token = bearerToken(request);
  if (!token || !env.DEVICE_TOKEN) return false;
  return timingSafeEqual(token, env.DEVICE_TOKEN);
}

export async function handleDeviceRequest(
  request: Request,
  env: Env,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/device/")) return null;
  if (!deviceAuthorized(request, env)) return unauthorized();

  const hub = garageHub(env);

  if (url.pathname === "/device/poll" && request.method === "GET") {
    return Response.json(await hub.poll());
  }

  if (url.pathname === "/device/ack" && request.method === "POST") {
    let parsed: unknown;
    try {
      parsed = await request.json();
    } catch {
      return Response.json({ error: "invalid_ack" }, { status: 400 });
    }
    const body = parseDeviceAck(parsed);
    if (!body) {
      return Response.json({ error: "invalid_ack" }, { status: 400 });
    }
    const status = await hub.ack(body);
    return Response.json(status);
  }

  if (url.pathname === "/device/status" && request.method === "GET") {
    return Response.json(await hub.status());
  }

  return Response.json({ error: "not_found" }, { status: 404 });
}
