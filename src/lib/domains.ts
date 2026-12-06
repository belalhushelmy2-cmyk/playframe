const HOST_RE =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const MAX_DOMAINS = 25;

/**
 * Normalizes user input to a bare hostname. Wildcards are accepted but treated
 * as "this host and all subdomains", which is how matching works for every entry.
 */
export function normalizeDomain(raw: string): string | null {
  let value = raw.trim().toLowerCase();
  if (!value) return null;

  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  value = value.replace(/^\/\//, "");
  value = value.split(/[/?#]/)[0];
  value = value.replace(/:\d{1,5}$/, "");
  value = value.replace(/\.+$/, "");
  value = value.replace(/^\*\./, "");

  if (!value || value.includes("@") || value.length > 253 || !HOST_RE.test(value)) return null;
  return value;
}

export function parseDomains(input: unknown): {
  domains: string[];
  invalid: string[];
  tooMany: boolean;
} {
  const raw = Array.isArray(input) ? input : typeof input === "string" ? input.split(/[\n,]+/) : [];
  const domains: string[] = [];
  const invalid: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    for (const piece of item.split(/[\n,]+/)) {
      const trimmed = piece.trim();
      if (!trimmed) continue;
      const normalized = normalizeDomain(trimmed);
      if (!normalized) {
        invalid.push(trimmed);
      } else if (!domains.includes(normalized)) {
        domains.push(normalized);
      }
    }
  }

  return { domains, invalid, tooMany: domains.length > MAX_DOMAINS };
}

/**
 * Missing referrers are allowed on purpose: many embeds open directly and the
 * real enforcement lives in the frame-ancestors CSP emitted by proxy.ts.
 */
export function isDomainAllowed(host: string | null, domains: string[]): boolean {
  if (domains.length === 0) return true;
  if (!host) return true;

  const normalized = host.toLowerCase().replace(/:\d+$/, "").replace(/\.+$/, "");
  if (!normalized) return false;

  return domains.some((domain) => normalized === domain || normalized.endsWith(`.${domain}`));
}

function isIpAddress(host: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/**
 * Real domain lock: browsers enforce frame-ancestors before rendering the embed.
 * HTTPS is required for normal hostnames; localhost and IPs also get HTTP.
 */
export function frameAncestors(domains: string[]): string | null {
  if (domains.length === 0) return null;

  const sources = new Set<string>(["'self'"]);

  for (const domain of domains) {
    sources.add(`https://${domain}`);
    if (!isIpAddress(domain)) sources.add(`https://*.${domain}`);

    if (domain === "localhost" || isIpAddress(domain)) {
      sources.add(`http://${domain}:*`);
      sources.add(`https://${domain}:*`);
    }
  }

  return `frame-ancestors ${Array.from(sources).join(" ")}`;
}
