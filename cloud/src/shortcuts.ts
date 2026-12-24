import { confirmUrl, humanConfirmationEnabled } from "./confirmation";
import { bearerToken, timingSafeEqual } from "./crypto";
import { garageHub } from "./hub";
import {
  interpretPulseProgress,
  spokenPulseResult,
  spokenQueueError,
  spokenStatus,
  type PulseProgress,
} from "./shortcuts-replies";

const ACK_WAIT_MS = 4_000;
const ACK_POLL_MS = 250;

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function unauthorized(): Response {
  return json(
    {
      ok: false,
      error: "unauthorized",
      spoken: "GaragePort rejected the Shortcuts token.",
    },
    401,
  );
}

function shortcutsAuthorized(request: Request, env: Env): boolean {
  const token = bearerToken(request);
  if (!token || !env.SHORTCUTS_TOKEN) return false;
  return timingSafeEqual(token, env.SHORTCUTS_TOKEN);
}

async function waitForPulse(
  env: Env,
  commandId: string,
): Promise<PulseProgress> {
  const hub = garageHub(env);
  const deadline = Date.now() + ACK_WAIT_MS;
  let progress = interpretPulseProgress(commandId, await hub.status());

  while (progress.state === "pending" && Date.now() < deadline) {
    await scheduler.wait(ACK_POLL_MS);
    progress = interpretPulseProgress(commandId, await hub.status());
  }

  return progress;
}

export async function handleShortcutsRequest(
  request: Request,
  env: Env,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  if (!shortcutsAuthorized(request, env)) return unauthorized();

  const hub = garageHub(env);

  if (url.pathname === "/api/status" && request.method === "GET") {
    const status = await hub.status();
    return json({
      ok: true,
      spoken: spokenStatus(status),
      ...status,
    });
  }

  if (url.pathname === "/api/pulse" && request.method === "POST") {
    if (humanConfirmationEnabled(env.HUMAN_CONFIRMATION)) {
      const requested = await hub.requestConfirm();
      if (!requested.ok) {
        return json(
          {
            ok: false,
            error: requested.error,
            spoken: spokenQueueError(requested.error),
          },
          409,
        );
      }
      const urlToConfirm = confirmUrl(env.MCP_RESOURCE, requested.confirmId);
      return json(
        {
          ok: false,
          error: "confirmation_required",
          confirmId: requested.confirmId,
          confirmUrl: urlToConfirm,
          spoken:
            "Human confirmation is required. Open the confirmation link and enter the owner passphrase to pulse the garage.",
        },
        202,
      );
    }

    const queued = await hub.queuePulse();
    if (!queued.ok) {
      return json(
        {
          ok: false,
          error: queued.error,
          spoken: spokenQueueError(queued.error),
        },
        409,
      );
    }

    const progress = await waitForPulse(env, queued.commandId);
    const confirmed = progress.state === "confirmed";
    return json({
      ok: progress.state !== "failed" && progress.state !== "expired",
      confirmed,
      commandId: queued.commandId,
      dryRun: progress.state === "confirmed" ? progress.dryRun : null,
      error:
        progress.state === "failed" || progress.state === "expired"
          ? progress.state === "failed"
            ? progress.error
            : "command_expired"
          : null,
      spoken: spokenPulseResult(progress),
    });
  }

  return json({ error: "not_found", spoken: "Unknown GaragePort API path." }, 404);
}
