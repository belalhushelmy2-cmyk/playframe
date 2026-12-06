"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { CheckIcon, ChevronDownIcon, GlobeIcon, KeyIcon, LinkIcon } from "@/components/icons";
import {
  TOKEN_TTLS,
  aspectInfo,
  formatDateTime,
  isKnownTokenTtl,
  type AspectInfo,
  type Video,
} from "@/lib/video";

type SignedLink = {
  path: string;
  expiresAt: string | null;
};

const TTL_FALLBACK = 86_400;

export function EmbedPanel({ video }: { video: Video }) {
  const [origin, setOrigin] = useState("");
  const [ttl, setTtl] = useState(() => (isKnownTokenTtl(video.tokenTtl) ? video.tokenTtl : TTL_FALLBACK));
  const [signed, setSigned] = useState<SignedLink | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    setSigned(null);
    setError(null);
    setTtl(isKnownTokenTtl(video.tokenTtl) ? video.tokenTtl : TTL_FALLBACK);
  }, [video.id, video.requireToken, video.tokenTtl]);

  const info = aspectInfo(video.aspect);
  const path = signed?.path ?? `/embed/${video.id}`;
  const url = origin ? `${origin}${path}` : "";
  const snippet = url ? buildSnippet(url, video.title, info) : "";
  const curlOrigin = origin || "https://your-site";

  async function generate() {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/videos/${video.id}/sign`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ttl }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        path?: string;
        expiresAt?: string | null;
        error?: string;
      };

      if (!response.ok || !data.path) {
        setError(data.error || "Could not generate a signed link.");
        return;
      }

      setSigned({ path: data.path, expiresAt: data.expiresAt ?? null });
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id="embed" className="scroll-mt-24 rounded-2xl border border-white/[0.07] bg-ink-900/80">
      <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-mist-50">Embed</h2>
          <p className="mt-0.5 text-[11px] text-mist-500">Streams from YouTube. Nothing is stored or proxied.</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] font-medium text-mist-300">
          {video.requireToken ? <KeyIcon className="h-3 w-3" /> : <GlobeIcon className="h-3 w-3" />}
          {video.requireToken ? "Signed" : "Public"}
        </span>
      </div>

      <div className="p-5">
        {video.requireToken ? (
          <div>
            <div className="flex items-start gap-2.5 rounded-xl border border-signal/15 bg-signal/[0.045] p-3.5">
              <KeyIcon className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
              <div>
                <p className="text-[11px] font-medium text-mist-200">Signed link required</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-mist-400">
                  Choose a lifetime, then generate an embed link. Unsigned URLs are rejected.
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="min-w-[150px] flex-1">
                <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-mist-500">Link lifetime</span>
                <select
                  value={ttl}
                  onChange={(event) => {
                    setTtl(Number(event.target.value));
                    setSigned(null);
                    setError(null);
                  }}
                  disabled={loading}
                  className="mt-1.5 h-9 w-full rounded-lg border border-white/10 bg-ink-950 px-2.5 text-xs text-mist-200 focus:border-signal/60 focus:outline-none"
                >
                  {TOKEN_TTLS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => void generate()}
                disabled={loading}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-xs font-semibold text-ink-950 transition hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading && (
                  <span className="pf-spinner h-3.5 w-3.5 rounded-full border-2 border-ink-950/25 border-t-ink-950" />
                )}
                {loading ? "Signing…" : signed ? "Regenerate" : "Generate link"}
              </button>
            </div>

            {error && (
              <p className="mt-2 rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3 py-2 text-[10px] text-red-200">
                {error}
              </p>
            )}

            {signed ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/15 bg-emerald-400/[0.04] px-3 py-2 text-[10px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-200/90">
                  <CheckIcon className="h-3 w-3" />
                  Signed link ready
                </span>
                <span className="text-emerald-200/55">
                  {signed.expiresAt ? `Expires ${formatDateTime(signed.expiresAt)}` : "Never expires"}
                </span>
              </div>
            ) : (
              <p className="mt-3 text-[10px] leading-relaxed text-mist-500">
                The snippet appears once you generate a link. Each generated link keeps its own expiry;
                changing the lifetime above invalidates this preview.
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <GlobeIcon className="mt-0.5 h-4 w-4 shrink-0 text-mist-400" />
            <p className="text-[10px] leading-relaxed text-mist-400">
              Anyone with this embed URL can play it. Add a domain lock or require signed links in the
              settings below.
            </p>
          </div>
        )}

        {(!video.requireToken || signed) && (
          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-mist-500">Direct link</p>
              {url && <CopyButton value={url} label="Copy" />}
            </div>

            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-ink-950 px-3 py-2">
              <LinkIcon className="h-3.5 w-3.5 shrink-0 text-mist-500" />
              <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-mist-300">
                {url || "Preparing link…"}
              </span>
            </div>

            {origin ? (
              <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.07] bg-ink-950">
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
                  <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-mist-500">
                    HTML embed
                  </span>
                  <CopyButton value={snippet} label="Copy code" />
                </div>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all p-3 font-mono text-[10.5px] leading-relaxed text-mist-400">
                  {snippet}
                </pre>
              </div>
            ) : (
              <div className="mt-3 h-24 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.02]" />
            )}

            <p className="mt-2 text-[10px] text-mist-500">
              Recommended footprint: {info.snippetWidth} × {info.snippetHeight} px · {info.value}
            </p>
          </div>
        )}

        {video.requireToken && (
          <details className="group mt-4 rounded-xl border border-white/[0.06] bg-ink-950/40 px-3.5 py-2.5">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-medium text-mist-400 transition hover:text-mist-200 [&::-webkit-details-marker]:hidden">
              Generate links from your backend
              <ChevronDownIcon className="h-3.5 w-3.5 transition group-open:rotate-180" />
            </summary>
            <p className="mt-2 text-[10px] leading-relaxed text-mist-500">
              The signing endpoint returns a tokenized path. If ADMIN_PASSWORD is enabled, authenticate
              with the dashboard credentials.
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-[10px] leading-relaxed text-mist-300">
{`curl -X POST ${curlOrigin}/api/videos/${video.id}/sign \\
  -H "content-type: application/json" \\
  -d '{"ttl":${ttl}}'`}
            </pre>
          </details>
        )}
      </div>
    </section>
  );
}

function buildSnippet(url: string, title: string, info: AspectInfo): string {
  return `<div style="position:relative;width:100%;max-width:${info.snippetWidth}px;padding-top:${info.paddingTop}">
  <iframe
    src="${escapeAttribute(url)}"
    title="${escapeAttribute(title)}"
    style="position:absolute;inset:0;width:100%;height:100%;border:0"
    allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
    allowfullscreen
    loading="lazy"
  ></iframe>
</div>`;
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
