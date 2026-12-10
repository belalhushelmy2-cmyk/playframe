import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnalyticsPanel } from "@/components/analytics-panel";
import { CopyButton } from "@/components/copy-button";
import { EmbedPanel } from "@/components/embed-panel";
import {
  ArrowLeftIcon,
  ClockIcon,
  CodeIcon,
  ExternalLinkIcon,
  GlobeIcon,
  KeyIcon,
  ShieldIcon,
} from "@/components/icons";
import { EmbedPlayer } from "@/components/player/embed-player";
import { DailymotionPlayer } from "@/components/player/dailymotion-player";
import { SettingsForm } from "@/components/settings-form";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { getVideo, getVideoStats } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { aspectInfo, formatDate, formatTime } from "@/lib/video";
import { dailymotionWatchUrl, youtubeWatchUrl } from "@/lib/youtube";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const video = await getVideo(id);
  return { title: video ? video.title : "Video not found" };
}

export default async function VideoPage({ params }: PageProps) {
  const { id } = await params;
  const user = await requireUser(`/videos/${id}`);
  const video = await getVideo(id);
  if (!video || video.ownerId !== user.id) notFound();

  const stats = await getVideoStats(video.id, 30);
  const info = aspectInfo(video.aspect);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-7">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[11px] text-mist-400 transition hover:text-mist-200"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Library
        </Link>

        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-mist-50 sm:text-3xl">{video.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-mist-500">
              {video.author && (
                <>
                  <span>{video.author}</span>
                  <span className="text-white/15">·</span>
                </>
              )}
              <span>Added {formatDate(video.createdAt)}</span>
              <span className="text-white/15">·</span>
              <span className="font-mono text-mist-400">{video.youtubeId}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a
              href={video.source === "dailymotion" ? dailymotionWatchUrl(video.youtubeId) : youtubeWatchUrl(video.youtubeId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.02] px-3.5 text-xs font-medium text-mist-200 transition hover:border-white/20 hover:bg-white/[0.06]"
            >
              <ExternalLinkIcon className="h-3.5 w-3.5 text-mist-500" />
              {video.source === "dailymotion" ? "DailyMotion" : "YouTube"}
            </a>
            <a
              href="#embed"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-ink-950 transition hover:bg-white/85"
            >
              <CodeIcon className="h-3.5 w-3.5" />
              Embed code
            </a>
          </div>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">
          <div className="space-y-5">
            <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/80">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-mist-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Live preview
                </span>
                <span className="text-[10px] text-mist-500">Click to load · save below to apply changes</span>
              </div>

              <div className="bg-[radial-gradient(60%_80%_at_50%_0%,rgba(255,106,61,0.05),transparent)] p-3 sm:p-4">
                <div
                  className="mx-auto overflow-hidden rounded-lg bg-black shadow-[0_20px_60px_rgba(0,0,0,0.45)]"
                  style={{
                    width: info.ratio < 1 ? `min(100%, calc(min(58vh, 560px) * ${info.ratio}))` : "100%",
                    aspectRatio: String(info.ratio),
                  }}
                >
                  {video.source === "dailymotion" ? (
                    <DailymotionPlayer
                      video={video}
                      overrides={{ autoplay: false }}
                      track={false}
                      keyboard
                      className="h-full w-full"
                    />
                  ) : (
                    <EmbedPlayer
                      video={video}
                      overrides={{ autoplay: false }}
                      track={false}
                      keyboard
                      className="h-full w-full"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-4 py-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-2 py-1 text-[10px] text-mist-400">
                  {video.requireToken ? (
                    <KeyIcon className="h-3 w-3 text-signal" />
                  ) : video.allowDomains.length > 0 ? (
                    <ShieldIcon className="h-3 w-3 text-signal" />
                  ) : (
                    <GlobeIcon className="h-3 w-3" />
                  )}
                  {video.requireToken
                    ? "Signed links"
                    : video.allowDomains.length > 0
                      ? `Locked to ${video.allowDomains.length} ${video.allowDomains.length === 1 ? "domain" : "domains"}`
                      : "Public embed"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-2 py-1 text-[10px] text-mist-400">
                  <ClockIcon className="h-3 w-3" />
                  Starts {formatTime(video.startAt)}
                </span>
                <span className="rounded-full border border-white/[0.07] bg-white/[0.02] px-2 py-1 text-[10px] text-mist-400">
                  {info.label}
                </span>
                <div className="ml-auto flex items-center gap-2">
                  <span className="hidden font-mono text-[10px] text-mist-500 sm:inline">{video.id}</span>
                  <CopyButton value={video.id} label="Copy ID" />
                </div>
              </div>
            </section>

            <AnalyticsPanel stats={stats} />
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <EmbedPanel video={video} />
          </aside>
        </div>

        <div className="mt-5">
          <SettingsForm video={video} />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
