import { afterEach, describe, expect, it } from "vitest";
import {
  SESSION_TTL_SECONDS,
  authConfig,
  createSessionToken,
  safeNext,
  verifyCredentials,
  verifySessionToken,
} from "../src/lib/auth";

const SECRET = "test-session-secret-do-not-use";
const NOW = 1_800_000_000_000;
const NOW_SECONDS = Math.floor(NOW / 1000);

afterEach(() => {
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_USER;
  delete process.env.AUTH_SECRET;
  delete process.env.EMBED_SECRET;
});

describe("session tokens", () => {
  it("round-trips a valid session", () => {
    const token = createSessionToken("admin", { secret: SECRET, now: NOW });
    expect(verifySessionToken(token, { secret: SECRET, now: NOW })).toEqual({
      ok: true,
      subject: "admin",
      expiresAt: NOW_SECONDS + SESSION_TTL_SECONDS,
    });
  });

  it("rejects tampered payloads and signatures", () => {
    const token = createSessionToken("admin", { secret: SECRET, now: NOW });
    const [version, body, signature] = token.split(".");
    const tamperedBody = Buffer.from(
      JSON.stringify({ sub: "attacker", iat: NOW_SECONDS, exp: NOW_SECONDS + 60 }),
    ).toString("base64url");

    expect(verifySessionToken(`${version}.${tamperedBody}.${signature}`, { secret: SECRET, now: NOW }).ok).toBe(
      false,
    );
    const alteredSignature = `${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    expect(verifySessionToken(`${version}.${body}.${alteredSignature}`, { secret: SECRET, now: NOW }).ok).toBe(
      false,
    );
    expect(verifySessionToken("garbage", { secret: SECRET, now: NOW })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(verifySessionToken(undefined, { secret: SECRET, now: NOW })).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("rejects expired sessions", () => {
    const token = createSessionToken("admin", { secret: SECRET, ttlSeconds: 60, now: NOW });
    expect(verifySessionToken(token, { secret: SECRET, now: NOW + 61_000 })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("rejects sessions signed with another secret", () => {
    const token = createSessionToken("admin", { secret: SECRET, now: NOW });
    expect(verifySessionToken(token, { secret: "another-secret", now: NOW }).ok).toBe(false);
  });
});

describe("credentials", () => {
  it("accepts the configured account only", () => {
    process.env.ADMIN_PASSWORD = "correct horse battery staple";
    process.env.ADMIN_USER = "owner";

    expect(verifyCredentials("owner", "correct horse battery staple")).toBe(true);
    expect(verifyCredentials("admin", "correct horse battery staple")).toBe(false);
    expect(verifyCredentials("owner", "wrong")).toBe(false);
  });

  it("disables login when no password is configured", () => {
    expect(authConfig().enabled).toBe(false);
    expect(verifyCredentials("admin", "")).toBe(false);
  });

  it("defaults the username to admin", () => {
    process.env.ADMIN_PASSWORD = "secret";
    expect(authConfig().username).toBe("admin");
  });
});

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/videos/abc?tab=embed")).toBe("/videos/abc?tab=embed");
    expect(safeNext("/")).toBe("/");
  });

  it("rejects external, protocol-relative and login loops", () => {
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext("/login?next=/videos")).toBe("/");
    expect(safeNext(undefined)).toBe("/");
  });
});
