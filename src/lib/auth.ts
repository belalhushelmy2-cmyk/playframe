import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "pf_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type AuthConfig = {
  enabled: boolean;
  username: string;
  password: string;
};

/** The dashboard account is configured through environment variables. */
export function authConfig(): AuthConfig {
  const password = process.env.ADMIN_PASSWORD?.trim() ?? "";
  return {
    enabled: password.length > 0,
    username: process.env.ADMIN_USER?.trim() || "admin",
    password,
  };
}

/**
 * Sessions are signed with a dedicated secret when available. Falling back to
 * EMBED_SECRET keeps deployments working without extra configuration; the
 * password is the last resort for local development.
 */
export function sessionSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.EMBED_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "playframe-development-session"
  );
}

function safeEqual(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function verifyCredentials(username: string, password: string): boolean {
  const config = authConfig();
  if (!config.enabled) return false;

  // Evaluate both comparisons so a wrong username and a wrong password take
  // the same amount of work.
  const usernameOk = safeEqual(username, config.username);
  const passwordOk = safeEqual(password, config.password);
  return usernameOk && passwordOk;
}

type SessionPayload = {
  sub: string;
  iat: number;
  exp: number;
};

export type SessionVerification =
  | { ok: true; subject: string; expiresAt: number }
  | { ok: false; reason: "missing" | "invalid" | "expired" };

function isSessionPayload(value: unknown): value is SessionPayload {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.sub === "string" &&
    payload.sub.length > 0 &&
    payload.sub.length <= 64 &&
    typeof payload.iat === "number" &&
    Number.isFinite(payload.iat) &&
    typeof payload.exp === "number" &&
    Number.isFinite(payload.exp)
  );
}

export type SessionOptions = {
  secret?: string;
  ttlSeconds?: number;
  now?: number;
};

export function createSessionToken(subject: string, options: SessionOptions = {}): string {
  const now = options.now ?? Date.now();
  const ttl = options.ttlSeconds ?? SESSION_TTL_SECONDS;
  const issuedAt = Math.floor(now / 1000);
  const payload: SessionPayload = { sub: subject, iat: issuedAt, exp: issuedAt + ttl };
  const body = `v1.${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
  const signature = createHmac("sha256", options.secret ?? sessionSecret())
    .update(`playframe.session.${body}`)
    .digest("base64url");
  return `${body}.${signature}`;
}

export function verifySessionToken(
  token: string | null | undefined,
  options: SessionOptions = {},
): SessionVerification {
  if (!token) return { ok: false, reason: "missing" };

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return { ok: false, reason: "invalid" };

  const [, body, signature] = parts;
  if (
    !/^[A-Za-z0-9_-]{16,4096}$/.test(body) ||
    !/^[A-Za-z0-9_-]{32,128}$/.test(signature)
  ) {
    return { ok: false, reason: "invalid" };
  }

  const expected = createHmac("sha256", options.secret ?? sessionSecret())
    .update(`playframe.session.v1.${body}`)
    .digest("base64url");
  const givenBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (givenBuffer.length !== expectedBuffer.length || !timingSafeEqual(givenBuffer, expectedBuffer)) {
    return { ok: false, reason: "invalid" };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (!isSessionPayload(payload)) return { ok: false, reason: "invalid" };

  const now = options.now ?? Date.now();
  if (payload.exp * 1000 <= now) return { ok: false, reason: "expired" };

  return { ok: true, subject: payload.sub, expiresAt: payload.exp };
}

/** Only same-site paths are valid post-login destinations. */
export function safeNext(value: string | null | undefined): string {
  const next = (value ?? "").trim();
  if (!next.startsWith("/")) return "/";
  if (next.startsWith("//") || next.includes("\\")) return "/";
  if (next.includes("\n") || next.includes("\r")) return "/";
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/login/")) return "/";
  return next;
}
