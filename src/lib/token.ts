import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./paths";

let cachedSecret: string | null = null;

/**
 * Uses EMBED_SECRET when set, otherwise creates a persistent random secret in
 * the data directory so signed links survive restarts without configuration.
 */
export function getSecret(): string {
  const fromEnv = process.env.EMBED_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (cachedSecret) return cachedSecret;

  const file = path.join(dataDir(), ".embed-secret");

  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing) {
      cachedSecret = existing;
      return existing;
    }
  } catch {
    // File does not exist yet.
  }

  const generated = randomBytes(32).toString("hex");

  try {
    fs.writeFileSync(file, generated, { mode: 0o600, flag: "wx" });
    cachedSecret = generated;
    return generated;
  } catch {
    try {
      const existing = fs.readFileSync(file, "utf8").trim();
      if (existing) {
        cachedSecret = existing;
        return existing;
      }
    } catch {
      // Fall through to the in-memory secret.
    }
    cachedSecret = generated;
    return generated;
  }
}

export function expiryFromTtl(ttlSeconds: number, now = Date.now()): number {
  return ttlSeconds <= 0 ? 0 : Math.floor(now / 1000) + Math.floor(ttlSeconds);
}

export function signEmbedToken(videoId: string, expiresAt: number, secret = getSecret()): string {
  const exp = Math.max(0, Math.floor(expiresAt));
  const signature = createHmac("sha256", secret).update(`${videoId}.${exp}`).digest("base64url");
  return `${exp}.${signature}`;
}

export type TokenVerification =
  | { ok: true; expiresAt: number }
  | { ok: false; reason: "missing" | "invalid" | "expired" };

export function verifyEmbedToken(
  videoId: string,
  token: string | null | undefined,
  secret = getSecret(),
  now = Date.now(),
): TokenVerification {
  if (!token) return { ok: false, reason: "missing" };

  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, reason: "invalid" };

  const [expRaw, signature] = parts;
  if (!/^\d{1,12}$/.test(expRaw) || !/^[A-Za-z0-9_-]{32,128}$/.test(signature)) {
    return { ok: false, reason: "invalid" };
  }

  const exp = Number(expRaw);
  const expected = createHmac("sha256", secret).update(`${videoId}.${exp}`).digest("base64url");
  const givenBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (givenBuffer.length !== expectedBuffer.length || !timingSafeEqual(givenBuffer, expectedBuffer)) {
    return { ok: false, reason: "invalid" };
  }

  if (exp !== 0 && exp * 1000 <= now) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, expiresAt: exp };
}
