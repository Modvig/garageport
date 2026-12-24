import { timingSafeEqual } from "./crypto";

const COOKIE_NAME = "__Host-garageport-owner";
const SESSION_TTL_MS = 10 * 60 * 1000;
const encoder = new TextEncoder();

function cookieValue(request: Request): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE_NAME) return rest.join("=");
  }
  return null;
}

function toBase64Url(bytes: ArrayBuffer): string {
  const binary = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export async function createOwnerSessionCookie(
  secret: string,
  now = Date.now(),
): Promise<string> {
  const expiresAt = String(now + SESSION_TTL_MS);
  const signature = await hmac(secret, expiresAt);
  return `${COOKIE_NAME}=${expiresAt}.${signature}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

export function clearOwnerSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function hasOwnerSession(
  request: Request,
  secret: string,
  now = Date.now(),
): Promise<boolean> {
  if (!secret) return false;
  const value = cookieValue(request);
  if (!value) return false;
  const separator = value.indexOf(".");
  if (separator <= 0) return false;
  const expiresAt = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  const expiry = Number(expiresAt);
  if (!Number.isFinite(expiry) || now > expiry) return false;
  const expected = await hmac(secret, expiresAt);
  return timingSafeEqual(signature, expected);
}
