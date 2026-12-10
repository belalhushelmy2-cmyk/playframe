import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dataDir } from "../paths";
import { UsernameTakenError, type User } from "../user";
import {
  DEFAULT_ACCENT,
  isAspect,
  type Video,
  type VideoPatch,
  type VideoWithStats,
} from "../video";
import { youtubeThumbnail } from "../youtube";
import { newId, seedVideo } from "./docs";
import type {
  CreateUserInput,
  CreateVideoInput,
  OverviewStats,
  Store,
  TrackEventInput,
  VideoStats,
} from "./types";

type Row = Record<string, unknown>;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'youtube',
    youtube_id TEXT NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    poster TEXT NOT NULL DEFAULT '',
    start_at INTEGER NOT NULL DEFAULT 0,
    aspect TEXT NOT NULL DEFAULT '16:9',
    autoplay INTEGER NOT NULL DEFAULT 0,
    muted INTEGER NOT NULL DEFAULT 0,
    loop INTEGER NOT NULL DEFAULT 0,
    captions INTEGER NOT NULL DEFAULT 0,
    color TEXT NOT NULL DEFAULT '${DEFAULT_ACCENT}',
    allow_domains TEXT NOT NULL DEFAULT '',
    require_token INTEGER NOT NULL DEFAULT 0,
    token_ttl INTEGER NOT NULL DEFAULT 86400,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    session TEXT NOT NULL,
    type TEXT NOT NULL,
    value INTEGER,
    domain TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS events_video_created_idx ON events (video_id, created_at);
  CREATE INDEX IF NOT EXISTS events_created_idx ON events (created_at);
  CREATE UNIQUE INDEX IF NOT EXISTS events_milestone_unique_idx
    ON events (video_id, session, type, value);

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx ON users (lower(username));
`;

const globalForDb = globalThis as unknown as { __playframeDb?: DatabaseSync };

function ensureColumns(database: DatabaseSync): void {
  const columns = database.prepare("PRAGMA table_info(videos)").all() as Row[];
  const names = new Set(columns.map((row) => String(row.name)));
  if (!names.has("owner_id")) {
    database.exec("ALTER TABLE videos ADD COLUMN owner_id TEXT NOT NULL DEFAULT ''");
  }
  if (!names.has("source")) {
    database.exec("ALTER TABLE videos ADD COLUMN source TEXT NOT NULL DEFAULT 'youtube'");
  }
}

function db(): DatabaseSync {
  if (globalForDb.__playframeDb) return globalForDb.__playframeDb;

  const database = new DatabaseSync(path.join(dataDir(), "playframe.db"));
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA busy_timeout = 5000;");
  database.exec(SCHEMA);
  ensureColumns(database);
  seed(database);
  globalForDb.__playframeDb = database;
  return database;
}

function seed(database: DatabaseSync): void {
  if (process.env.SEED_DEMO === "false") return;

  const row = database.prepare("SELECT COUNT(*) AS count FROM videos").get() as Row | undefined;
  if (Number(row?.count ?? 0) > 0) return;

  const demo = seedVideo();
  database
    .prepare(
      `INSERT INTO videos (id, youtube_id, title, author, poster, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(demo.id, demo.youtubeId, demo.title, demo.author, demo.poster, demo.createdAt);
}

function mapVideo(row: Row): Video {
  const youtubeId = String(row.youtube_id ?? "");
  return {
    id: String(row.id ?? ""),
    ownerId: String(row.owner_id ?? ""),
    source: row.source === "dailymotion" ? "dailymotion" : "youtube",
    youtubeId,
    title: String(row.title ?? ""),
    author: String(row.author ?? ""),
    poster: String(row.poster || youtubeThumbnail(youtubeId)),
    startAt: Number(row.start_at ?? 0),
    aspect: isAspect(row.aspect) ? row.aspect : "16:9",
    autoplay: Number(row.autoplay ?? 0) === 1,
    muted: Number(row.muted ?? 0) === 1,
    loop: Number(row.loop ?? 0) === 1,
    captions: Number(row.captions ?? 0) === 1,
    color: typeof row.color === "string" && /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : DEFAULT_ACCENT,
    allowDomains:
      typeof row.allow_domains === "string" && row.allow_domains.length > 0
        ? row.allow_domains.split(",").filter(Boolean)
        : [],
    requireToken: Number(row.require_token ?? 0) === 1,
    tokenTtl: Number(row.token_ttl ?? 86400),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function listVideosSync(ownerId?: string): Video[] {
  const rows = ownerId
    ? db().prepare("SELECT * FROM videos WHERE owner_id = ? ORDER BY created_at DESC").all(ownerId)
    : db().prepare("SELECT * FROM videos ORDER BY created_at DESC").all();
  return rows.map((row) => mapVideo(row as Row));
}

function listVideosWithStatsSync(days = 30, ownerId?: string): VideoWithStats[] {
  const cutoff = cutoffIso(days);
  const query = ownerId
    ? `SELECT v.*,
        (SELECT COUNT(*) FROM events e
          WHERE e.video_id = v.id AND e.type = 'play' AND e.created_at >= ?) AS plays,
        (SELECT COUNT(DISTINCT e.session) FROM events e
          WHERE e.video_id = v.id AND e.type = 'play' AND e.created_at >= ?) AS viewers
       FROM videos v
       WHERE v.owner_id = ?
       ORDER BY v.created_at DESC`
    : `SELECT v.*,
        (SELECT COUNT(*) FROM events e
          WHERE e.video_id = v.id AND e.type = 'play' AND e.created_at >= ?) AS plays,
        (SELECT COUNT(DISTINCT e.session) FROM events e
          WHERE e.video_id = v.id AND e.type = 'play' AND e.created_at >= ?) AS viewers
       FROM videos v
       ORDER BY v.created_at DESC`;
  const rows = (ownerId
    ? db().prepare(query).all(cutoff, cutoff, ownerId)
    : db().prepare(query).all(cutoff, cutoff)) as Row[];

  return rows.map((row) => ({
    ...mapVideo(row),
    plays30d: Number(row.plays ?? 0),
    viewers30d: Number(row.viewers ?? 0),
  }));
}

function getVideoSync(id: string): Video | null {
  if (!id) return null;
  const row = db().prepare("SELECT * FROM videos WHERE id = ?").get(id) as Row | undefined;
  return row ? mapVideo(row) : null;
}

function findVideoByYoutubeIdSync(youtubeId: string, ownerId?: string): Video | null {
  const query = ownerId
    ? "SELECT * FROM videos WHERE youtube_id = ? AND owner_id = ? LIMIT 1"
    : "SELECT * FROM videos WHERE youtube_id = ? LIMIT 1";
  const params = ownerId ? [youtubeId, ownerId] : [youtubeId];
  const row = db().prepare(query).get(...params) as Row | undefined;
  return row ? mapVideo(row) : null;
}

function createVideoSync(input: CreateVideoInput): Video {
  const database = db();
  const statement = database.prepare(
    `INSERT INTO videos (id, owner_id, source, youtube_id, title, author, poster, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const id = newId();
    try {
      statement.run(
        id,
        input.ownerId,
        input.source,
        input.youtubeId,
        input.title,
        input.author,
        input.source === "dailymotion"
          ? `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(input.youtubeId)}`
          : youtubeThumbnail(input.youtubeId),
        new Date().toISOString(),
      );
      const created = getVideoSync(id);
      if (created) return created;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!message.includes("UNIQUE")) throw error;
    }
  }

  throw new Error("Could not allocate a video id");
}

function updateVideoSync(id: string, patch: VideoPatch): Video | null {
  const sets: string[] = [];
  const values: Array<string | number | null> = [];

  if (patch.title !== undefined) {
    sets.push("title = ?");
    values.push(patch.title);
  }
  if (patch.startAt !== undefined) {
    sets.push("start_at = ?");
    values.push(Math.floor(patch.startAt));
  }
  if (patch.aspect !== undefined) {
    sets.push("aspect = ?");
    values.push(patch.aspect);
  }
  if (patch.autoplay !== undefined) {
    sets.push("autoplay = ?");
    values.push(patch.autoplay ? 1 : 0);
  }
  if (patch.muted !== undefined) {
    sets.push("muted = ?");
    values.push(patch.muted ? 1 : 0);
  }
  if (patch.loop !== undefined) {
    sets.push("loop = ?");
    values.push(patch.loop ? 1 : 0);
  }
  if (patch.captions !== undefined) {
    sets.push("captions = ?");
    values.push(patch.captions ? 1 : 0);
  }
  if (patch.color !== undefined) {
    sets.push("color = ?");
    values.push(patch.color);
  }
  if (patch.allowDomains !== undefined) {
    sets.push("allow_domains = ?");
    values.push(patch.allowDomains.join(","));
  }
  if (patch.requireToken !== undefined) {
    sets.push("require_token = ?");
    values.push(patch.requireToken ? 1 : 0);
  }
  if (patch.tokenTtl !== undefined) {
    sets.push("token_ttl = ?");
    values.push(Math.floor(patch.tokenTtl));
  }

  if (sets.length === 0) return getVideoSync(id);

  values.push(id);
  db().prepare(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  return getVideoSync(id);
}

function deleteVideoSync(id: string): boolean {
  const result = db().prepare("DELETE FROM videos WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

function recordEventSync(input: TrackEventInput): boolean {
  const database = db();
  const video = database.prepare("SELECT 1 AS ok FROM videos WHERE id = ?").get(input.videoId);
  if (!video) return false;

  database
    .prepare(
      `INSERT OR IGNORE INTO events (video_id, session, type, value, domain, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.videoId,
      input.session,
      input.type,
      input.value ?? null,
      input.domain ?? null,
      new Date().toISOString(),
    );

  return true;
}

function getVideoStatsSync(videoId: string, days = 30): VideoStats {
  const database = db();
  const cutoff = cutoffIso(days);

  const plays = Number(
    (
      database
        .prepare("SELECT COUNT(*) AS count FROM events WHERE video_id = ? AND type = 'play' AND created_at >= ?")
        .get(videoId, cutoff) as Row | undefined
    )?.count ?? 0,
  );

  const viewers = Number(
    (
      database
        .prepare(
          "SELECT COUNT(DISTINCT session) AS count FROM events WHERE video_id = ? AND type = 'play' AND created_at >= ?",
        )
        .get(videoId, cutoff) as Row | undefined
    )?.count ?? 0,
  );

  const completions = Number(
    (
      database
        .prepare(
          `SELECT COUNT(DISTINCT session) AS count FROM events
           WHERE video_id = ? AND type = 'milestone' AND value = 100 AND created_at >= ?`,
        )
        .get(videoId, cutoff) as Row | undefined
    )?.count ?? 0,
  );

  const average = database
    .prepare(
      `SELECT AVG(max_value) AS avg
       FROM (
         SELECT video_id, session, MAX(value) AS max_value
         FROM events
         WHERE video_id = ? AND type = 'milestone' AND created_at >= ?
         GROUP BY video_id, session
       )`,
    )
    .get(videoId, cutoff) as Row | undefined;

  const dailyRows = database
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM events
       WHERE video_id = ? AND type = 'play' AND created_at >= ?
       GROUP BY day`,
    )
    .all(videoId, cutoff) as Row[];

  const domainRows = database
    .prepare(
      `SELECT NULLIF(domain, '') AS domain, COUNT(*) AS count
       FROM events
       WHERE video_id = ? AND type = 'play' AND created_at >= ?
       GROUP BY NULLIF(domain, '')
       ORDER BY count DESC
       LIMIT 5`,
    )
    .all(videoId, cutoff) as Row[];

  const last = database
    .prepare("SELECT MAX(created_at) AS last FROM events WHERE video_id = ? AND type = 'play'")
    .get(videoId) as Row | undefined;

  const dailyMap = new Map<string, number>();
  for (const row of dailyRows) {
    dailyMap.set(String(row.day), Number(row.count ?? 0));
  }

  return {
    plays,
    viewers,
    completionRate: plays > 0 ? Math.min(100, Math.round((completions / plays) * 100)) : 0,
    avgWatched: Math.round(Number(average?.avg ?? 0)),
    daily: fillDays(days, dailyMap),
    domains: domainRows.map((row) => ({
      domain: row.domain === null || row.domain === undefined ? null : String(row.domain),
      plays: Number(row.count ?? 0),
    })),
    lastPlayedAt: last?.last ? String(last.last) : null,
  };
}

function getOverviewStatsSync(days = 30, ownerId?: string): OverviewStats {
  const database = db();
  const cutoff = cutoffIso(days);

  const videoCountQuery = ownerId
    ? "SELECT COUNT(*) AS count FROM videos WHERE owner_id = ?"
    : "SELECT COUNT(*) AS count FROM videos";
  const videoCountRow = (ownerId
    ? database.prepare(videoCountQuery).get(ownerId)
    : database.prepare(videoCountQuery).get()) as Row | undefined;
  const videos = Number(videoCountRow?.count ?? 0);

  const plays = Number(
    ownerId
      ? (
          database
            .prepare(
              `SELECT COUNT(*) AS count FROM events e
               WHERE e.type = 'play' AND e.created_at >= ?
                 AND e.video_id IN (SELECT id FROM videos WHERE owner_id = ?)`,
            )
            .get(cutoff, ownerId) as Row | undefined
        )?.count ?? 0
      : (
          database
            .prepare("SELECT COUNT(*) AS count FROM events WHERE type = 'play' AND created_at >= ?")
            .get(cutoff) as Row | undefined
        )?.count ?? 0,
  );

  const viewers = Number(
    ownerId
      ? (
          database
            .prepare(
              `SELECT COUNT(DISTINCT session) AS count FROM events e
               WHERE e.type = 'play' AND e.created_at >= ?
                 AND e.video_id IN (SELECT id FROM videos WHERE owner_id = ?)`,
            )
            .get(cutoff, ownerId) as Row | undefined
        )?.count ?? 0
      : (
          database
            .prepare(
              "SELECT COUNT(DISTINCT session) AS count FROM events WHERE type = 'play' AND created_at >= ?",
            )
            .get(cutoff) as Row | undefined
        )?.count ?? 0,
  );

  const average = ownerId
    ? (database
        .prepare(
          `SELECT AVG(max_value) AS avg
           FROM (
             SELECT video_id, session, MAX(value) AS max_value
             FROM events
             WHERE type = 'milestone' AND created_at >= ?
               AND video_id IN (SELECT id FROM videos WHERE owner_id = ?)
             GROUP BY video_id, session
           )`,
        )
        .get(cutoff, ownerId) as Row | undefined)
    : (database
        .prepare(
          `SELECT AVG(max_value) AS avg
           FROM (
             SELECT video_id, session, MAX(value) AS max_value
             FROM events
             WHERE type = 'milestone' AND created_at >= ?
             GROUP BY video_id, session
           )`,
        )
        .get(cutoff) as Row | undefined);

  return {
    videos,
    plays,
    viewers,
    avgWatched: Math.round(Number(average?.avg ?? 0)),
  };
}

function cutoffIso(days: number): string {
  return new Date(Date.now() - Math.max(1, days) * 86_400_000).toISOString();
}

function fillDays(days: number, values: Map<string, number>): Array<{ day: string; plays: number }> {
  const result: Array<{ day: string; plays: number }> = [];
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * 86_400_000;

  for (let index = 0; index < days; index += 1) {
    const day = new Date(start + index * 86_400_000).toISOString().slice(0, 10);
    result.push({ day, plays: values.get(day) ?? 0 });
  }

  return result;
}

function mapUser(row: Row): User {
  return {
    id: String(row.id ?? ""),
    username: String(row.username ?? ""),
    passwordHash: String(row.password_hash ?? ""),
    role: (row.role === "admin" ? "admin" : "member") as User["role"],
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function listUsersSync(): User[] {
  return db().prepare("SELECT * FROM users ORDER BY created_at ASC").all().map((row) => mapUser(row as Row));
}

function getUserSync(id: string): User | null {
  if (!id) return null;
  const row = db().prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
  return row ? mapUser(row) : null;
}

function findUserByUsernameSync(username: string): User | null {
  const row = db()
    .prepare("SELECT * FROM users WHERE lower(username) = lower(?) LIMIT 1")
    .get(username) as Row | undefined;
  return row ? mapUser(row) : null;
}

function countUsersSync(): number {
  return Number((db().prepare("SELECT COUNT(*) AS count FROM users").get() as Row | undefined)?.count ?? 0);
}

function createUserSync(input: CreateUserInput): User {
  const database = db();
  const user: User = {
    id: newId(),
    username: input.username,
    passwordHash: input.passwordHash,
    role: countUsersSync() === 0 ? "admin" : "member",
    createdAt: new Date().toISOString(),
  };

  try {
    database
      .prepare(
        `INSERT INTO users (id, username, password_hash, role, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(user.id, user.username, user.passwordHash, user.role, user.createdAt);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.toLowerCase().includes("unique")) throw new UsernameTakenError();
    throw error;
  }

  return user;
}

function deleteUserSync(id: string): boolean {
  const result = db().prepare("DELETE FROM users WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

function assignUnownedVideosSync(ownerId: string): number {
  const result = db().prepare("UPDATE videos SET owner_id = ? WHERE owner_id = '' OR owner_id IS NULL").run(ownerId);
  return Number(result.changes);
}

export const sqliteStore: Store = {
  async listVideos(ownerId) {
    return listVideosSync(ownerId);
  },
  async listVideosWithStats(days = 30, ownerId) {
    return listVideosWithStatsSync(days, ownerId);
  },
  async getVideo(id) {
    return getVideoSync(id);
  },
  async findVideoByYoutubeId(youtubeId, ownerId) {
    return findVideoByYoutubeIdSync(youtubeId, ownerId);
  },
  async createVideo(input) {
    return createVideoSync(input);
  },
  async updateVideo(id, patch) {
    return updateVideoSync(id, patch);
  },
  async deleteVideo(id) {
    return deleteVideoSync(id);
  },
  async recordEvent(input) {
    return recordEventSync(input);
  },
  async getVideoStats(videoId, days = 30) {
    return getVideoStatsSync(videoId, days);
  },
  async getOverviewStats(days = 30, ownerId) {
    return getOverviewStatsSync(days, ownerId);
  },
  async listUsers() {
    return listUsersSync();
  },
  async getUser(id) {
    return getUserSync(id);
  },
  async findUserByUsername(username) {
    return findUserByUsernameSync(username);
  },
  async countUsers() {
    return countUsersSync();
  },
  async createUser(input) {
    return createUserSync(input);
  },
  async deleteUser(id) {
    return deleteUserSync(id);
  },
  async assignUnownedVideos(ownerId) {
    return assignUnownedVideosSync(ownerId);
  },
};
