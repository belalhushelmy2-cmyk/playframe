import { describe, expect, it } from "vitest";
import {
  frameAncestors,
  isDomainAllowed,
  normalizeDomain,
  parseDomains,
} from "../src/lib/domains";

describe("normalizeDomain", () => {
  it("strips schemes, paths, ports and wildcards", () => {
    expect(normalizeDomain("https://example.com/path?q=1")).toBe("example.com");
    expect(normalizeDomain("*.example.com")).toBe("example.com");
    expect(normalizeDomain("Example.COM:3000")).toBe("example.com");
    expect(normalizeDomain("localhost:3210")).toBe("localhost");
  });

  it("rejects junk", () => {
    expect(normalizeDomain("")).toBeNull();
    expect(normalizeDomain("http://")).toBeNull();
    expect(normalizeDomain("not a host")).toBeNull();
    expect(normalizeDomain("user@example.com")).toBeNull();
    expect(normalizeDomain("example..com")).toBeNull();
  });
});

describe("parseDomains", () => {
  it("splits, normalizes and dedupes", () => {
    const result = parseDomains("example.com\nwww.example.com, https://EXAMPLE.com/foo");
    expect(result.domains).toEqual(["example.com", "www.example.com"]);
    expect(result.invalid).toEqual([]);
    expect(result.tooMany).toBe(false);
  });

  it("reports invalid entries", () => {
    const result = parseDomains("example.com\nbad host");
    expect(result.domains).toEqual(["example.com"]);
    expect(result.invalid).toEqual(["bad host"]);
  });

  it("caps at 25 domains", () => {
    const input = Array.from({ length: 26 }, (_, index) => `site${index}.example.com`).join("\n");
    expect(parseDomains(input).tooMany).toBe(true);
  });
});

describe("isDomainAllowed", () => {
  it("allows anything when the list is empty", () => {
    expect(isDomainAllowed("anywhere.test", [])).toBe(true);
  });

  it("allows matching hosts and subdomains", () => {
    expect(isDomainAllowed("example.com", ["example.com"])).toBe(true);
    expect(isDomainAllowed("app.example.com", ["example.com"])).toBe(true);
    expect(isDomainAllowed("example.com.evil.test", ["example.com"])).toBe(false);
    expect(isDomainAllowed("evilexample.com", ["example.com"])).toBe(false);
  });

  it("allows missing referrers", () => {
    expect(isDomainAllowed(null, ["example.com"])).toBe(true);
  });
});

describe("frameAncestors", () => {
  it("returns null without a lock", () => {
    expect(frameAncestors([])).toBeNull();
  });

  it("includes apex and wildcard sources", () => {
    const csp = frameAncestors(["example.com"]);
    expect(csp).toContain("frame-ancestors");
    expect(csp).toContain("'self'");
    expect(csp).toContain("https://example.com");
    expect(csp).toContain("https://*.example.com");
  });

  it("allows http for local development", () => {
    const csp = frameAncestors(["localhost", "127.0.0.1"]);
    expect(csp).toContain("http://localhost:*");
    expect(csp).toContain("http://127.0.0.1:*");
  });
});
