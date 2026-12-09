import { getStore } from "./store";
import type { Video, VideoPatch, VideoWithStats } from "./video";
import type { OverviewStats, TrackEventInput, VideoStats } from "./store/types";

export type { OverviewStats, TrackEventInput, VideoStats } from "./store/types";

/**
 * Data access facade. Uses SQLite by default, or Supabase Storage when
 * SUPABASE_URL + SUPABASE_SECRET_KEY are set (or PLAYFRAME_STORE=supabase).
 * All methods are async so both backends share one interface.
 */

export async function listVideos(): Promise<Video[]> {
  return (await getStore()).listVideos();
}

export async function listVideosWithStats(days = 30): Promise<VideoWithStats[]> {
  return (await getStore()).listVideosWithStats(days);
}

export async function getVideo(id: string): Promise<Video | null> {
  return (await getStore()).getVideo(id);
}

export async function findVideoByYoutubeId(youtubeId: string): Promise<Video | null> {
  return (await getStore()).findVideoByYoutubeId(youtubeId);
}

export async function createVideo(input: {
  youtubeId: string;
  title: string;
  author: string;
}): Promise<Video> {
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

export async function getOverviewStats(days = 30): Promise<OverviewStats> {
  return (await getStore()).getOverviewStats(days);
}
