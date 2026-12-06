import Link from "next/link";
import { LogoMark } from "@/components/icons";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <LogoMark className="mx-auto h-10 w-10" />
        <p className="mt-6 text-[10px] font-medium uppercase tracking-[0.2em] text-mist-500">404</p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-mist-50">This page is off air</h1>
        <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-mist-400">
          The video or page you are looking for does not exist. It may have been deleted.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-9 items-center rounded-lg bg-white px-4 text-xs font-semibold text-ink-950 transition hover:bg-white/85"
        >
          Back to library
        </Link>
      </div>
    </main>
  );
}
