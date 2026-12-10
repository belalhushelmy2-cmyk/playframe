const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isValidVideoId(value: string): boolean {
  return VIDEO_ID_RE.test(value);
}

/**
 * Accepts raw 11-character IDs and the usual YouTube URL shapes:
 * watch?v=, youtu.be/, shorts/, embed/, live/, v/, music.youtube.com.
 */
export function parseVideoId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (VIDEO_ID_RE.test(value)) return value;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    return segments[0] && VIDEO_ID_RE.test(segments[0]) ? segments[0] : null;
  }

  if (!/^(?:[a-z0-9-]+\.)*youtube\.com$/.test(host) && !/^(?:[a-z0-9-]+\.)*youtube-nocookie\.com$/.test(host)) {
    return null;
  }

  if (url.pathname === "/watch") {
    const id = url.searchParams.get("v");
    return id && VIDEO_ID_RE.test(id) ? id : null;
  }

  if (segments.length >= 2 && ["shorts", "embed", "live", "v"].includes(segments[0])) {
    return VIDEO_ID_RE.test(segments[1]) ? segments[1] : null;
  }

  return null;
}

export function youtubeThumbnail(videoId: string, quality: "maxresdefault" | "hqdefault" = "maxresdefault"): string {
  return `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function dailymotionWatchUrl(videoId: string): string {
  return `https://www.dailymotion.com/video/${encodeURIComponent(videoId)}`;
}

export type DailymotionMeta = {
  title: string;
  author: string;
};

export async function fetchDailymotionMeta(videoId: string): Promise<DailymotionMeta | null> {
  try {
    const endpoint = `https://api.dailymotion.com/video/${encodeURIComponent(videoId)}?fields=title,owner.screenname`;
    const response = await fetch(endpoint, {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as { title?: unknown; "owner.screenname"?: unknown };
    const title = typeof data.title === "string" ? data.title.trim() : "";
    const author = typeof data["owner.screenname"] === "string" ? data["owner.screenname"].trim() : "";

    return {
      title: title ? title.slice(0, 200) : `DailyMotion video ${videoId}`,
      author: author.slice(0, 100),
    };
  } catch {
    return null;
  }
}

export function parseDailymotionId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  // Raw IDs look like x8abcde (letters+digits, at least 4 chars).
  if (/^[a-zA-Z0-9]{4,}$/.test(value) && !value.includes("/") && !value.includes(".")) {
    // Avoid misclassifying YouTube IDs? YouTube IDs are 11 chars; DailyMotion IDs are 5-7.
    // Accept short-ish IDs only.
    if (value.length <= 10) return value;
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "dai.ly") {
    return segments[0] ? segments[0] : null;
  }

  if (!/^(?:[a-z0-9-]+\.)*dailymotion\.com$/.test(host)) return null;

  // /video/x...
  if (segments.length >= 2 && segments[0] === "video") {
    return segments[1] || null;
  }
  // /embed/video/x...
  if (segments.length >= 3 && segments[0] === "embed" && segments[1] === "video") {
    return segments[2] || null;
  }

  return null;
}

export type VideoSource = "youtube" | "dailymotion";

export function parseVideoSource(input: string): { source: VideoSource; id: string } | null {
  const dm = parseDailymotionId(input);
  if (dm) return { source: "dailymotion", id: dm };

  const yt = parseVideoId(input);
  if (yt) return { source: "youtube", id: yt };

  return null;
}

export type YoutubeMeta = {
  title: string;
  author: string;
};

export async function fetchYoutubeMeta(videoId: string): Promise<YoutubeMeta | null> {
  try {
    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("url", youtubeWatchUrl(videoId));
    endpoint.searchParams.set("format", "json");

    const response = await fetch(endpoint, {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as { title?: unknown; author_name?: unknown };
    const title = typeof data.title === "string" ? data.title.trim() : "";
    const author = typeof data.author_name === "string" ? data.author_name.trim() : "";

    return {
      title: title ? title.slice(0, 200) : `YouTube video ${videoId}`,
      author: author.slice(0, 100),
    };
  } catch {
    return null;
  }
}
