import {
  AuthorizationError,
  CimdFetchError,
  type AuthRequest,
  type OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";
import { timingSafeEqual } from "./crypto";
import { handleDeviceRequest } from "./device";
import { consentPage, errorPage, homePage } from "./pages";
import { handleShortcutsRequest } from "./shortcuts";

type AuthEnv = Env & { OAUTH_PROVIDER: OAuthHelpers };

function html(body: string, status = 200, headers?: Headers): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "text/html; charset=utf-8");
  responseHeaders.set("X-Frame-Options", "DENY");
  responseHeaders.set("Content-Security-Policy", "frame-ancestors 'none'");
  return new Response(body, { status, headers: responseHeaders });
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
      scopes: details.scope,
      handle: consent.handle,
    }),
    200,
    consent.headers,
  );
}

async function finishAuthorize(request: Request, env: AuthEnv): Promise<Response> {
  const form = await request.formData();
  const handle = String(form.get("handle") ?? "");
  const decision = String(form.get("decision") ?? "");
  const passphrase = String(form.get("passphrase") ?? "");

  if (decision !== "approve") {
    const denied = await env.OAUTH_PROVIDER.denyConsent(request, handle);
    return new Response(null, { status: 302, headers: denied.headers });
  }

  if (!env.OWNER_PASSPHRASE || !timingSafeEqual(passphrase, env.OWNER_PASSPHRASE)) {
    return html(
      errorPage("Owner passphrase did not match. Start the connector sign-in again."),
      401,
    );
  }

  const approved = await env.OAUTH_PROVIDER.approveConsent(request, handle, {
    scope: ["mcp:read", "mcp:write"],
  });
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    request: approved.request,
    userId: "owner",
    metadata: { label: "GaragePort owner" },
    scope: approved.request.scope,
    props: { userId: "owner" },
  });
  approved.headers.set("Location", redirectTo);
  return new Response(null, { status: 302, headers: approved.headers });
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
    return new Response("Not found", { status: 404 });
  },
};
