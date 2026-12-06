"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRightIcon, PlusIcon, XIcon } from "@/components/icons";

export function AddVideoDialog({ variant = "compact" }: { variant?: "compact" | "large" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, pending]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!url.trim() || pending) return;

    setPending(true);
    setError(null);
    setExistingId(null);

    try {
      const response = await fetch("/api/videos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        video?: { id: string };
        error?: string;
        videoId?: string;
      };

      if (!response.ok || !data.video) {
        setError(data.error || "Could not add that video.");
        if (data.videoId) setExistingId(data.videoId);
        return;
      }

      setOpen(false);
      setUrl("");
      router.push(`/videos/${data.video.id}`);
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  function close() {
    if (pending) return;
    setOpen(false);
    setError(null);
    setExistingId(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === "large"
            ? "inline-flex h-11 items-center gap-2 rounded-xl bg-signal px-5 text-sm font-semibold text-ink-950 shadow-[0_12px_32px_rgba(255,106,61,0.22)] transition hover:brightness-105"
            : "inline-flex h-9 items-center gap-1.5 rounded-lg bg-signal px-3 text-xs font-semibold text-ink-950 shadow-[0_8px_24px_rgba(255,106,61,0.18)] transition hover:brightness-105 sm:px-3.5"
        }
      >
        <PlusIcon className={variant === "large" ? "h-5 w-5" : "h-4 w-4"} />
        {variant === "large" ? (
          "Add a video"
        ) : (
          <>
            <span className="hidden sm:inline">Add video</span>
            <span className="sm:hidden">Add</span>
          </>
        )}
      </button>

      {portalTarget && open &&
        createPortal(
          <div
            className="pf-fade fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-4 py-[12vh] backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-video-title"
            className="pf-pop relative w-full max-w-lg rounded-2xl border border-white/10 bg-ink-900 shadow-[0_40px_120px_rgba(0,0,0,0.6)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-6 py-5">
              <div>
                <h2 id="add-video-title" className="text-base font-semibold text-mist-50">
                  Add a YouTube video
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-mist-400">
                  Paste a link. You get a custom player and embed controls; the video stays on YouTube.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mist-400 transition hover:bg-white/[0.06] hover:text-mist-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="px-6 py-5">
              <label htmlFor="video-url" className="text-[11px] font-medium uppercase tracking-[0.12em] text-mist-400">
                YouTube URL or video ID
              </label>
              <input
                ref={inputRef}
                id="video-url"
                name="url"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setError(null);
                  setExistingId(null);
                }}
                placeholder="https://www.youtube.com/watch?v=…"
                spellCheck={false}
                autoComplete="off"
                className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-ink-950 px-3.5 text-sm text-mist-100 placeholder:text-mist-500 transition focus:border-signal/60 focus:outline-none focus:ring-2 focus:ring-signal/20"
              />
              <p className="mt-2 text-[11px] leading-relaxed text-mist-500">
                Supports watch, youtu.be, Shorts, live and embed links. The video must allow embedding.
              </p>

              {error && (
                <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/[0.06] px-3.5 py-3 text-xs text-red-200">
                  <p>{error}</p>
                  {existingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(`/videos/${existingId}`);
                      }}
                      className="mt-2 inline-flex items-center gap-1 font-medium text-red-100 underline-offset-2 hover:underline"
                    >
                      Open it
                      <ArrowRightIcon className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}

              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={close}
                  disabled={pending}
                  className="rounded-lg px-3.5 py-2 text-xs font-medium text-mist-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending || !url.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-signal px-4 py-2 text-xs font-semibold text-ink-950 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pending && (
                    <span className="pf-spinner h-3.5 w-3.5 rounded-full border-2 border-ink-950/30 border-t-ink-950" />
                  )}
                  {pending ? "Adding…" : "Add video"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        portalTarget,
      )}
    </>
  );
}
