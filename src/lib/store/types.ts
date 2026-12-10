import type { User } from "../user";
import type { Video, VideoPatch, VideoWithStats } from "../video";

export type TrackEventInput = {
  videoId: string;
  session: string;
  type: "play" | "milestone";
  value?: number | null;
  domain?: string | null;
};

export type StoredEvent = {
  videoId: string;
  session: string;
  type: "play" | "milestone";
  value: number | null;
  domain: string | null;
  createdAt: string;
};

export type VideoStats = {
  plays: number;
  viewers: number;
  completionRate: number;
  avgWatched: number;
  daily: Array<{ day: string; plays: number }>;
  domains: Array<{ domain: string | null; plays: number }>;
  lastPlayedAt: string | null;
};

export type OverviewStats = {
  videos: number;
  plays: number;
  viewers: number;
  avgWatched: number;
};

export type CreateVideoInput = {
  ownerId: string;
  source: "youtube" | "dailymotion";
  youtubeId: string;
  title: string;
  author: string;
};

export type CreateUserInput = {
  username: string;
  passwordHash: string;
};

export type Store = {
  listVideos(ownerId?: string): Promise<Video[]>;
  listVideosWithStats(days?: number, ownerId?: string): Promise<VideoWithStats[]>;
  getVideo(id: string): Promise<Video | null>;
  findVideoByYoutubeId(youtubeId: string, ownerId?: string): Promise<Video | null>;
  createVideo(input: CreateVideoInput): Promise<Video>;
  updateVideo(id: string, patch: VideoPatch): Promise<Video | null>;
  deleteVideo(id: string): Promise<boolean>;
  recordEvent(input: TrackEventInput): Promise<boolean>;
  getVideoStats(videoId: string, days?: number): Promise<VideoStats>;
  getOverviewStats(days?: number, ownerId?: string): Promise<OverviewStats>;
  listUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | null>;
  findUserByUsername(username: string): Promise<User | null>;
  countUsers(): Promise<number>;
  createUser(input: CreateUserInput): Promise<User>;
  deleteUser(id: string): Promise<boolean>;
  assignUnownedVideos(ownerId: string): Promise<number>;
};
