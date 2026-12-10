export const ASPECT_VALUES = ["16:9", "9:16", "1:1", "4:3"] as const;
export type Aspect = (typeof ASPECT_VALUES)[number];

export const DEFAULT_ACCENT = "#ff6a3d";

export type AspectInfo = {
  value: Aspect;
  label: string;
  ratio: number;
  paddingTop: string;
  snippetWidth: number;
  snippetHeight: number;
};

const ASPECTS: Record<Aspect, AspectInfo> = {
  "16:9": {
    value: "16:9",
    label: "Landscape · 16:9",
    ratio: 16 / 9,
    paddingTop: "56.25%",
    snippetWidth: 960,
    snippetHeight: 540,
  },
  "9:16": {
    value: "9:16",
    label: "Portrait · 9:16",
    ratio: 9 / 16,
    paddingTop: "177.78%",
    snippetWidth: 405,
    snippetHeight: 720,
  },
  "1:1": {
    value: "1:1",
    label: "Square · 1:1",
    ratio: 1,
    paddingTop: "100%",
    snippetWidth: 640,
    snippetHeight: 640,
  },
  "4:3": {
    value: "4:3",
    label: "Classic · 4:3",
    ratio: 4 / 3,
    paddingTop: "75%",
    snippetWidth: 800,
    snippetHeight: 600,
  },
};

export function isAspect(value: unknown): value is Aspect {
  return typeof value === "string" && (ASPECT_VALUES as readonly string[]).includes(value);
}

export function aspectInfo(value: string): AspectInfo {
  return ASPECTS[isAspect(value) ? value : "16:9"];
}

export type Video = {
  id: string;
  ownerId: string;
  source: "youtube" | "dailymotion";
  youtubeId: string;
  title: string;
  author: string;
  poster: string;
  startAt: number;
  aspect: Aspect;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  captions: boolean;
  color: string;
  allowDomains: string[];
  requireToken: boolean;
  tokenTtl: number;
  createdAt: string;
};

export type VideoWithStats = Video & {
  plays30d: number;
  viewers30d: number;
};

export type VideoPatch = Partial<
  Pick<
    Video,
    | "title"
    | "startAt"
    | "aspect"
    | "autoplay"
    | "muted"
    | "loop"
    | "captions"
    | "color"
    | "allowDomains"
    | "requireToken"
    | "tokenTtl"
  >
>;

export type PlayerOverrides = {
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  start?: number;
};

export const TOKEN_TTLS = [
  { value: 3600, label: "1 hour" },
  { value: 21_600, label: "6 hours" },
  { value: 86_400, label: "24 hours" },
  { value: 604_800, label: "7 days" },
  { value: 2_592_000, label: "30 days" },
  { value: 0, label: "Never expires" },
] as const;

export function isKnownTokenTtl(value: number): boolean {
  return TOKEN_TTLS.some((option) => option.value === value);
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) >= 10_000) {
    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
