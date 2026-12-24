import {
  AuthorizationError,
  CimdFetchError,
  type AuthRequest,
  type OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";
import { humanConfirmationEnabled } from "./confirmation";
import { timingSafeEqual } from "./crypto";
import { handleDeviceRequest } from "./device";
import { garageHub } from "./hub";
import {
  accessGrantsPage,
  accessLoginPage,
  confirmPulsePage,
  confirmResultPage,
  consentPage,
  errorPage,
  homePage,
} from "./pages";
import { grantableScopes } from "./scopes";
import {
  clearOwnerSessionCookie,
  createOwnerSessionCookie,
  hasOwnerSession,
} from "./session";
import { handleShortcutsRequest } from "./shortcuts";

type AuthEnv = Env & { OAUTH_PROVIDER: OAuthHelpers };

function html(body: string, status = 200, headers?: Headers): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "text/html; charset=utf-8");
  responseHeaders.set("X-Frame-Options", "DENY");
  responseHeaders.set(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  responseHeaders.set("Referrer-Policy", "no-referrer");
  return new Response(body, { status, headers: responseHeaders });
}

function redirect(location: string, headers?: Headers): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Location", location);
  return new Response(null, { status: 302, headers: responseHeaders });
}

async function passphraseMatches(env: AuthEnv, passphrase: string): Promise<boolean> {
  return Boolean(env.OWNER_PASSPHRASE) && timingSafeEqual(passphrase, env.OWNER_PASSPHRASE);
}

async function rejectIfLocked(env: AuthEnv): Promise<Response | null> {
  if (await garageHub(env).authLocked()) {
    return html(
      errorPage("Too many passphrase attempts. Wait 15 minutes and try again."),
      429,
    );
  }
  return null;
}

async function rejectBadPassphrase(env: AuthEnv, message: string): Promise<Response> {
  const locked = await garageHub(env).recordAuthFailure();
  if (locked) {
    return html(
      errorPage("Too many passphrase attempts. Wait 15 minutes and try again."),
      429,
    );
  }
  return html(errorPage(message), 401);
}

function redirectHost(redirectUri: string | undefined): string {
  if (!redirectUri) return "unknown";
  try {
    return new URL(redirectUri).host || "unknown";
  } catch {
    return "unknown";
  }
}

async function startAuthorize(request: Request, env: AuthEnv): Promise<Response> {
  let authRequest: AuthRequest;
  try {
    authRequest = await env.OAUTH_PROVIDER.parseAuthRequest(request);
  } catch (error) {
    if (error instanceof AuthorizationError && error.redirectTo) {
      return Response.redirect(error.redirectTo, 302);
    }
    if (error instanceof AuthorizationError) {
      return html(errorPage(error.description), 400);
    }
    if (error instanceof CimdFetchError) {
      return html(errorPage("This app could not be verified."), 400);
    }
    throw error;
  }

  const details = await env.OAUTH_PROVIDER.describeConsent(authRequest);
  const consent = await env.OAUTH_PROVIDER.beginConsent(authRequest);
  return html(
    consentPage({
      clientName: details.clientName,
      clientDomain: details.clientDomain,
      redirectHost: details.redirectHost,
      redirectIsLoopback: details.redirectIsLoopback,
      scopes: grantableScopes(details.scope),
      handle: consent.handle,
    }),
    200,
    consent.headers,
  );
}

async function finishAuthorize(request: Request, env: AuthEnv): Promise<Response> {
  const locked = await rejectIfLocked(env);
  if (locked) return locked;

  const form = await request.formData();
  const handle = String(form.get("handle") ?? "");
  const decision = String(form.get("decision") ?? "");
  const passphrase = String(form.get("passphrase") ?? "");

  if (decision !== "approve") {
    const denied = await env.OAUTH_PROVIDER.denyConsent(request, handle);
    return new Response(null, { status: 302, headers: denied.headers });
  }

  if (!(await passphraseMatches(env, passphrase))) {
    return rejectBadPassphrase(
      env,
      "Owner passphrase did not match. Start the connector sign-in again.",
    );
  }

  await garageHub(env).clearAuthFailures();

  const approved = await env.OAUTH_PROVIDER.approveConsent(request, handle);
  const granted = grantableScopes(approved.request.scope);
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    request: approved.request,
    userId: "owner",
    metadata: { label: "GaragePort owner" },
    scope: granted,
    props: { userId: "owner", scope: granted },
  });
  approved.headers.set("Location", redirectTo);
  return new Response(null, { status: 302, headers: approved.headers });
}

async function listAccessGrants(env: AuthEnv) {
  const listed = await env.OAUTH_PROVIDER.listUserGrants("owner", { limit: 50 });
  return Promise.all(
    listed.items.map(async (grant) => {
      const client = await env.OAUTH_PROVIDER.lookupClient(grant.clientId);
      return {
        id: grant.id,
        clientName: client?.clientName || grant.clientId,
        redirectHost: redirectHost(grant.redirectUri),
        scopes: grant.scope,
        createdAt: grant.createdAt,
      };
    }),
  );
}

async function showAccess(request: Request, env: AuthEnv): Promise<Response> {
  if (!(await hasOwnerSession(request, env.OWNER_PASSPHRASE))) {
    return html(accessLoginPage());
  }
  return html(accessGrantsPage(await listAccessGrants(env)));
}

async function loginAccess(request: Request, env: AuthEnv): Promise<Response> {
  const locked = await rejectIfLocked(env);
  if (locked) return locked;

  const form = await request.formData();
  const passphrase = String(form.get("passphrase") ?? "");
  if (!(await passphraseMatches(env, passphrase))) {
    const failed = await rejectBadPassphrase(env, "Owner passphrase did not match.");
    if (failed.status === 429) return failed;
    return html(accessLoginPage("Owner passphrase did not match."), 401);
  }

  await garageHub(env).clearAuthFailures();
  const headers = new Headers();
  headers.append("Set-Cookie", await createOwnerSessionCookie(env.OWNER_PASSPHRASE));
  return redirect("/access", headers);
}

async function showConfirm(request: Request, env: AuthEnv): Promise<Response> {
  if (!humanConfirmationEnabled(env.HUMAN_CONFIRMATION)) {
    return html(errorPage("Human confirmation is turned off."), 404);
  }
  const confirmId = new URL(request.url).searchParams.get("id") ?? "";
  const confirm = confirmId ? await garageHub(env).readConfirm(confirmId) : null;
  if (!confirm) {
    return html(
      confirmResultPage(
        "Confirmation expired",
        "This pulse request is missing or expired. Ask the assistant or Shortcut to pulse again.",
      ),
      404,
    );
  }
  return html(confirmPulsePage({ confirmId: confirm.id }));
}

async function finishConfirm(request: Request, env: AuthEnv): Promise<Response> {
  if (!humanConfirmationEnabled(env.HUMAN_CONFIRMATION)) {
    return html(errorPage("Human confirmation is turned off."), 404);
  }

  const locked = await rejectIfLocked(env);
  if (locked) return locked;

  const form = await request.formData();
  const confirmId = String(form.get("id") ?? "");
  const decision = String(form.get("decision") ?? "");
  const passphrase = String(form.get("passphrase") ?? "");

  if (decision !== "confirm") {
    if (confirmId) await garageHub(env).cancelConfirm(confirmId);
    return html(
      confirmResultPage("Pulse cancelled", "No pulse was queued."),
    );
  }

  if (!(await passphraseMatches(env, passphrase))) {
    const failed = await rejectBadPassphrase(env, "Owner passphrase did not match.");
    if (failed.status === 429) return failed;
    const confirm = confirmId ? await garageHub(env).readConfirm(confirmId) : null;
    if (!confirm) {
      return html(
        confirmResultPage(
          "Confirmation expired",
          "This pulse request is missing or expired. Ask the assistant or Shortcut to pulse again.",
        ),
        404,
      );
    }
    return html(
      confirmPulsePage({
        confirmId: confirm.id,
        error: "Owner passphrase did not match.",
      }),
      401,
    );
  }

  await garageHub(env).clearAuthFailures();
  const queued = await garageHub(env).confirmPulse(confirmId);
  if (!queued.ok) {
    return html(
      confirmResultPage(
        "Pulse not queued",
        `The pulse was not queued: ${queued.error}.`,
      ),
      409,
    );
  }
  return html(
    confirmResultPage(
      "Pulse queued",
      "The ESP32 still has to fetch the pulse. This does not prove the door moved.",
    ),
  );
}

async function revokeAccess(request: Request, env: AuthEnv): Promise<Response> {
  if (!(await hasOwnerSession(request, env.OWNER_PASSPHRASE))) {
    return html(accessLoginPage("Sign in again to revoke an app."), 401);
  }
  const form = await request.formData();
  const grantId = String(form.get("grantId") ?? "");
  if (grantId) {
    await env.OAUTH_PROVIDER.revokeGrant(grantId, "owner");
  }
  return redirect("/access");
}

export default {
  async fetch(request: Request, env: AuthEnv): Promise<Response> {
    const deviceResponse = await handleDeviceRequest(request, env);
    if (deviceResponse) return deviceResponse;

    const shortcutsResponse = await handleShortcutsRequest(request, env);
    if (shortcutsResponse) return shortcutsResponse;

    const url = new URL(request.url);
    if (url.pathname === "/" && request.method === "GET") {
      return html(homePage());
    }
    if (url.pathname === "/authorize" && request.method === "GET") {
      return startAuthorize(request, env);
    }
    if (url.pathname === "/authorize" && request.method === "POST") {
      try {
        return await finishAuthorize(request, env);
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return html(errorPage(error.description), 400);
        }
        throw error;
      }
    }
    if (url.pathname === "/access" && request.method === "GET") {
      return showAccess(request, env);
    }
    if (url.pathname === "/access" && request.method === "POST") {
      return loginAccess(request, env);
    }
    if (url.pathname === "/access/revoke" && request.method === "POST") {
      return revokeAccess(request, env);
    }
    if (url.pathname === "/confirm" && request.method === "GET") {
      return showConfirm(request, env);
    }
    if (url.pathname === "/confirm" && request.method === "POST") {
      return finishConfirm(request, env);
    }
    if (url.pathname === "/access/logout" && request.method === "POST") {
      const headers = new Headers();
      headers.append("Set-Cookie", clearOwnerSessionCookie());
      return redirect("/access", headers);
    }
    return new Response("Not found", { status: 404 });
  },
};
