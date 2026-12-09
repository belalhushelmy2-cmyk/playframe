import Link from "next/link";
import { AddVideoDialog } from "@/components/add-video-dialog";
import {
  ActivityIcon,
  ArrowRightIcon,
  FilmIcon,
  KeyIcon,
  PlayIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Thumbnail } from "@/components/thumbnail";
import { getOverviewStats, listVideosWithStats } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { aspectInfo, formatDate, formatNumber, type VideoWithStats } from "@/lib/video";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser("/");
  const videos = await listVideosWithStats(30, user.id);
  const stats = await getOverviewStats(30, user.id);
  const featured = videos[0] ?? null;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20">
        <section className="relative mt-8 overflow-hidden rounded-3xl border border-white/[0.07] bg-white/[0.02]">
          <div className="pointer-events-none absolute -right-40 -top-48 h-[30rem] w-[30rem] rounded-full bg-signal/[0.09] blur-3xl" />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(70%_60%_at_50%_30%,black,transparent)]" />

          <div className="relative grid gap-10 p-6 sm:p-10 lg:grid-cols-[1.06fr_0.94fr] lg:items-center lg:gap-12 lg:p-12">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-signal">
                <span className="h-px w-6 bg-signal/60" />
                Self-hosted video embeds
              </p>

              <h1 className="mt-4 max-w-xl text-[38px] font-semibold leading-[1.04] tracking-[-0.035em] text-mist-50 sm:text-[52px]">
                Your player.
                <br />
                <span className="text-mist-500">YouTube&apos;s bandwidth.</span>
              </h1>

              <p className="mt-5 max-w-lg text-sm leading-relaxed text-mist-400">
                A Bunny-style embed layer with your own chrome, signed links, domain locks and
                analytics. Nothing is re-hosted or proxied — playback streams straight from
                YouTube&apos;s CDN.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <AddVideoDialog variant="large" />
                <a
                  href="#library"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-mist-200 transition hover:border-white/20 hover:bg-white/[0.06]"
                >
                  Browse library
                  <ArrowRightIcon className="h-4 w-4 text-mist-500" />
                </a>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-mist-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-signal" />
                  Custom player chrome
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-signal" />
                  HMAC signed links
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-signal" />
                  frame-ancestors domain lock
                </span>
              </div>
            </div>

            {featured ? <FeaturedCard video={featured} /> : <CodeCard />}
          </div>
        </section>

        <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Videos"
            value={formatNumber(stats.videos)}
            note="in your library"
            icon={<FilmIcon className="h-3.5 w-3.5" />}
          />
          <StatCard
            label="Plays · 30d"
            value={formatNumber(stats.plays)}
            note="started playback"
            icon={<PlayIcon className="h-3.5 w-3.5" />}
          />
          <StatCard
            label="Viewers · 30d"
            value={formatNumber(stats.viewers)}
            note="unique sessions"
            icon={<UsersIcon className="h-3.5 w-3.5" />}
          />
          <StatCard
            label="Avg. watched"
            value={`${stats.avgWatched}%`}
            note="via milestones"
            icon={<ActivityIcon className="h-3.5 w-3.5" />}
          />
        </section>

        <section id="library" className="scroll-mt-24 pt-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-mist-500">Library</p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-mist-50">Your videos</h2>
            </div>
            <p className="text-[11px] text-mist-500">
              {videos.length} {videos.length === 1 ? "video" : "videos"} · stats from the last 30 days
            </p>
          </div>

          {videos.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-16 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-mist-400">
                <FilmIcon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-mist-100">No videos yet</h3>
              <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-mist-500">
                Paste a YouTube link to create your first embeddable player. The file never leaves
                YouTube.
              </p>
              <div className="mt-5 flex justify-center">
                <AddVideoDialog variant="large" />
              </div>
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function FeaturedCard({ video }: { video: VideoWithStats }) {
  const aspect = aspectInfo(video.aspect);

  return (
    <div>
      <Link
        href={`/videos/${video.id}`}
        className="group relative block overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_30px_80px_rgba(0,0,0,0.5)] transition duration-300 hover:border-white/20"
      >
        <div className="relative aspect-video">
          <Thumbnail
            videoId={video.youtubeId}
            alt={video.title}
            loading="eager"
            className="h-full w-full object-cover opacity-90 transition duration-700 group-hover:scale-[1.02] group-hover:opacity-100"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/30" />

          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] font-medium text-white/80 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" />
              Latest
            </span>
            <div className="flex flex-wrap justify-end gap-1.5">
              {video.requireToken && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-1 text-[10px] text-white/75 backdrop-blur-md">
                  <KeyIcon className="h-3 w-3" />
                  Signed
                </span>
              )}
              {video.allowDomains.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-1 text-[10px] text-white/75 backdrop-blur-md">
                  <ShieldIcon className="h-3 w-3" />
                  Locked
                </span>
              )}
              <span className="rounded-full border border-white/15 bg-black/35 px-2 py-1 text-[10px] text-white/75 backdrop-blur-md">
                {aspect.value}
              </span>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4 sm:p-5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white sm:text-base">{video.title}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/55">{video.author || "YouTube"}</p>
            </div>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/95 text-ink-950 shadow-xl transition duration-300 group-hover:scale-105">
              <PlayIcon className="ml-0.5 h-5 w-5" />
            </span>
          </div>
        </div>
      </Link>
      <div className="mt-3 flex items-center justify-between px-1 text-[10px] text-mist-500">
        <span>Open the embed editor</span>
        <span>
          {formatNumber(video.plays30d)} plays · added {formatDate(video.createdAt)}
        </span>
      </div>
    </div>
  );
}

function CodeCard() {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-ink-950/70 p-1.5 shadow-[0_30px_80px_rgba(0,0,0,0.4)]">
      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-ink-900/90">
        <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-3.5 py-3">
          <span className="h-2 w-2 rounded-full bg-white/15" />
          <span className="h-2 w-2 rounded-full bg-white/15" />
          <span className="h-2 w-2 rounded-full bg-white/15" />
          <span className="ml-2 text-[10px] text-mist-500">your first embed</span>
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-[10.5px] leading-relaxed text-mist-400 sm:text-[11px]">
          <code>{`<iframe
  src="https://your.site/embed/…"
  style="width:100%;aspect-ratio:16/9;border:0"
  allow="autoplay; fullscreen"
  allowfullscreen
/>`}</code>
        </pre>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-mist-500">{label}</p>
        <span className="text-mist-500">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-mist-50">{value}</p>
      <p className="mt-0.5 text-[10px] text-mist-500">{note}</p>
    </div>
  );
}

function VideoCard({ video }: { video: VideoWithStats }) {
  return (
    <Link
      href={`/videos/${video.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/80 transition duration-200 hover:-translate-y-0.5 hover:border-white/[0.15] hover:bg-ink-850"
    >
      <div className="relative aspect-video overflow-hidden bg-ink-800">
        <Thumbnail
          videoId={video.youtubeId}
          alt={video.title}
          className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-[1.03] group-hover:opacity-100"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />

        <div className="absolute inset-x-0 top-0 flex flex-wrap gap-1.5 p-2.5">
          {video.requireToken && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[9px] font-medium text-white/75 backdrop-blur-md">
              <KeyIcon className="h-2.5 w-2.5" />
              Signed
            </span>
          )}
          {video.allowDomains.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[9px] font-medium text-white/75 backdrop-blur-md">
              <ShieldIcon className="h-2.5 w-2.5" />
              Locked
            </span>
          )}
          {video.aspect !== "16:9" && (
            <span className="rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[9px] font-medium text-white/75 backdrop-blur-md">
              {video.aspect}
            </span>
          )}
        </div>

        <span className="absolute inset-0 grid place-items-center opacity-0 transition duration-200 group-hover:opacity-100">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-md">
            <PlayIcon className="ml-0.5 h-5 w-5" />
          </span>
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 className="truncate text-[13px] font-medium text-mist-100 transition group-hover:text-white">
            {video.title}
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-mist-500">{video.author || "YouTube"}</p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 text-[10px] text-mist-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <PlayIcon className="h-3 w-3" />
              {formatNumber(video.plays30d)}
            </span>
            <span className="inline-flex items-center gap-1">
              <UsersIcon className="h-3 w-3" />
              {formatNumber(video.viewers30d)}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-mist-400 opacity-0 transition group-hover:opacity-100">
            Open
            <ArrowRightIcon className="h-3 w-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}
