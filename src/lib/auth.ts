import { createHmac, timingSafeEqual } from "node:crypto";
import { getSecret } from "./token";
import { isUserRole, type User, type UserRole } from "./user";

export const SESSION_COOKIE = "pf_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export function sessionSecret(): string {
  return process.env.AUTH_SECRET?.trim() || getSecret();
}

type SessionPayload = {
  sub: string;
  name: string;
  role: UserRole;
  iat: number;
  exp: number;
};

export type SessionUser = {
  id: string;
  username: string;
  role: UserRole;
};

export type SessionVerification =
  | { ok: true; user: SessionUser; expiresAt: number }
  | { ok: false; reason: "missing" | "invalid" | "expired" };

function isSessionPayload(value: unknown): value is SessionPayload {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.sub === "string" &&
    payload.sub.length > 0 &&
    payload.sub.length <= 64 &&
    typeof payload.name === "string" &&
    payload.name.length > 0 &&
    payload.name.length <= 64 &&
    isUserRole(payload.role) &&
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

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(`playframe.session.${body}`).digest("base64url");
}

export function createSessionToken(
  user: Pick<User, "id" | "username" | "role">,
  options: SessionOptions = {},
): string {
  const now = options.now ?? Date.now();
  const ttl = options.ttlSeconds ?? SESSION_TTL_SECONDS;
  const issuedAt = Math.floor(now / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    name: user.username,
    role: user.role,
    iat: issuedAt,
    exp: issuedAt + ttl,
  };
  const body = `v1.${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
  return `${body}.${sign(body, options.secret ?? sessionSecret())}`;
}

export function verifySessionToken(
  token: string | null | undefined,
  options: SessionOptions = {},
): SessionVerification {
  if (!token) return { ok: false, reason: "missing" };

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return { ok: false, reason: "invalid" };

  const [, body, signature] = parts;
  if (!/^[A-Za-z0-9_-]{16,4096}$/.test(body) || !/^[A-Za-z0-9_-]{32,128}$/.test(signature)) {
    return { ok: false, reason: "invalid" };
  }

  const expected = sign(`v1.${body}`, options.secret ?? sessionSecret());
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

  return {
    ok: true,
    user: { id: payload.sub, username: payload.name, role: payload.role },
    expiresAt: payload.exp,
  };
}

/** Only same-site paths are valid post-login destinations. */
export function safeNext(value: string | null | undefined): string {
  const next = (value ?? "").trim();
  if (!next.startsWith("/")) return "/";
  if (next.startsWith("//") || next.includes("\\")) return "/";
  if (next.includes("\n") || next.includes("\r")) return "/";
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/login/")) return "/";
  if (next === "/signup" || next.startsWith("/signup?") || next.startsWith("/signup/")) return "/";
  return next;
}
