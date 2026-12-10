import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ShieldIcon } from "@/components/icons";
import { EmbedPlayer } from "@/components/player/embed-player";
import { DailymotionPlayer } from "@/components/player/dailymotion-player";
import { getVideo } from "@/lib/db";
import { isDomainAllowed } from "@/lib/domains";
import { verifyEmbedToken } from "@/lib/token";
import { aspectInfo, isAspect, type PlayerOverrides } from "@/lib/video";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const video = await getVideo(id);

  if (!video) {
    return { title: "Video not found", robots: { index: false, follow: false } };
  }

  if (video.requireToken) {
    return { title: "Private video", robots: { index: false, follow: false } };
  }

  const description = video.author ? `${video.title} by ${video.author}` : video.title;

  return {
    title: video.title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title: video.title,
      description,
      type: "video.other",
      images: [{ url: video.poster, width: 1280, height: 720, alt: video.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: video.title,
      description,
      images: [video.poster],
    },
  };
}

function flag(value: string | string[] | undefined): boolean | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return undefined;
}

function numberParam(value: string | string[] | undefined): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : undefined;
}

export default async function EmbedPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const video = await getVideo(id);

  if (!video) notFound();

  if (video.requireToken) {
    const token = typeof query.token === "string" ? query.token : undefined;
    const verification = verifyEmbedToken(video.id, token);

    if (!verification.ok) {
      return (
        <EmbedNotice
          title="Private embed"
          message={
            verification.reason === "expired"
              ? "This signed embed link has expired. Generate a fresh link from the Playframe dashboard."
              : "This video needs a valid signed embed link. Generate one from the Playframe dashboard."
          }
        />
      );
    }
  }

  const headerStore = await headers();
  const referer = headerStore.get("referer");
  let refererHost: string | null = null;

  try {
    refererHost = referer ? new URL(referer).hostname.toLowerCase() : null;
  } catch {
    refererHost = null;
  }

  const selfHost = (headerStore.get("host") ?? "").split(":")[0].toLowerCase();
  const isSelf = Boolean(refererHost && selfHost && refererHost === selfHost);

  if (!isSelf && !isDomainAllowed(refererHost, video.allowDomains)) {
    return (
      <EmbedNotice
        title="Embed restricted"
        message="This video can only be embedded on approved domains. Add this site to the domain lock in the Playframe dashboard."
        detail={refererHost ? `Embedded from ${refererHost}` : undefined}
      />
    );
  }

  const aspect = typeof query.aspect === "string" && isAspect(query.aspect) ? query.aspect : video.aspect;
  const info = aspectInfo(aspect);

  const overrides: PlayerOverrides = {
    autoplay: flag(query.autoplay),
    muted: flag(query.muted),
    loop: flag(query.loop),
    start: numberParam(query.start),
  };

  return (
    <main className="fixed inset-0 flex items-center justify-center overflow-hidden bg-black">
      <div
        className="relative"
        style={{
          width: `min(100vw, calc(100dvh * ${info.ratio}))`,
          aspectRatio: String(info.ratio),
        }}
      >
        {video.source === "dailymotion" ? (
          <DailymotionPlayer
            video={video}
            overrides={overrides}
            sourceDomain={refererHost}
            className="h-full w-full"
          />
        ) : (
          <EmbedPlayer
            video={video}
            overrides={overrides}
            sourceDomain={refererHost}
            className="h-full w-full"
          />
        )}
      </div>
    </main>
  );
}

function EmbedNotice({
  title,
  message,
  detail,
}: {
  title: string;
  message: string;
  detail?: string;
}) {
  return (
    <main className="fixed inset-0 grid place-items-center overflow-hidden bg-ink-950 px-6 text-center">
      <div className="max-w-sm">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-signal">
          <ShieldIcon className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-sm font-semibold text-mist-100">{title}</h1>
        <p className="mt-2 text-xs leading-relaxed text-mist-400">{message}</p>
        {detail && <p className="mt-3 font-mono text-[10px] text-mist-500">{detail}</p>}
        <p className="mt-6 text-[10px] uppercase tracking-[0.18em] text-mist-500">Playframe</p>
      </div>
    </main>
  );
}
