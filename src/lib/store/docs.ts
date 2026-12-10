import { randomBytes } from "node:crypto";
import { DEFAULT_ACCENT, isAspect, type Video } from "../video";
import { youtubeThumbnail } from "../youtube";
import type { StoredEvent } from "./types";

const DEMO_YOUTUBE_ID = "aqz-KE-bpKQ";

export function newId(): string {
  return randomBytes(6).toString("base64url");
}

export function seedVideo(): Video {
  return {
    id: newId(),
    ownerId: "",
    source: "youtube",
    youtubeId: DEMO_YOUTUBE_ID,
    title: "Big Buck Bunny",
    author: "Blender Foundation",
    poster: youtubeThumbnail(DEMO_YOUTUBE_ID),
    startAt: 0,
    aspect: "16:9",
    autoplay: false,
    muted: false,
    loop: false,
    captions: false,
    color: DEFAULT_ACCENT,
    allowDomains: [],
    requireToken: false,
    tokenTtl: 86_400,
    createdAt: new Date().toISOString(),
  };
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

function finite(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizeVideo(raw: unknown): Video | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;

  const id = text(row.id).trim();
  const youtubeId = text(row.youtubeId).trim();
  if (!id || !youtubeId) return null;

  const domains = Array.isArray(row.allowDomains)
    ? row.allowDomains.filter((domain): domain is string => typeof domain === "string" && domain.length > 0)
    : typeof row.allowDomains === "string"
      ? row.allowDomains.split(",").filter(Boolean)
      : [];

  const color = text(row.color);
  const createdAt = text(row.createdAt);

  return {
    id,
    ownerId: text(row.ownerId).trim(),
    source: text(row.source).trim() === "dailymotion" ? "dailymotion" : "youtube",
    youtubeId,
    title: text(row.title).trim() || `YouTube video ${youtubeId}`,
    author: text(row.author).trim(),
    poster: text(row.poster) || youtubeThumbnail(youtubeId),
    startAt: Math.max(0, Math.floor(finite(row.startAt, 0))),
    aspect: isAspect(row.aspect) ? row.aspect : "16:9",
    autoplay: flag(row.autoplay),
    muted: flag(row.muted),
    loop: flag(row.loop),
    captions: flag(row.captions),
    color: /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : DEFAULT_ACCENT,
    allowDomains: domains.slice(0, 25),
    requireToken: flag(row.requireToken),
    tokenTtl: Math.max(0, Math.floor(finite(row.tokenTtl, 86_400))),
    createdAt: createdAt || new Date().toISOString(),
  };
}

export function normalizeEvent(raw: unknown): StoredEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;

  const videoId = text(row.videoId).trim();
  const session = text(row.session).trim();
  const type = row.type;
  const createdAt = text(row.createdAt);

  if (!videoId || !session || (type !== "play" && type !== "milestone") || !createdAt) return null;

  const rawValue = row.value;
  const value = typeof rawValue === "number" && Number.isFinite(rawValue) ? rawValue : null;
  if (type === "milestone" && value === null) return null;

  const domain = text(row.domain).trim();

  return {
    videoId,
    session,
    type,
    value,
    domain: domain || null,
    createdAt,
  };
}

export function sortVideos(videos: Video[]): Video[] {
  return [...videos].sort((a, b) => {
    const delta = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return Number.isFinite(delta) && delta !== 0 ? delta : a.id.localeCompare(b.id);
  });
}
