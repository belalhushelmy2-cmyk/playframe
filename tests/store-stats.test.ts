import { describe, expect, it } from "vitest";
import {
  computeOverviewStats,
  computeVideoStats,
  withStats,
} from "../src/lib/store/stats";
import type { StoredEvent } from "../src/lib/store/types";
import type { Video } from "../src/lib/video";

const now = Date.now();

function video(id: string, title = id): Video {
  return {
    id,
    ownerId: "",
    source: "youtube",
    youtubeId: "aqz-KE-bpKQ",
    title,
    author: "Test",
    poster: "",
    startAt: 0,
    aspect: "16:9",
    autoplay: false,
    muted: false,
    loop: false,
    captions: false,
    color: "#ff6a3d",
    allowDomains: [],
    requireToken: false,
    tokenTtl: 86_400,
    createdAt: new Date(now - 86_400_000).toISOString(),
  };
}

function event(
  videoId: string,
  session: string,
  type: "play" | "milestone",
  value: number | null = null,
  ageDays = 1,
  domain: string | null = null,
): StoredEvent {
  return {
    videoId,
    session,
    type,
    value,
    domain,
    createdAt: new Date(now - ageDays * 86_400_000).toISOString(),
  };
}

describe("storage stats", () => {
  const videos = [video("a"), video("b")];
  const events: StoredEvent[] = [
    event("a", "s1", "play", null, 1, "allowed.test"),
    event("a", "s2", "play", null, 1, "allowed.test"),
    event("a", "s1", "milestone", 25),
    event("a", "s1", "milestone", 50),
    event("a", "s1", "milestone", 100),
    event("a", "s-old", "play", null, 40),
    event("b", "s3", "play", null, 1),
  ];

  it("attaches 30-day plays and viewers", () => {
    const result = withStats(videos, events, 30);
    expect(result.map((item) => [item.id, item.plays30d, item.viewers30d])).toEqual([
      ["a", 2, 2],
      ["b", 1, 1],
    ]);
  });

  it("computes per-video analytics", () => {
    const stats = computeVideoStats("a", events, 30);
    expect(stats.plays).toBe(2);
    expect(stats.viewers).toBe(2);
    expect(stats.completionRate).toBe(50);
    expect(stats.avgWatched).toBe(100);
    expect(stats.domains).toEqual([{ domain: "allowed.test", plays: 2 }]);
    expect(stats.daily).toHaveLength(30);
    expect(stats.daily.at(-2)?.plays).toBe(2);
    expect(stats.lastPlayedAt).toBeTruthy();
  });

  it("computes overview analytics across videos", () => {
    const stats = computeOverviewStats(videos, events, 30);
    expect(stats).toEqual({ videos: 2, plays: 3, viewers: 3, avgWatched: 100 });
  });

  it("returns zeroed analytics for an empty library", () => {
    expect(computeVideoStats("missing", [], 30)).toMatchObject({
      plays: 0,
      viewers: 0,
      completionRate: 0,
      avgWatched: 0,
      domains: [],
      lastPlayedAt: null,
    });
    expect(computeOverviewStats([], [], 30)).toEqual({
      videos: 0,
      plays: 0,
      viewers: 0,
      avgWatched: 0,
    });
  });
});
