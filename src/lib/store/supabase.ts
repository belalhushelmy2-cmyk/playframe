import { DEFAULT_ACCENT, type Video, type VideoPatch, type VideoWithStats } from "../video";
import { youtubeThumbnail } from "../youtube";
import { newId, normalizeEvent, normalizeVideo, seedVideo, sortVideos } from "./docs";
import { UsernameTakenError, normalizeUser } from "../user";
import type { User } from "../user";
import { computeOverviewStats, computeVideoStats, withStats } from "./stats";
import type {
  CreateUserInput,
  OverviewStats,
  Store,
  StoredEvent,
  TrackEventInput,
  VideoStats,
} from "./types";

/**
 * Serverless-friendly store backed by two JSON documents in a private
 * Supabase Storage bucket. SQLite remains the default for self-hosting.
 *
 * Writes are read-modify-write with last-write-wins semantics, which is fine
 * for a small library and approximate analytics. Set PLAYFRAME_STORE=sqlite
 * (or omit the Supabase keys) to use the local database instead.
 */

const VIDEOS_FILE = "videos.json";
const EVENTS_FILE = "events.json";
const USERS_FILE = "users.json";
const CACHE_TTL_MS = 2_000;
const MAX_EVENTS = 5_000;
const EVENT_RETENTION_DAYS = 120;

type VideoDoc = { version?: number; videos?: unknown[] };
type EventDoc = { version?: number; events?: unknown[] };
type UserDoc = { version?: number; users?: unknown[] };

type CacheEntry<T> = { at: number; value: T };

type Cache = {
  videos?: CacheEntry<Video[]>;
  events?: CacheEntry<StoredEvent[]>;
  users?: CacheEntry<User[]>;
  videosInFlight?: Promise<Video[]>;
  eventsInFlight?: Promise<StoredEvent[]>;
  usersInFlight?: Promise<User[]>;
  seed?: Promise<Video[]>;
};

const globalForCache = globalThis as unknown as { __playframeSupabaseCache?: Cache };
const cache: Cache = (globalForCache.__playframeSupabaseCache ??= {});

type SupabaseConfig = {
  url: string;
  key: string;
  bucket: string;
  prefix: string;
};

function config(): SupabaseConfig {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "The Supabase store needs SUPABASE_URL and SUPABASE_SECRET_KEY. Use PLAYFRAME_STORE=sqlite to use SQLite instead.",
    );
  }

  return {
    url: url.replace(/\/+$/, ""),
    key,
    bucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || "playframe",
    prefix: (process.env.SUPABASE_STORAGE_PREFIX?.trim() || "state").replace(/^\/+|\/+$/g, ""),
  };
}

function objectUrl(settings: SupabaseConfig, file: string): string {
  const objectPath = settings.prefix ? `${settings.prefix}/${file}` : file;
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  return `${settings.url}/storage/v1/object/${encodeURIComponent(settings.bucket)}/${encodedPath}`;
}

async function readObject<T>(file: string): Promise<T | null> {
  const settings = config();
  let response: Response;

  try {
    response = await fetch(objectUrl(settings, file), {
      headers: {
        apikey: settings.key,
        Authorization: `Bearer ${settings.key}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    throw new Error(`Supabase Storage could not be reached for ${file}.`, { cause: error });
  }

  if (response.status === 404) return null;

  const text = await response.text();

  // Supabase Storage reports missing objects as 400 with code "NoSuchKey".
  if (response.status === 400 && (text.includes("NoSuchKey") || text.includes('"not_found"'))) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Supabase Storage returned ${response.status} while reading ${file}.`);
  }

  try {
    return JSON.parse(text) as T;
  } catch (error) {
    throw new Error(`Supabase Storage returned invalid JSON for ${file}.`, { cause: error });
  }
}

async function writeObject(file: string, value: unknown): Promise<void> {
  const settings = config();
  let response: Response;

  try {
    response = await fetch(objectUrl(settings, file), {
      method: "POST",
      headers: {
        apikey: settings.key,
        Authorization: `Bearer ${settings.key}`,
        "content-type": "application/json",
        "cache-control": "no-store",
        "x-upsert": "true",
      },
      body: JSON.stringify(value),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new Error(`Supabase Storage could not be reached while writing ${file}.`, { cause: error });
  }

  if (!response.ok) {
    throw new Error(`Supabase Storage returned ${response.status} while writing ${file}.`);
  }
}

async function loadVideos(): Promise<Video[]> {
  const doc = await readObject<VideoDoc>(VIDEOS_FILE);

  if (doc === null) {
    if (process.env.SEED_DEMO === "false") {
      const empty: Video[] = [];
      cache.videos = { at: Date.now(), value: empty };
      return empty;
    }
    return seedOnce();
  }

  const videos = sortVideos(
    (Array.isArray(doc.videos) ? doc.videos : [])
      .map(normalizeVideo)
      .filter((video): video is Video => video !== null),
  );

  cache.videos = { at: Date.now(), value: videos };
  return videos;
}

async function readVideos(force = false): Promise<Video[]> {
  if (!force && cache.videos && Date.now() - cache.videos.at < CACHE_TTL_MS) {
    return cache.videos.value;
  }
  if (!force && cache.videosInFlight) return cache.videosInFlight;

  const task = loadVideos();
  cache.videosInFlight = task;

  try {
    return await task;
  } finally {
    if (cache.videosInFlight === task) cache.videosInFlight = undefined;
  }
}

function seedOnce(): Promise<Video[]> {
  if (cache.seed) return cache.seed;

  const task = (async () => {
    const doc = await readObject<VideoDoc>(VIDEOS_FILE);
    if (doc !== null) {
      const existing = sortVideos(
        (Array.isArray(doc.videos) ? doc.videos : [])
          .map(normalizeVideo)
          .filter((video): video is Video => video !== null),
      );
      cache.videos = { at: Date.now(), value: existing };
      return existing;
    }

    const demo = seedVideo();
    await saveVideos([demo]);
    return [demo];
  })();

  cache.seed = task;
  return task.finally(() => {
    if (cache.seed === task) cache.seed = undefined;
  });
}

async function loadEvents(): Promise<StoredEvent[]> {
  const doc = await readObject<EventDoc>(EVENTS_FILE);
  const events = (Array.isArray(doc?.events) ? doc.events : [])
    .map(normalizeEvent)
    .filter((event): event is StoredEvent => event !== null);

  cache.events = { at: Date.now(), value: events };
  return events;
}

async function readEvents(force = false): Promise<StoredEvent[]> {
  if (!force && cache.events && Date.now() - cache.events.at < CACHE_TTL_MS) {
    return cache.events.value;
  }
  if (!force && cache.eventsInFlight) return cache.eventsInFlight;

  const task = loadEvents();
  cache.eventsInFlight = task;

  try {
    return await task;
  } finally {
    if (cache.eventsInFlight === task) cache.eventsInFlight = undefined;
  }
}

async function loadUsers(): Promise<User[]> {
  const doc = await readObject<UserDoc>(USERS_FILE);
  const users = (Array.isArray(doc?.users) ? doc.users : [])
    .map(normalizeUser)
    .filter((user): user is User => user !== null);
  cache.users = { at: Date.now(), value: users };
  return users;
}

async function readUsers(force = false): Promise<User[]> {
  if (!force && cache.users && Date.now() - cache.users.at < CACHE_TTL_MS) {
    return cache.users.value;
  }
  if (!force && cache.usersInFlight) return cache.usersInFlight;

  const task = loadUsers();
  cache.usersInFlight = task;

  try {
    return await task;
  } finally {
    if (cache.usersInFlight === task) cache.usersInFlight = undefined;
  }
}

function saveUsers(users: User[]): Promise<User[]> {
  const sorted = [...users].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return writeObject(USERS_FILE, { version: 1, users: sorted }).then(() => {
    cache.users = { at: Date.now(), value: sorted };
    return sorted;
  });
}

function saveVideos(videos: Video[]): Promise<Video[]> {
  const sorted = sortVideos(videos);
  return writeObject(VIDEOS_FILE, { version: 1, videos: sorted }).then(() => {
    cache.videos = { at: Date.now(), value: sorted };
    return sorted;
  });
}

let writeChain: Promise<unknown> = Promise.resolve();

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const result = writeChain.then(task, task);
  writeChain = result.catch(() => undefined);
  return result;
}

function makeVideo(input: { ownerId: string; source: "youtube" | "dailymotion"; youtubeId: string; title: string; author: string }): Video {
  return {
    id: "",
    ownerId: input.ownerId,
    source: input.source,
    youtubeId: input.youtubeId,
    title: input.title,
    author: input.author,
    poster:
      input.source === "dailymotion"
        ? `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(input.youtubeId)}`
        : youtubeThumbnail(input.youtubeId),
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

async function createVideo(input: { ownerId: string; source: "youtube" | "dailymotion"; youtubeId: string; title: string; author: string }): Promise<Video> {
  return withLock(async () => {
    const videos = await readVideos(true);
    const used = new Set(videos.map((video) => video.id));

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const id = newId();
      if (used.has(id)) continue;

      const created: Video = { ...makeVideo(input), id };
      await saveVideos([...videos, created]);
      return created;
    }

    throw new Error("Could not allocate a video id");
  });
}

async function updateVideo(id: string, patch: VideoPatch): Promise<Video | null> {
  return withLock(async () => {
    const videos = await readVideos(true);
    const index = videos.findIndex((video) => video.id === id);
    if (index < 0) return null;
    if (Object.keys(patch).length === 0) return videos[index];

    const current = videos[index];
    const updated: Video = {
      ...current,
      ...patch,
      allowDomains: patch.allowDomains ? [...patch.allowDomains] : current.allowDomains,
    };

    const next = [...videos];
    next[index] = updated;
    await saveVideos(next);
    return updated;
  });
}

async function deleteVideo(id: string): Promise<boolean> {
  return withLock(async () => {
    const videos = await readVideos(true);
    if (!videos.some((video) => video.id === id)) return false;

    await saveVideos(videos.filter((video) => video.id !== id));

    const events = await readEvents(true);
    const remaining = events.filter((event) => event.videoId !== id);
    if (remaining.length !== events.length) {
      await writeObject(EVENTS_FILE, { version: 1, events: remaining });
      cache.events = { at: Date.now(), value: remaining };
    }

    return true;
  });
}

async function recordEvent(input: TrackEventInput): Promise<boolean> {
  return withLock(async () => {
    const videos = await readVideos();
    if (!videos.some((video) => video.id === input.videoId)) return false;

    const events = await readEvents(true);
    const value = input.value ?? null;

    if (
      input.type === "milestone" &&
      value !== null &&
      events.some(
        (event) =>
          event.videoId === input.videoId &&
          event.session === input.session &&
          event.type === "milestone" &&
          event.value === value,
      )
    ) {
      return true;
    }

    const cutoff = Date.now() - EVENT_RETENTION_DAYS * 86_400_000;
    const next = [
      ...events,
      {
        videoId: input.videoId,
        session: input.session,
        type: input.type,
        value,
        domain: input.domain ?? null,
        createdAt: new Date().toISOString(),
      } satisfies StoredEvent,
    ]
      .filter((event) => {
        const time = Date.parse(event.createdAt);
        return !Number.isFinite(time) || time >= cutoff;
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-MAX_EVENTS);

    await writeObject(EVENTS_FILE, { version: 1, events: next });
    cache.events = { at: Date.now(), value: next };
    return true;
  });
}

async function listUsers(): Promise<User[]> {
  const users = await readUsers();
  return [...users].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function getUser(id: string): Promise<User | null> {
  if (!id) return null;
  const users = await readUsers();
  return users.find((user) => user.id === id) ?? null;
}

async function findUserByUsername(username: string): Promise<User | null> {
  const key = username.trim().toLowerCase();
  const users = await readUsers();
  return users.find((user) => user.username.trim().toLowerCase() === key) ?? null;
}

async function countUsers(): Promise<number> {
  const users = await readUsers();
  return users.length;
}

async function createUser(input: CreateUserInput): Promise<User> {
  return withLock(async () => {
    const users = await readUsers(true);
    if (users.some((user) => user.username.trim().toLowerCase() === input.username.trim().toLowerCase())) {
      throw new UsernameTakenError();
    }

    const user: User = {
      id: newId(),
      username: input.username,
      passwordHash: input.passwordHash,
      role: users.length === 0 ? "admin" : "member",
      createdAt: new Date().toISOString(),
    };

    await saveUsers([...users, user]);
    return user;
  });
}

async function deleteUser(id: string): Promise<boolean> {
  return withLock(async () => {
    const users = await readUsers(true);
    if (!users.some((user) => user.id === id)) return false;
    await saveUsers(users.filter((user) => user.id !== id));
    return true;
  });
}

async function assignUnownedVideos(ownerId: string): Promise<number> {
  return withLock(async () => {
    const videos = await readVideos(true);
    let changed = 0;
    const next = videos.map((video) => {
      if (video.ownerId) return video;
      changed += 1;
      return { ...video, ownerId };
    });
    if (changed > 0) await saveVideos(next);
    return changed;
  });
}

async function listVideos(ownerId?: string): Promise<Video[]> {
  const videos = await readVideos();
  const scoped = ownerId ? videos.filter((video) => video.ownerId === ownerId) : videos;
  return sortVideos(scoped);
}

async function listVideosWithStats(days = 30, ownerId?: string): Promise<VideoWithStats[]> {
  const [videos, events] = await Promise.all([readVideos(), readEvents()]);
  const scoped = ownerId ? videos.filter((video) => video.ownerId === ownerId) : videos;
  return withStats(scoped, events, days);
}

async function findVideoByYoutubeId(youtubeId: string, ownerId?: string): Promise<Video | null> {
  const videos = await readVideos();
  return videos.find((video) => video.youtubeId === youtubeId && (ownerId === undefined || video.ownerId === ownerId)) ?? null;
}

async function getVideo(id: string): Promise<Video | null> {
  if (!id) return null;
  const videos = await readVideos();
  return videos.find((video) => video.id === id) ?? null;
}

async function getVideoStats(videoId: string, days = 30): Promise<VideoStats> {
  const events = await readEvents();
  return computeVideoStats(videoId, events, days);
}

async function getOverviewStats(days = 30, ownerId?: string): Promise<OverviewStats> {
  const [videos, events] = await Promise.all([readVideos(), readEvents()]);
  const scopedVideos = ownerId ? videos.filter((video) => video.ownerId === ownerId) : videos;
  const scopedVideoIds = new Set(scopedVideos.map((video) => video.id));
  const scopedEvents = ownerId ? events.filter((event) => scopedVideoIds.has(event.videoId)) : events;
  return computeOverviewStats(scopedVideos, scopedEvents, days);
}

export const supabaseStore: Store = {
  listVideos,
  listVideosWithStats,
  getVideo,
  findVideoByYoutubeId,
  createVideo,
  updateVideo,
  deleteVideo,
  recordEvent,
  getVideoStats,
  getOverviewStats,
  listUsers,
  getUser,
  findUserByUsername,
  countUsers,
  createUser,
  deleteUser,
  assignUnownedVideos,
};
