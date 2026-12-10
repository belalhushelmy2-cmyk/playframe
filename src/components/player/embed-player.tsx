"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  RotateIcon,
  SlidersIcon,
  VolumeIcon,
  VolumeMuteIcon,
} from "@/components/icons";
import {
  clamp,
  formatTime,
  type PlayerOverrides,
  type Video,
} from "@/lib/video";
import { youtubeThumbnail } from "@/lib/youtube";

type Props = {
  video: Video;
  overrides?: PlayerOverrides;
  track?: boolean;
  keyboard?: boolean;
  sourceDomain?: string | null;
  className?: string;
};

const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const MILESTONES = [25, 50, 75, 100] as const;
const CONTROLS_TIMEOUT = 2600;

const QUALITY_ORDER = [
  "highres",
  "hd2160",
  "hd1440",
  "hd1080",
  "hd720",
  "large",
  "medium",
  "small",
  "tiny",
];

const QUALITY_LABELS: Record<string, string> = {
  highres: "4320p",
  hd2160: "2160p",
  hd1440: "1440p",
  hd1080: "1080p",
  hd720: "720p",
  large: "480p",
  medium: "360p",
  small: "240p",
  tiny: "144p",
};

let apiPromise: Promise<YTNamespace> | null = null;

let dmPromise: Promise<any> | null = null;
function loadDailymotionApi(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if ((window as any).DM) return Promise.resolve((window as any).DM);
  if (dmPromise) return dmPromise;

  dmPromise = new Promise<any>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://api.dmcdn.net/all.js";
    script.async = true;
    script.onload = () => {
      if ((window as any).DM) resolve((window as any).DM);
      else reject(new Error("DailyMotion SDK did not load."));
    };
    script.onerror = () => reject(new Error("Could not load the DailyMotion player."));
    document.head.appendChild(script);
  });

  return dmPromise;
}

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") return Promise.reject(new Error("No browser"));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const cleanup = () => {
      apiPromise = null;
    };

    const timer = window.setTimeout(() => {
      document.getElementById("pf-youtube-api")?.remove();
      cleanup();
      reject(new Error("YouTube IFrame API timed out"));
    }, 15_000);

    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      window.clearTimeout(timer);
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        cleanup();
        reject(new Error("YouTube IFrame API unavailable"));
      }
    };

    const existing = document.getElementById("pf-youtube-api");
    if (existing) return;

    const script = document.createElement("script");
    script.id = "pf-youtube-api";
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      cleanup();
      reject(new Error("YouTube IFrame API failed to load"));
    };
    document.head.appendChild(script);
  });

  return apiPromise;
}

function readStoredVolume(): number {
  try {
    const raw = window.localStorage.getItem("pf:volume");
    if (raw !== null) {
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0 && value <= 1) return value;
    }
  } catch {
    // Storage can be unavailable in private contexts.
  }
  return 1;
}

function readStoredRate(): number {
  try {
    const raw = window.localStorage.getItem("pf:rate");
    if (raw !== null) {
      const value = Number(raw);
      if ((RATES as readonly number[]).includes(value)) return value;
    }
  } catch {
    // Ignore.
  }
  return 1;
}

function storeValue(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore.
  }
}

function sessionId(): string {
  try {
    const existing = window.sessionStorage.getItem("pf:session");
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem("pf:session", id);
    return id;
  } catch {
    return `s${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

function qualityLabel(quality: string): string {
  if (/^\d+$/.test(quality)) return `${quality}p`;
  return QUALITY_LABELS[quality] ?? quality.toUpperCase();
}

function orderQualities(levels: string[]): string[] {
  const unique = Array.from(
    new Set(
      levels.filter(
        (level) => typeof level === "string" && level.length > 0 && level !== "auto" && level !== "default",
      ),
    ),
  );
  return unique.sort((a, b) => {
    const an = Number(a);
    const bn = Number(b);
    if (Number.isFinite(an) && Number.isFinite(bn)) return bn - an; // high to low
    const ai = QUALITY_ORDER.indexOf(a);
    const bi = QUALITY_ORDER.indexOf(b);
    if (ai === -1 && bi === -1) return a.localeCompare(b);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
}

function youtubeErrorMessage(code: number): string {
  switch (code) {
    case 2:
      return "This video ID is not valid.";
    case 5:
      return "The HTML5 player encountered an error. Try reloading the page.";
    case 100:
      return "This video is private, removed, or unavailable.";
    case 101:
    case 150:
      return "The video owner has disabled embedding for this video.";
    default:
      return "YouTube could not play this video.";
  }
}

export function EmbedPlayer({
  video,
  overrides,
  track = true,
  keyboard = true,
  sourceDomain = null,
  className = "",
}: Props) {
  const autoplay = overrides?.autoplay ?? video.autoplay;
  const initiallyMuted = overrides?.muted ?? video.muted;
  const startAt = clamp(Math.floor(overrides?.start ?? video.startAt), 0, 43_200);
  const loop = overrides?.loop ?? video.loop;
  const accent = video.color;

  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const startPromiseRef = useRef<Promise<void> | null>(null);
  const hideTimer = useRef<number | null>(null);
  const retryTimer = useRef<number | null>(null);
  const gestureTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const qualityTimer = useRef<number | null>(null);
  const playTracked = useRef(false);
  const milestones = useRef<Set<number>>(new Set());
  const scrubRef = useRef<number | null>(null);
  const posterFallback = useRef(false);
  const posterImgRef = useRef<HTMLImageElement>(null);
  const session = useRef("");

  const [activated, setActivated] = useState(autoplay);
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error">(autoplay ? "loading" : "idle");
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [ended, setEnded] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(initiallyMuted);
  const [autoMuted, setAutoMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [quality, setQuality] = useState("auto");
  const [actualQuality, setActualQuality] = useState("");
  const [qualities, setQualities] = useState<string[]>([]);
  const [menu, setMenu] = useState<"speed" | "quality" | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [posterSrc, setPosterSrc] = useState(video.poster);
  const [toast, setToast] = useState<string | null>(null);

  const sendEvent = useCallback(
    (type: "play" | "milestone", value?: number) => {
      if (!track) return;
      if (!session.current) session.current = sessionId();

      const body = JSON.stringify({
        videoId: video.id,
        session: session.current,
        type,
        value,
        domain: sourceDomain,
      });

      try {
        void fetch("/api/track", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => undefined);
      } catch {
        // Analytics must never interrupt playback.
      }
    },
    [track, video.id, sourceDomain],
  );

  const markMilestone = useCallback(
    (value: number) => {
      if (milestones.current.has(value)) return;
      milestones.current.add(value);
      sendEvent("milestone", value);
    },
    [sendEvent],
  );

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 900);
  }, []);

  const refreshQualities = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const levels =
        typeof player.getAvailableQualityLevels === "function"
          ? player.getAvailableQualityLevels()
          : Array.isArray(player.qualities)
            ? player.qualities
            : [];
      setQualities(orderQualities(levels));
    } catch {
      // Some embeds never expose levels.
    }
  }, []);

  const start = useCallback((): Promise<void> => {
    if (playerRef.current) {
      setActivated(true);
      try {
        playerRef.current.playVideo();
      } catch {
        // Ignore.
      }
      return Promise.resolve();
    }

    if (startPromiseRef.current) {
      setActivated(true);
      return startPromiseRef.current;
    }

    setActivated(true);
    setPhase("loading");
    setError(null);
    setEnded(false);

    const promise = (async () => {
      try {
        if (video.source === "dailymotion") {
          const DM = await loadDailymotionApi();
          const host = hostRef.current;
          if (!host || !host.isConnected || playerRef.current) return;

          const mount = document.createElement("div");
          host.replaceChildren(mount);

          const player = new DM.player(mount, {
            video: video.youtubeId,
            width: "100%",
            height: "100%",
            params: {
              autoplay: true,
              mute: initiallyMuted,
              controls: false,
              "queue-enable": false,
              "sharing-enable": false,
              "ui-logo": false,
            },
          });

          playerRef.current = player;

          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              resolve();
            };
            try {
              player.addEventListener("apiready", finish);
            } catch {
              // Ignore.
            }
            window.setTimeout(finish, 8000);
          });

          setPhase("ready");

          try {
            const storedVolume = readStoredVolume();
            setVolume(storedVolume);
            player.setVolume(Math.round(storedVolume * 100));

            const storedRate = readStoredRate();
            setRate(storedRate);
            if (typeof player.setPlaybackSpeed === "function") player.setPlaybackSpeed(storedRate);
            else if ("playbackSpeed" in player) player.playbackSpeed = storedRate;

            if (initiallyMuted) player.setMuted(true);
            else player.setMuted(false);
            setMuted(initiallyMuted);

            if (startAt > 0) player.seek(startAt);
            player.play();
            refreshQualities();
          } catch {
            // Keep going.
          }

          player.addEventListener("play", () => {
            if (retryTimer.current) window.clearTimeout(retryTimer.current);
            if (gestureTimer.current) window.clearTimeout(gestureTimer.current);
            setPlaying(true);
            setBuffering(false);
            setEnded(false);
            setNeedsGesture(false);
            setPhase("ready");
            if (!playTracked.current) {
              playTracked.current = true;
              sendEvent("play");
            }
            refreshQualities();
          });

          player.addEventListener("pause", () => {
            setPlaying(false);
            setBuffering(false);
            setShowControls(true);
          });

          player.addEventListener("waiting", () => setBuffering(true));
          player.addEventListener("playing", () => setBuffering(false));
          player.addEventListener("seeked", () => setBuffering(false));

          player.addEventListener("ended", () => {
            setPlaying(false);
            setBuffering(false);
            setEnded(true);
            setShowControls(true);
            markMilestone(100);
            refreshQualities();
          });

          player.addEventListener("error", () => {
            setError("The DailyMotion player could not load this video.");
            setPhase("error");
            setBuffering(false);
            setPlaying(false);
            setNeedsGesture(false);
          });

          retryTimer.current = window.setTimeout(() => {
            try {
              if (player.paused && !player.ended) {
                player.setMuted(true);
                setMuted(true);
                setAutoMuted(true);
                player.play();

                gestureTimer.current = window.setTimeout(() => {
                  try {
                    if (player.paused && !player.ended) setNeedsGesture(true);
                  } catch {
                    // Ignore.
                  }
                }, 1500);
              }
            } catch {
              // Ignore.
            }
          }, 1800);

          return;
        }

        const YT = await loadYouTubeApi();
        const host = hostRef.current;
        if (!host || !host.isConnected || playerRef.current) return;

        const mount = document.createElement("div");
        host.replaceChildren(mount);

        playerRef.current = new YT.Player(mount, {
          videoId: video.youtubeId,
          host: "https://www.youtube-nocookie.com",
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
            ...(startAt > 0 ? { start: startAt } : {}),
            ...(loop ? { loop: 1, playlist: video.youtubeId } : {}),
            ...(video.captions ? { cc_load_policy: 1 } : {}),
          },
          events: {
            onReady: (event) => {
              const player = event.target;
              setPhase("ready");

              try {
                const storedVolume = readStoredVolume();
                setVolume(storedVolume);
                player.setVolume(Math.round(storedVolume * 100));

                const storedRate = readStoredRate();
                setRate(storedRate);
                player.setPlaybackRate(storedRate);

                if (initiallyMuted) {
                  player.mute();
                } else {
                  player.unMute();
                }
                setMuted(initiallyMuted);

                if (startAt > 0) player.seekTo(startAt, true);
                player.playVideo();
                refreshQualities();
              } catch {
                // Keep going; the player may still work.
              }

              retryTimer.current = window.setTimeout(() => {
                try {
                  const state = player.getPlayerState();
                  if (state !== 1 && state !== 3 && state !== 0) {
                    player.mute();
                    setMuted(true);
                    setAutoMuted(true);
                    player.playVideo();

                    gestureTimer.current = window.setTimeout(() => {
                      try {
                        const nextState = player.getPlayerState();
                        if (nextState !== 1 && nextState !== 3 && nextState !== 0) {
                          setNeedsGesture(true);
                        }
                      } catch {
                        // Ignore.
                      }
                    }, 1500);
                  }
                } catch {
                  // Ignore.
                }
              }, 1800);
            },
            onStateChange: (event) => {
              const state = event.data;

              if (state === 1) {
                if (retryTimer.current) window.clearTimeout(retryTimer.current);
                if (gestureTimer.current) window.clearTimeout(gestureTimer.current);
                setPlaying(true);
                setBuffering(false);
                setEnded(false);
                setNeedsGesture(false);
                setPhase("ready");
                if (!playTracked.current) {
                  playTracked.current = true;
                  sendEvent("play");
                }
                refreshQualities();
              } else if (state === 2) {
                setPlaying(false);
                setBuffering(false);
                setShowControls(true);
              } else if (state === 3) {
                setBuffering(true);
              } else if (state === 0) {
                setPlaying(false);
                setBuffering(false);
                setEnded(true);
                setShowControls(true);
                markMilestone(100);
                refreshQualities();
              }
            },
            onError: (event) => {
              setError(youtubeErrorMessage(event.data));
              setPhase("error");
              setBuffering(false);
              setPlaying(false);
              setNeedsGesture(false);
            },
          },
        });
      } catch {
        if (hostRef.current?.isConnected) {
          setError("The player could not load. Check your connection or content blocker and try again.");
          setPhase("error");
        }
      }
    })().finally(() => {
      startPromiseRef.current = null;
    });

    startPromiseRef.current = promise;
    return promise;
  }, [
    video.youtubeId,
    video.captions,
    startAt,
    loop,
    initiallyMuted,
    sendEvent,
    markMilestone,
    refreshQualities,
  ]);

  useEffect(() => {
    if (autoplay) void start();
  }, [autoplay, start]);

  // Keep the cross-origin YouTube iframe out of the tab order so keyboard users
  // cannot reach YouTube's logo/context-menu links behind the custom chrome.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const lock = () => {
      const iframe = host.querySelector("iframe");
      if (!iframe) return;
      if (iframe.tabIndex !== -1) iframe.tabIndex = -1;
      if (iframe.getAttribute("aria-hidden") !== "true") iframe.setAttribute("aria-hidden", "true");
    };

    lock();
    const observer = new MutationObserver(lock);
    observer.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["tabindex"],
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
    const onFullscreenChange = () => setIsFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(event.target as Node)) {
        setMenu(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [menu]);

  useEffect(() => {
    const img = posterImgRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    if (img.naturalWidth <= 120 && !posterFallback.current) {
      posterFallback.current = true;
      setPosterSrc(
        video.source === "dailymotion"
          ? `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(video.youtubeId)}`
          : youtubeThumbnail(video.youtubeId, "hqdefault"),
      );
    }
  }, [posterSrc, video.youtubeId]);

  useEffect(() => {
    if (!activated) return;
    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const current = typeof player.getCurrentTime === "function" ? player.getCurrentTime() : player.currentTime;
        const total = typeof player.getDuration === "function" ? player.getDuration() : player.duration;
        if (Number.isFinite(current)) setTime(current);
        if (Number.isFinite(total)) setDuration(total);
        const fraction =
          typeof player.getVideoLoadedFraction === "function"
            ? player.getVideoLoadedFraction()
            : typeof player.bufferedTime === "number"
              ? player.bufferedTime
              : loaded;
        if (Number.isFinite(fraction)) setLoaded(clamp(fraction, 0, 1));
        const actual =
          typeof player.getPlaybackQuality === "function" ? player.getPlaybackQuality() : player.quality;
        if (typeof actual === "string" && actual && actual !== "unknown") setActualQuality(actual);

        if (total > 0 && current > 0) {
          const percent = (current / total) * 100;
          for (const milestone of MILESTONES) {
            if (percent >= milestone) markMilestone(milestone);
          }
        }
      } catch {
        // The player can be between states.
      }
    }, 500);

    return () => window.clearInterval(interval);
  }, [activated, markMilestone]);

  useEffect(() => {
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      if (retryTimer.current) window.clearTimeout(retryTimer.current);
      if (gestureTimer.current) window.clearTimeout(gestureTimer.current);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (qualityTimer.current) window.clearTimeout(qualityTimer.current);
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore.
      }
      playerRef.current = null;
      hostRef.current?.replaceChildren();
    };
  }, []);

  useEffect(() => {
    if (!playing) setShowControls(true);
  }, [playing]);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (!playing || menu) return;
    hideTimer.current = window.setTimeout(() => setShowControls(false), CONTROLS_TIMEOUT);
  }, [playing, menu]);

  useEffect(() => {
    revealControls();
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [revealControls]);

  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player) {
      void start();
      return;
    }
    try {
      if (ended) {
        player.seekTo(0, true);
        setEnded(false);
        setTime(0);
        player.playVideo();
      } else if (playing) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    } catch {
      // Ignore.
    }
  }, [ended, playing, start]);

  const toggleMute = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (muted) {
        player.unMute();
        setMuted(false);
        setAutoMuted(false);
        if (volume === 0) {
          player.setVolume(70);
          setVolume(0.7);
          storeValue("pf:volume", "0.7");
        }
      } else {
        player.mute();
        setMuted(true);
      }
    } catch {
      // Ignore.
    }
  }, [muted, volume]);

  const unmute = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.unMute();
      if (volume === 0) {
        player.setVolume(70);
        setVolume(0.7);
      }
      setMuted(false);
      setAutoMuted(false);
    } catch {
      // Ignore.
    }
  }, [volume]);

  const changeVolume = useCallback((next: number) => {
    const player = playerRef.current;
    setVolume(next);
    storeValue("pf:volume", String(next));
    if (!player) return;
    try {
      player.setVolume(Math.round(next * 100));
      if (next === 0) {
        player.mute();
        setMuted(true);
      } else {
        player.unMute();
        setMuted(false);
        setAutoMuted(false);
      }
    } catch {
      // Ignore.
    }
  }, []);

  const adjustVolume = useCallback(
    (delta: number) => {
      const next = clamp(volume + delta, 0, 1);
      changeVolume(next);
      showToast(next === 0 ? "Muted" : `Volume ${Math.round(next * 100)}%`);
    },
    [changeVolume, showToast, volume],
  );

  const seekBy = useCallback((delta: number) => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const total = player.getDuration();
      const next = clamp(player.getCurrentTime() + delta, 0, Math.max(0, total - 0.25));
      player.seekTo(next, true);
      setTime(next);
    } catch {
      // Ignore.
    }
  }, []);

  const seekToPercent = useCallback((percent: number) => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const total = player.getDuration();
      if (!Number.isFinite(total) || total <= 0) return;
      const next = clamp((percent / 100) * total, 0, total - 0.25);
      player.seekTo(next, true);
      setTime(next);
    } catch {
      // Ignore.
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const node = wrapRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await node.requestFullscreen();
      }
    } catch {
      // iOS Safari and some embedded contexts do not allow this.
    }
  }, []);

  const commitSeek = useCallback(() => {
    const target = scrubRef.current;
    scrubRef.current = null;
    setScrub(null);
    if (target === null) return;
    const player = playerRef.current;
    if (player) {
      try {
        player.seekTo(target, true);
      } catch {
        // Ignore.
      }
    }
    setTime(target);
  }, []);

  const applyRate = useCallback((next: number) => {
    setRate(next);
    setMenu(null);
    storeValue("pf:rate", String(next));
    try {
      const player = playerRef.current;
      if (!player) return;
      if (typeof player.setPlaybackRate === "function") player.setPlaybackRate(next);
      else if (typeof player.setPlaybackSpeed === "function") player.setPlaybackSpeed(next);
      else if ("playbackSpeed" in player) player.playbackSpeed = next;
    } catch {
      // Ignore.
    }
  }, []);

  const applyQuality = useCallback(
    (next: string) => {
      setQuality(next);
      setMenu(null);
      if (qualityTimer.current) window.clearTimeout(qualityTimer.current);
      try {
        const player = playerRef.current;
        if (!player) return;
        if (typeof player.setPlaybackQuality === "function") {
          player.setPlaybackQuality(next === "auto" ? "default" : next);
        } else if (next !== "auto") {
          if (typeof player.setQuality === "function") player.setQuality(next);
          else if ("quality" in player) player.quality = next;
        }
      } catch {
        // The player treats manual quality as a hint.
      }
      if (next !== "auto") {
        qualityTimer.current = window.setTimeout(() => {
          qualityTimer.current = null;
          try {
            const player = playerRef.current;
            const actual =
              typeof player?.getPlaybackQuality === "function"
                ? player.getPlaybackQuality()
                : player?.quality;
            if (actual && actual !== "unknown" && actual !== next) {
              showToast(`Still at ${qualityLabel(actual)}`);
            }
          } catch {
            // Ignore.
          }
        }, 5000);
      }
    },
    [showToast],
  );

  const toggleMenu = useCallback((next: "speed" | "quality") => {
    if (next === "quality") refreshQualities();
    setMenu((current) => (current === next ? null : next));
  }, [refreshQualities]);

  const restart = useCallback(() => {
    const player = playerRef.current;
    setNeedsGesture(false);
    if (!player) {
      void start();
      return;
    }
    try {
      player.playVideo();
    } catch {
      // Ignore.
    }
  }, [start]);

  const retry = useCallback(() => {
    try {
      playerRef.current?.destroy();
    } catch {
      // Ignore.
    }
    playerRef.current = null;
    startPromiseRef.current = null;
    hostRef.current?.replaceChildren();
    playTracked.current = false;
    milestones.current.clear();
    setError(null);
    setPhase("idle");
    setActivated(false);
    setPlaying(false);
    setBuffering(false);
    setEnded(false);
    setNeedsGesture(false);
    setTime(0);
    setDuration(0);
    setLoaded(0);
  }, []);

  useEffect(() => {
    if (!keyboard) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (!activated || !playerRef.current) {
        if (event.key === " " || key === "k") {
          event.preventDefault();
          void start();
        }
        return;
      }

      if (event.key === " " || key === "k") {
        event.preventDefault();
        togglePlay();
      } else if (key === "arrowleft" || key === "j") {
        event.preventDefault();
        seekBy(-5);
        showToast("−5 seconds");
      } else if (key === "arrowright" || key === "l") {
        event.preventDefault();
        seekBy(5);
        showToast("+5 seconds");
      } else if (key === "arrowup") {
        event.preventDefault();
        adjustVolume(0.1);
      } else if (key === "arrowdown") {
        event.preventDefault();
        adjustVolume(-0.1);
      } else if (key === "m") {
        toggleMute();
        showToast(muted ? "Unmuted" : "Muted");
      } else if (key === "f") {
        void toggleFullscreen();
      } else if (/^[0-9]$/.test(key)) {
        seekToPercent(Number(key) * 10);
      } else if (event.key === "Escape") {
        setMenu(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    keyboard,
    activated,
    start,
    togglePlay,
    toggleMute,
    toggleFullscreen,
    seekBy,
    seekToPercent,
    adjustVolume,
    showToast,
    muted,
  ]);

  const displayTime = scrub ?? time;
  const playedPercent = duration > 0 ? clamp((displayTime / duration) * 100, 0, 100) : 0;
  const bufferedPercent = clamp(loaded * 100, 0, 100);
  const qualityDisplay = actualQuality
    ? qualityLabel(actualQuality)
    : quality === "auto"
      ? "Auto"
      : qualityLabel(quality);
  const showBar = activated && (showControls || !playing || menu !== null);

  return (
    <div
      ref={wrapRef}
      className={`pf-frame relative isolate h-full w-full select-none overflow-hidden bg-black ${className}`}
      style={{ "--pf-accent": accent } as CSSProperties}
      role="region"
      aria-label={`${video.title} player`}
      aria-keyshortcuts="Space ArrowLeft ArrowRight ArrowUp ArrowDown M F"
      tabIndex={0}
      onContextMenu={(event) => event.preventDefault()}
      onFocus={revealControls}
      onPointerMove={revealControls}
      onPointerLeave={() => {
        if (menu) setMenu(null);
        if (playing) revealControls();
      }}
    >
      <div ref={hostRef} className="pf-iframe-host" />

      {/*
        The YouTube player lives in a cross-origin iframe, so its own context
        menu and logo link cannot be intercepted from here. This transparent
        shield sits above the iframe, blocks those interactions, and lets the
        custom player own the play/pause surface. It is a deterrent, not DRM:
        the video id remains visible in the iframe URL and DevTools.
      */}
      {activated && !error && (
        <div
          aria-hidden="true"
          className="pf-shield absolute inset-0 z-[5] cursor-pointer"
          onClick={togglePlay}
          onContextMenu={(event) => event.preventDefault()}
        />
      )}

      {!activated && (
        <button
          type="button"
          onClick={() => void start()}
          className="group absolute inset-0 z-20 flex flex-col justify-end overflow-hidden bg-black text-left"
        >
          <span className="sr-only">Play </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={posterImgRef}
            src={posterSrc}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover opacity-90 transition duration-700 group-hover:scale-[1.02] group-hover:opacity-100"
            referrerPolicy="no-referrer"
            decoding="async"
            onLoad={(event) => {
              if (posterFallback.current) return;
              // A missing maxresdefault comes back as a 120x90 placeholder.
              if (event.currentTarget.naturalWidth <= 120) {
                posterFallback.current = true;
                setPosterSrc(
        video.source === "dailymotion"
          ? `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(video.youtubeId)}`
          : youtubeThumbnail(video.youtubeId, "hqdefault"),
      );
              }
            }}
            onError={() => {
              if (posterFallback.current) return;
              posterFallback.current = true;
              setPosterSrc(
        video.source === "dailymotion"
          ? `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(video.youtubeId)}`
          : youtubeThumbnail(video.youtubeId, "hqdefault"),
      );
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/15" />
          <div className="absolute inset-0 grid place-items-center">
            <span
              className="grid h-16 w-16 place-items-center rounded-full text-black shadow-[0_16px_48px_rgba(0,0,0,0.55)] transition duration-300 group-hover:scale-105 sm:h-[72px] sm:w-[72px]"
              style={{ background: accent }}
            >
              <PlayIcon className="ml-1 h-7 w-7" />
            </span>
          </div>
          <div className="relative z-10 p-4 sm:p-6">
            <p className="line-clamp-2 max-w-3xl text-base font-semibold text-white drop-shadow sm:text-xl">{video.title}</p>
            <p className="mt-1.5 flex items-center gap-2 text-xs text-white/60">
              <PlayIcon className="h-3 w-3" />
              {video.author || "YouTube"}
            </p>
          </div>
        </button>
      )}

      {activated && (
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black via-black/50 to-transparent px-4 pb-10 pt-4 transition-opacity duration-200 ${
            showControls && !error ? "opacity-100" : "opacity-0"
          }`}
        >
          <p className="truncate text-sm font-medium text-white drop-shadow">{video.title}</p>
          {video.author && <p className="mt-0.5 truncate text-[11px] text-white/55">{video.author}</p>}
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-ink-950/95 px-6 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-signal">
            <AlertIcon className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-mist-50">Playback unavailable</p>
          <p className="max-w-sm text-xs leading-relaxed text-mist-400">{error}</p>
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={retry}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-ink-950 transition hover:bg-white/85"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {activated && !error && (phase === "loading" || buffering) && !needsGesture && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <span className="pf-spinner h-9 w-9 rounded-full border-2 border-white/20 border-t-white/90" />
        </div>
      )}

      {activated && !error && needsGesture && !playing && (
        <button
          type="button"
          onClick={restart}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/60"
          aria-label="Tap to play"
        >
          <span
            className="grid h-16 w-16 place-items-center rounded-full text-black shadow-2xl transition hover:scale-105"
            style={{ background: accent }}
          >
            <PlayIcon className="ml-1 h-7 w-7" />
          </span>
          <span className="text-xs font-medium text-white/80">Tap to play</span>
        </button>
      )}

      {activated && !error && ended && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/55 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <p className="line-clamp-2 max-w-md text-sm font-medium text-white">{video.title}</p>
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-black transition hover:brightness-105"
              style={{ background: accent }}
            >
              <RotateIcon className="h-4 w-4" />
              Replay
            </button>
          </div>
        </div>
      )}

      {autoMuted && playing && !error && (
        <button
          type="button"
          onClick={unmute}
          className="absolute right-3 top-3 z-30 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-ink-950 shadow-lg transition hover:bg-white"
        >
          Tap to unmute
        </button>
      )}

      {activated && !error && toast && (
        <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
          <span className="rounded-xl border border-white/10 bg-black/75 px-4 py-2 text-xs font-semibold tabular-nums text-white shadow-2xl backdrop-blur-md">
            {toast}
          </span>
        </div>
      )}

      {activated && !error && (
        <div
          className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black via-black/80 to-transparent px-2.5 pb-2 pt-12 transition-opacity duration-200 ${
            showBar ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <div className="flex h-5 items-center">
            <div className="group/progress relative flex h-5 w-full items-center">
              <div className="pointer-events-none absolute inset-x-0 h-[3px] overflow-hidden rounded-full bg-white/20">
                <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${bufferedPercent}%` }} />
                <div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ width: `${playedPercent}%`, background: accent }}
                />
              </div>
              <div
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full opacity-0 shadow-[0_0_0_3px_rgba(0,0,0,0.25)] transition-opacity group-hover/progress:opacity-100"
                style={{ left: `${playedPercent}%`, background: accent }}
              />
              <input
                type="range"
                min={0}
                max={1000}
                step={1}
                value={Math.round(playedPercent * 10)}
                onChange={(event) => {
                  if (!duration) return;
                  const next = (Number(event.target.value) / 1000) * duration;
                  scrubRef.current = next;
                  setScrub(next);
                }}
                onPointerUp={commitSeek}
                onKeyUp={commitSeek}
                onBlur={commitSeek}
                disabled={!duration}
                aria-label="Seek"
                aria-valuetext={`${formatTime(displayTime)} of ${formatTime(duration)}`}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
              />
            </div>
          </div>

          <div ref={menuBarRef} className="mt-1 flex items-center gap-0.5 text-white">
            <ControlButton label={playing ? "Pause" : "Play"} onClick={togglePlay}>
              {playing ? <PauseIcon className="h-[18px] w-[18px]" /> : <PlayIcon className="ml-0.5 h-[18px] w-[18px]" />}
            </ControlButton>

            <span className="ml-1 whitespace-nowrap text-[10px] tabular-nums text-white/75 sm:text-[11px]">
              {formatTime(displayTime)}
              <span className="mx-0.5 text-white/35">/</span>
              <span className="text-white/45">{formatTime(duration)}</span>
            </span>

            <div className="ml-auto flex items-center gap-0.5">
              <div className="pf-volume relative flex items-center">
                <ControlButton label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
                  {muted ? <VolumeMuteIcon className="h-[18px] w-[18px]" /> : <VolumeIcon className="h-[18px] w-[18px]" />}
                </ControlButton>
                <div className="pf-volume-panel">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={muted ? 0 : Math.round(volume * 100)}
                    onChange={(event) => changeVolume(Number(event.target.value) / 100)}
                    aria-label="Volume"
                    aria-valuetext={`${muted ? 0 : Math.round(volume * 100)} percent`}
                    className="pf-volume-range"
                    style={{ "--pf-value": `${muted ? 0 : Math.round(volume * 100)}%` } as CSSProperties}
                  />
                </div>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => toggleMenu("speed")}
                  aria-haspopup="menu"
                  aria-expanded={menu === "speed"}
                  aria-label={`Playback speed, ${rate} times`}
                  className="flex h-8 items-center gap-0.5 rounded-md px-1.5 text-[11px] font-medium tabular-nums text-white/85 transition hover:bg-white/10 hover:text-white"
                >
                  {rate}×
                  <ChevronDownIcon className="h-3 w-3 opacity-60" />
                </button>
                {menu === "speed" && (
                  <div
                    role="menu"
                    aria-label="Playback speed"
                    className="pf-pop pf-menu absolute bottom-full right-0 z-40 mb-2 w-40 overflow-x-hidden rounded-xl border border-white/10 bg-ink-900/95 p-1 shadow-2xl backdrop-blur-xl"
                  >
                    <p className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">
                      Speed
                    </p>
                    {RATES.map((option) => (
                      <button
                        key={option}
                        type="button"
                        role="menuitemradio"
                        aria-checked={rate === option}
                        onClick={() => applyRate(option)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          rate === option ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                        }`}
                      >
                        {option === 1 ? "Normal" : `${option}×`}
                        {rate === option && <CheckIcon className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => toggleMenu("quality")}
                  aria-haspopup="menu"
                  aria-expanded={menu === "quality"}
                  aria-label={`Quality, playing at ${qualityDisplay}`}
                  className="flex h-8 items-center gap-0.5 rounded-md px-1.5 text-[11px] font-medium text-white/85 transition hover:bg-white/10 hover:text-white"
                >
                  {qualityDisplay}
                  <ChevronDownIcon className="h-3 w-3 opacity-60" />
                </button>
                {menu === "quality" && (
                  <div
                    role="menu"
                    aria-label="Video quality"
                    className="pf-pop pf-menu absolute bottom-full right-0 z-40 mb-2 w-48 overflow-x-hidden rounded-xl border border-white/10 bg-ink-900/95 p-1 shadow-2xl backdrop-blur-xl"
                  >
                    <p className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">
                      <SlidersIcon className="h-3 w-3" />
                      Quality
                      <span className="ml-auto font-mono text-[9px] normal-case tracking-normal text-white/45">
                        {actualQuality ? qualityLabel(actualQuality) : "—"}
                      </span>
                    </p>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={quality === "auto"}
                      onClick={() => applyQuality("auto")}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        quality === "auto" ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      Auto
                      {quality === "auto" && <CheckIcon className="h-3.5 w-3.5" />}
                    </button>
                    <div>
                      {qualities.map((option) => (
                        <button
                          key={option}
                          type="button"
                          role="menuitemradio"
                          aria-checked={quality === option}
                          onClick={() => applyQuality(option)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                            quality === option
                              ? "bg-white/10 text-white"
                              : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                          }`}
                        >
                          {qualityLabel(option)}
                          {quality === option && <CheckIcon className="h-3.5 w-3.5" />}
                        </button>
                      ))}
                    </div>
                    {qualities.length === 0 && (
                      <p className="px-2.5 pb-1 pt-1 text-[10px] leading-relaxed text-white/35">
                        YouTube has not exposed quality levels for this embed yet.
                      </p>
                    )}
                    <p className="border-t border-white/[0.07] px-2.5 pb-1.5 pt-2 text-[10px] leading-relaxed text-white/35">
                      Playing at {actualQuality ? qualityLabel(actualQuality) : "the adaptive level"}. YouTube
                      controls the final quality; manual selections are suggestions.
                    </p>
                  </div>
                )}
              </div>

              {canFullscreen && (
                <ControlButton label={isFullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={() => void toggleFullscreen()}>
                  {isFullscreen ? <MinimizeIcon className="h-[18px] w-[18px]" /> : <MaximizeIcon className="h-[18px] w-[18px]" />}
                </ControlButton>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ControlButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-8 min-w-8 place-items-center rounded-md px-1 text-white/85 transition hover:bg-white/10 hover:text-white"
    >
      {children}
    </button>
  );
}
