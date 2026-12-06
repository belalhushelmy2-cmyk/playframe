"use client";

import { useEffect, useRef, useState } from "react";
import { youtubeThumbnail } from "@/lib/youtube";

type Props = {
  videoId: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
};

export function Thumbnail({ videoId, alt, className = "", loading = "lazy" }: Props) {
  const [src, setSrc] = useState(() => youtubeThumbnail(videoId));
  const fallback = useRef(false);
  const imgRef = useRef<HTMLImageElement>(null);

  function useFallback() {
    if (fallback.current) return;
    fallback.current = true;
    setSrc(youtubeThumbnail(videoId, "hqdefault"));
  }

  useEffect(() => {
    fallback.current = false;
    setSrc(youtubeThumbnail(videoId));
  }, [videoId]);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    // YouTube answers a missing maxresdefault with a 120x90 placeholder
    // JPEG, so an error event never fires. Detect it by its tiny size.
    if (img.naturalWidth <= 120) useFallback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
      onLoad={(event) => {
        if (event.currentTarget.naturalWidth <= 120) useFallback();
      }}
      onError={useFallback}
    />
  );
}
