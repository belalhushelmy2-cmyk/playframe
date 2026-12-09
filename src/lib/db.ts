import { getStore } from "./store";
import type { CreateUserInput, CreateVideoInput } from "./store/types";
import type { User } from "./user";
import type { Video, VideoPatch, VideoWithStats } from "./video";
import type { OverviewStats, TrackEventInput, VideoStats } from "./store/types";

export type { OverviewStats, TrackEventInput, VideoStats } from "./store/types";

/**
 * Data access facade. Uses SQLite by default, or Supabase Storage when
 * SUPABASE_URL + SUPABASE_SECRET_KEY are set (or PLAYFRAME_STORE=supabase).
 * All methods are async so both backends share one interface.
 */

export async function listVideos(ownerId?: string): Promise<Video[]> {
  return (await getStore()).listVideos(ownerId);
}

export async function listVideosWithStats(days = 30, ownerId?: string): Promise<VideoWithStats[]> {
  return (await getStore()).listVideosWithStats(days, ownerId);
}

export async function getVideo(id: string): Promise<Video | null> {
  return (await getStore()).getVideo(id);
}

export async function findVideoByYoutubeId(
  youtubeId: string,
  ownerId?: string,
): Promise<Video | null> {
  return (await getStore()).findVideoByYoutubeId(youtubeId, ownerId);
}

export async function createVideo(input: CreateVideoInput): Promise<Video> {
  return (await getStore()).createVideo(input);
}

export async function updateVideo(id: string, patch: VideoPatch): Promise<Video | null> {
  return (await getStore()).updateVideo(id, patch);
}

export async function deleteVideo(id: string): Promise<boolean> {
  return (await getStore()).deleteVideo(id);
}

export async function recordEvent(input: TrackEventInput): Promise<boolean> {
  return (await getStore()).recordEvent(input);
}

export async function getVideoStats(videoId: string, days = 30): Promise<VideoStats> {
  return (await getStore()).getVideoStats(videoId, days);
}

export async function getOverviewStats(days = 30, ownerId?: string): Promise<OverviewStats> {
  return (await getStore()).getOverviewStats(days, ownerId);
}

export async function listUsers(): Promise<User[]> {
  return (await getStore()).listUsers();
}

export async function getUser(id: string): Promise<User | null> {
  return (await getStore()).getUser(id);
}

export async function findUserByUsername(username: string): Promise<User | null> {
  return (await getStore()).findUserByUsername(username);
}

export async function countUsers(): Promise<number> {
  return (await getStore()).countUsers();
}

export async function createUser(input: CreateUserInput): Promise<User> {
  return (await getStore()).createUser(input);
}

export async function deleteUser(id: string): Promise<boolean> {
  return (await getStore()).deleteUser(id);
}

export async function assignUnownedVideos(ownerId: string): Promise<number> {
  return (await getStore()).assignUnownedVideos(ownerId);
}
