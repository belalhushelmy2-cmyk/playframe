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
