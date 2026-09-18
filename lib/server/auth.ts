import { env } from "cloudflare:workers";

import { APP_SESSION_COOKIE_NAME } from "../auth-constants";
import { ApiError } from "./api";
import { ensureDatabase, prepare, queryOne } from "./database";

const SESSION_LIFETIME_SECONDS = 12 * 60 * 60;
const LOCAL_DEMO_PASSWORD = "ldls2026";
const LOCAL_DEMO_SECRET =
  "lunch-stars-local-demo-session-secret-not-for-production";
const LOGIN_WINDOW_SECONDS = 15 * 60;
const LOGIN_LOCK_SECONDS = 15 * 60;
const MAX_LOGIN_FAILURES = 5;

interface SessionPayload {
  v: 1;
  iat: number;
  exp: number;
}

interface AuthConfiguration {
  password: string;
  secret: string;
}

function runtimeValue(name: string) {
  const workerValue = (env as unknown as Record<string, unknown>)[name];
  if (typeof workerValue === "string" && workerValue.length > 0) {
    return workerValue;
  }

  const nodeValue = process.env[name];
  return typeof nodeValue === "string" && nodeValue.length > 0
    ? nodeValue
    : undefined;
}

function isLoopbackRequest(request: Request) {
  const hostname = new URL(request.url).hostname.toLowerCase();
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "[::1]"
  );
}

function authConfiguration(request: Request): AuthConfiguration {
  const allowDemoDefaults = isLoopbackRequest(request);
  const password = runtimeValue("APP_PASSWORD")
    ?? runtimeValue("TEACHER_PIN")
    ?? (allowDemoDefaults ? LOCAL_DEMO_PASSWORD : undefined);
  const secret = runtimeValue("SESSION_SECRET") ??
    (allowDemoDefaults ? LOCAL_DEMO_SECRET : undefined);

  if (
    !password
    || password.length < 4
    || password.length > 128
    || !secret
    || secret.length < 32
  ) {
    throw new ApiError(503, "Lunch Stars password login is not configured.");
  }

  return { password, secret };
}

function encodeBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}

function decodeBase64Url(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function sign(value: string, secret: string) {
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret),
    new TextEncoder().encode(value),
  );
  return encodeBase64Url(new Uint8Array(signature));
}

function clientAddress(request: Request) {
  return request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    "address-unavailable";
}

async function loginAttemptKey(request: Request) {
  const { secret } = authConfiguration(request);
  return sign(`login:${clientAddress(request)}`, secret);
}

export async function checkLoginThrottle(request: Request) {
  const key = await loginAttemptKey(request);
  const db = await ensureDatabase();
  const row = await queryOne<{
    failedCount: number;
    windowStarted: number;
    lockedUntil: number | null;
  }>(
    db,
    `SELECT
       failed_count AS failedCount,
       window_started AS windowStarted,
       locked_until AS lockedUntil
     FROM login_attempts
     WHERE key = ?`,
    [key],
  );
  const now = Math.floor(Date.now() / 1000);

  if (row?.lockedUntil && Number(row.lockedUntil) > now) {
    throw new ApiError(429, "Too many tries. Please wait 15 minutes and try again.");
  }

  return key;
}

export async function recordLoginFailure(key: string) {
  const db = await ensureDatabase();
  const now = Math.floor(Date.now() / 1000);
  const existing = await queryOne<{
    failedCount: number;
    windowStarted: number;
  }>(
    db,
    "SELECT failed_count AS failedCount, window_started AS windowStarted FROM login_attempts WHERE key = ?",
    [key],
  );
  const inCurrentWindow = existing && Number(existing.windowStarted) > now - LOGIN_WINDOW_SECONDS;
  const failedCount = inCurrentWindow ? Number(existing.failedCount) + 1 : 1;
  const windowStarted = inCurrentWindow ? Number(existing.windowStarted) : now;
  const lockedUntil = failedCount >= MAX_LOGIN_FAILURES ? now + LOGIN_LOCK_SECONDS : null;

  await prepare(
    db,
    `INSERT INTO login_attempts (key, failed_count, window_started, locked_until)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       failed_count = excluded.failed_count,
       window_started = excluded.window_started,
       locked_until = excluded.locked_until`,
    [key, failedCount, windowStarted, lockedUntil],
  ).run();

  if (lockedUntil) {
    throw new ApiError(429, "Too many tries. Please wait 15 minutes and try again.");
  }
}

export async function clearLoginFailures(key: string) {
  const db = await ensureDatabase();
  await prepare(db, "DELETE FROM login_attempts WHERE key = ?", [key]).run();
}

async function verifySignature(
  value: string,
  signature: string,
  secret: string,
) {
  try {
    return await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      decodeBase64Url(signature),
      new TextEncoder().encode(value),
    );
  } catch {
    return false;
  }
}

function cookieValue(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const segment of cookieHeader.split(";")) {
    const separator = segment.indexOf("=");
    if (separator < 0) continue;
    const key = segment.slice(0, separator).trim();
    if (key === name) {
      return segment.slice(separator + 1).trim();
    }
  }
  return undefined;
}

function sameOrigin(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;

  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export function requireSameOrigin(request: Request) {
  if (!sameOrigin(request)) {
    throw new ApiError(403, "Cross-site requests are not allowed.");
  }
}

export async function passwordMatches(request: Request, candidate: string) {
  const { password } = authConfiguration(request);
  const encoder = new TextEncoder();
  const [candidateHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(candidate)),
    crypto.subtle.digest("SHA-256", encoder.encode(password)),
  ]);

  const left = new Uint8Array(candidateHash);
  const right = new Uint8Array(expectedHash);
  let difference = left.length ^ right.length;
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

export async function createSessionCookie(request: Request) {
  const { secret } = authConfiguration(request);
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    v: 1,
    iat: issuedAt,
    exp: issuedAt + SESSION_LIFETIME_SECONDS,
  };
  const encodedPayload = encodeBase64Url(
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  const signature = await sign(encodedPayload, secret);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";

  return `${APP_SESSION_COOKIE_NAME}=${encodedPayload}.${signature}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_LIFETIME_SECONDS}${secure}`;
}

export function clearSessionCookie(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${APP_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
}

export async function isAppAuthenticated(request: Request) {
  const { secret } = authConfiguration(request);
  const session = cookieValue(request, APP_SESSION_COOKIE_NAME);
  if (!session) return false;

  const pieces = session.split(".");
  if (pieces.length !== 2) return false;
  const [encodedPayload, signature] = pieces;
  if (!(await verifySignature(encodedPayload, signature, secret))) return false;

  try {
    const payload = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(encodedPayload)),
    ) as Partial<SessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    return (
      payload.v === 1 &&
      typeof payload.iat === "number" &&
      typeof payload.exp === "number" &&
      payload.iat <= now + 60 &&
      payload.exp > now
    );
  } catch {
    return false;
  }
}

export async function requireAppAccess(request: Request) {
  requireSameOrigin(request);
  if (!(await isAppAuthenticated(request))) {
    throw new ApiError(401, "Lunch Stars password required.");
  }
}

export async function requireTeacher(request: Request) {
  await requireAppAccess(request);
}
