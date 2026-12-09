import type { Video, VideoWithStats } from "../video";
import { sortVideos } from "./docs";
import type { OverviewStats, StoredEvent, VideoStats } from "./types";

export function cutoffMs(days: number): number {
  return Date.now() - Math.max(1, days) * 86_400_000;
}

export function withinDays(createdAt: string, cutoff: number): boolean {
  const time = Date.parse(createdAt);
  return Number.isFinite(time) && time >= cutoff;
}

function dayOf(createdAt: string): string | null {
  const time = Date.parse(createdAt);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString().slice(0, 10);
}

export function withStats(videos: Video[], events: StoredEvent[], days = 30): VideoWithStats[] {
  const cutoff = cutoffMs(days);

  return sortVideos(videos).map((video) => {
    const plays = events.filter(
      (event) =>
        event.videoId === video.id &&
        event.type === "play" &&
        withinDays(event.createdAt, cutoff),
    );

    return {
      ...video,
      plays30d: plays.length,
      viewers30d: new Set(plays.map((event) => event.session)).size,
    };
  });
}

export function computeVideoStats(videoId: string, events: StoredEvent[], days = 30): VideoStats {
  const cutoff = cutoffMs(days);
  const scoped = events.filter(
    (event) => event.videoId === videoId && withinDays(event.createdAt, cutoff),
  );
  const plays = scoped.filter((event) => event.type === "play");
  const viewers = new Set(plays.map((event) => event.session));
  const completions = new Set(
    scoped
      .filter((event) => event.type === "milestone" && event.value === 100)
      .map((event) => event.session),
  );

  const maxBySession = new Map<string, number>();
  for (const event of scoped) {
    if (event.type !== "milestone" || event.value === null) continue;
    const current = maxBySession.get(event.session);
    if (current === undefined || event.value > current) {
      maxBySession.set(event.session, event.value);
    }
  }

  let milestoneTotal = 0;
  for (const value of maxBySession.values()) milestoneTotal += value;
  const avgWatched = maxBySession.size > 0 ? Math.round(milestoneTotal / maxBySession.size) : 0;

  const dailyMap = new Map<string, number>();
  for (const event of plays) {
    const day = dayOf(event.createdAt);
    if (!day) continue;
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + 1);
  }

  const domainCounts = new Map<string | null, number>();
  for (const event of plays) {
    const domain = event.domain || null;
    domainCounts.set(domain, (domainCounts.get(domain) ?? 0) + 1);
  }

  let lastPlayedAt: string | null = null;
  for (const event of events) {
    if (event.videoId !== videoId || event.type !== "play") continue;
    if (!lastPlayedAt || event.createdAt > lastPlayedAt) lastPlayedAt = event.createdAt;
  }

  return {
    plays: plays.length,
    viewers: viewers.size,
    completionRate:
      plays.length > 0 ? Math.min(100, Math.round((completions.size / plays.length) * 100)) : 0,
    avgWatched,
    daily: fillDays(days, dailyMap),
    domains: [...domainCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([domain, count]) => ({ domain, plays: count })),
    lastPlayedAt,
  };
}

export function computeOverviewStats(
  videos: Video[],
  events: StoredEvent[],
  days = 30,
): OverviewStats {
  const cutoff = cutoffMs(days);
  const videoIds = new Set(videos.map((video) => video.id));
  const scoped = events.filter(
    (event) => videoIds.has(event.videoId) && withinDays(event.createdAt, cutoff),
  );
  const plays = scoped.filter((event) => event.type === "play");
  const viewers = new Set(plays.map((event) => event.session));

  const maxBySession = new Map<string, number>();
  for (const event of scoped) {
    if (event.type !== "milestone" || event.value === null) continue;
    const key = `${event.videoId}\u0000${event.session}`;
    const current = maxBySession.get(key);
    if (current === undefined || event.value > current) {
      maxBySession.set(key, event.value);
    }
  }

  let milestoneTotal = 0;
  for (const value of maxBySession.values()) milestoneTotal += value;

  return {
    videos: videos.length,
    plays: plays.length,
    viewers: viewers.size,
    avgWatched: maxBySession.size > 0 ? Math.round(milestoneTotal / maxBySession.size) : 0,
  };
}

function fillDays(days: number, values: Map<string, number>): Array<{ day: string; plays: number }> {
  const result: Array<{ day: string; plays: number }> = [];
  const now = new Date();
  const start =
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
    (days - 1) * 86_400_000;

  for (let index = 0; index < days; index += 1) {
    const day = new Date(start + index * 86_400_000).toISOString().slice(0, 10);
    result.push({ day, plays: values.get(day) ?? 0 });
  }

  return result;
}
