import Link from "next/link";
import { AddVideoDialog } from "@/components/add-video-dialog";
import { LogoMark } from "@/components/icons";
import type { UserPublic } from "@/lib/user";

export function SiteHeader({ user }: { user: UserPublic }) {
  const isAdmin = user.role === "admin";

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5">
        <Link href="/" className="group flex items-center gap-2.5">
          <LogoMark className="h-8 w-8 transition group-hover:brightness-105" />
          <span className="text-[15px] font-semibold tracking-tight text-mist-50">playframe</span>
        </Link>

        <span className="ml-1 hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-mist-400 sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          self-hosted
        </span>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-[11px] text-mist-500 md:inline">Streams via YouTube CDN</span>
          <span className="hidden text-[11px] font-medium text-mist-300 sm:inline">@{user.username}</span>
          {isAdmin ? (
            <Link
              href="/accounts"
              className="hidden h-8 items-center rounded-lg border border-white/10 px-2.5 text-[11px] font-medium text-mist-400 transition hover:border-white/20 hover:bg-white/[0.05] hover:text-mist-100 sm:inline-flex"
            >
              Accounts
            </Link>
          ) : null}
          <form action="/api/auth/logout" method="post">
            <button
              type="submit"
              className="h-8 rounded-lg border border-white/10 px-2.5 text-[11px] font-medium text-mist-400 transition hover:border-white/20 hover:bg-white/[0.05] hover:text-mist-100"
            >
              Sign out
            </button>
          </form>
          <AddVideoDialog />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.06]">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-[11px] text-mist-500 sm:flex-row sm:items-center sm:justify-between">
        <p>Playframe · MIT licensed · self-hosted</p>
        <p>No media is stored or proxied. Playback is served by YouTube.</p>
      </div>
    </footer>
  );
}
