import { describe, expect, it } from "vitest";
import { expiryFromTtl, signEmbedToken, verifyEmbedToken } from "../src/lib/token";

const SECRET = "test-secret-do-not-use";

describe("signed embed tokens", () => {
  const now = 1_800_000_000_000;
  const nowSeconds = Math.floor(now / 1000);

  it("round-trips a valid token", () => {
    const token = signEmbedToken("video123", nowSeconds + 3600, SECRET);
    const result = verifyEmbedToken("video123", token, SECRET, now);
    expect(result).toEqual({ ok: true, expiresAt: nowSeconds + 3600 });
  });

  it("binds the token to the video id", () => {
    const token = signEmbedToken("video123", nowSeconds + 3600, SECRET);
    expect(verifyEmbedToken("other456", token, SECRET, now)).toEqual({ ok: false, reason: "invalid" });
  });

  it("rejects tampered signatures and payloads", () => {
    const token = signEmbedToken("video123", nowSeconds + 3600, SECRET);
    const [exp, signature] = token.split(".");
    const alteredSignature = `${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    expect(verifyEmbedToken("video123", `${exp}.${alteredSignature}`, SECRET, now).ok).toBe(false);
    expect(verifyEmbedToken("video123", `${Number(exp) + 10}.${signature}`, SECRET, now).ok).toBe(false);
    expect(verifyEmbedToken("video123", "garbage", SECRET, now)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyEmbedToken("video123", undefined, SECRET, now)).toEqual({ ok: false, reason: "missing" });
  });

  it("rejects expired tokens", () => {
    const token = signEmbedToken("video123", nowSeconds - 1, SECRET);
    expect(verifyEmbedToken("video123", token, SECRET, now)).toEqual({ ok: false, reason: "expired" });
  });

  it("supports non-expiring tokens", () => {
    const token = signEmbedToken("video123", 0, SECRET);
    expect(verifyEmbedToken("video123", token, SECRET, now)).toEqual({ ok: true, expiresAt: 0 });
  });

  it("uses different signatures for different secrets", () => {
    const token = signEmbedToken("video123", nowSeconds + 60, SECRET);
    expect(verifyEmbedToken("video123", token, "another-secret", now).ok).toBe(false);
  });
});

describe("expiryFromTtl", () => {
  it("computes epoch seconds", () => {
    expect(expiryFromTtl(3600, 1_000_000_000_000)).toBe(1_000_003_600);
  });

  it("uses zero for never", () => {
    expect(expiryFromTtl(0, 1_000_000_000_000)).toBe(0);
  });
});
