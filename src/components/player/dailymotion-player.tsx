"use client";

import { useRef } from "react";
import type { PlayerOverrides, Video } from "@/lib/video";
import { dailymotionWatchUrl } from "@/lib/youtube";

type Props = {
  video: Video;
  overrides?: PlayerOverrides;
  track?: boolean;
  keyboard?: boolean;
  sourceDomain?: string | null;
  className?: string;
};

export function DailymotionPlayer({
  video,
  overrides,
  className = "",
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const autoplay = overrides?.autoplay ?? video.autoplay;
  const initiallyMuted = overrides?.muted ?? video.muted;
  const startAt = Math.floor(overrides?.start ?? video.startAt);
  const aspect = video.aspect;

  const params = new URLSearchParams();
  params.set("queue-enable", "false");
  params.set("sharing-enable", "false");
  params.set("ui-logo", "false");
  if (autoplay) params.set("autoplay", "1");
  if (initiallyMuted) params.set("mute", "1");
  if (startAt > 0) params.set("start", String(startAt));

  const src = `https://www.dailymotion.com/embed/video/${encodeURIComponent(video.youtubeId)}?${params.toString()}`;

  return (
    <div
      ref={wrapRef}
      className={`pf-frame relative isolate h-full w-full select-none overflow-hidden bg-black ${className}`}
      style={{ "--pf-accent": video.color } as React.CSSProperties}
      onContextMenu={(event) => event.preventDefault()}
    >
      <iframe
        src={src}
        title={video.title}
        className="absolute inset-0 h-full w-full border-0"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
