"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertIcon,
  CheckIcon,
  FilmIcon,
  KeyIcon,
  PlusIcon,
  ShieldIcon,
  TrashIcon,
} from "@/components/icons";
import {
  ASPECT_VALUES,
  TOKEN_TTLS,
  aspectInfo,
  formatTime,
  isKnownTokenTtl,
  type Aspect,
  type Video,
} from "@/lib/video";

type FormState = {
  title: string;
  startAt: string;
  aspect: Aspect;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  captions: boolean;
  color: string;
  allowDomains: string;
  requireToken: boolean;
  tokenTtl: number;
};

const INPUT_CLASS =
  "mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-ink-950 px-3 text-sm text-mist-100 placeholder:text-mist-500 transition focus:border-signal/60 focus:outline-none focus:ring-2 focus:ring-signal/15";
const LABEL_CLASS = "text-[10px] font-medium uppercase tracking-[0.12em] text-mist-500";
const HINT_CLASS = "mt-1.5 text-[10px] leading-relaxed text-mist-500";
const PRESET_COLORS = ["#ff6a3d", "#facc15", "#a3e635", "#38bdf8", "#c084fc", "#f4f4f5"];

function formFromVideo(video: Video): FormState {
  return {
    title: video.title,
    startAt: String(video.startAt),
    aspect: video.aspect,
    autoplay: video.autoplay,
    muted: video.muted,
    loop: video.loop,
    captions: video.captions,
    color: video.color,
    allowDomains: video.allowDomains.join("\n"),
    requireToken: video.requireToken,
    tokenTtl: video.tokenTtl,
  };
}

export function SettingsForm({ video }: { video: Video }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => formFromVideo(video));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
    setMessage(null);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const startAt = Number(form.startAt);
    if (!Number.isInteger(startAt) || startAt < 0 || startAt > 43_200) {
      setError("Start time must be a whole number of seconds between 0 and 43200.");
      return;
    }

    if (!form.title.trim()) {
      setError("Title cannot be empty.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          startAt,
          aspect: form.aspect,
          autoplay: form.autoplay,
          muted: form.muted,
          loop: form.loop,
          captions: form.captions,
          color: form.color,
          allowDomains: form.allowDomains,
          requireToken: form.requireToken,
          tokenTtl: form.tokenTtl,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        video?: Video;
        error?: string;
      };

      if (!response.ok || !data.video) {
        setError(data.error || "Could not save your changes.");
        return;
      }

      setForm(formFromVideo(data.video));
      setMessage("Saved. Existing embeds pick this up on their next load.");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (deleting) return;
    const confirmed = window.confirm(
      `Delete "${video.title}" from Playframe?\n\nThe embed stops working and its analytics are removed. The YouTube video is untouched.`,
    );
    if (!confirmed) return;

    setDeleting(true);
    setError(null);

    try {
      const response = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Could not delete this video.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setDeleting(false);
    }
  }

  const startAtValue = Number(form.startAt);
  const startLabel = Number.isFinite(startAtValue) && startAtValue >= 0 ? formatTime(startAtValue) : "0:00";

  return (
    <>
      <section id="settings" className="scroll-mt-24 rounded-2xl border border-white/[0.07] bg-ink-900/80">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-mist-50">Settings</h2>
            <p className="mt-0.5 text-[11px] text-mist-500">Player defaults, access rules and signed links.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10px] text-mist-400">
            <FilmIcon className="h-3 w-3" />
            {aspectInfo(form.aspect).value}
          </span>
        </div>

        <form onSubmit={save}>
          <div className="grid gap-x-8 gap-y-8 p-5 sm:p-6 lg:grid-cols-2">
            <fieldset>
              <legend className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist-400">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-white/[0.04] text-mist-300">
                  <FilmIcon className="h-3.5 w-3.5" />
                </span>
                Playback
              </legend>

              <div className="mt-4 space-y-4">
                <label className="block">
                  <span className={LABEL_CLASS}>Title</span>
                  <input
                    value={form.title}
                    onChange={(event) => update("title", event.target.value)}
                    maxLength={200}
                    className={INPUT_CLASS}
                    placeholder="Video title"
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="start-at" className={LABEL_CLASS}>
                      Start at
                    </label>
                    <div className="relative">
                      <input
                        id="start-at"
                        type="number"
                        min={0}
                        max={43_200}
                        value={form.startAt}
                        onChange={(event) => update("startAt", event.target.value)}
                        className={`${INPUT_CLASS} pr-16 tabular-nums`}
                      />
                      <span className="pointer-events-none absolute bottom-0 right-3 flex h-10 items-center text-[10px] tabular-nums text-mist-500">
                        {startLabel}
                      </span>
                    </div>
                    <p className={HINT_CLASS}>Seconds from the start.</p>
                  </div>

                  <label className="block">
                    <span className={LABEL_CLASS}>Aspect ratio</span>
                    <select
                      value={form.aspect}
                      onChange={(event) => update("aspect", event.target.value as Aspect)}
                      className={INPUT_CLASS}
                    >
                      {ASPECT_VALUES.map((value) => (
                        <option key={value} value={value}>
                          {aspectInfo(value).label}
                        </option>
                      ))}
                    </select>
                    <p className={HINT_CLASS}>Sets the embed footprint.</p>
                  </label>
                </div>

                <div>
                  <span className={LABEL_CLASS}>Accent color</span>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {PRESET_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => update("color", color)}
                        aria-label={`Use accent color ${color}`}
                        aria-pressed={form.color === color}
                        className={`grid h-7 w-7 place-items-center rounded-full border-2 transition ${
                          form.color === color ? "border-white/80" : "border-transparent hover:border-white/30"
                        }`}
                        style={{ background: color }}
                      >
                        {form.color === color && <CheckIcon className="h-3.5 w-3.5 text-black/70" />}
                      </button>
                    ))}

                    <label
                      className="relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-white/15 bg-white/[0.04] text-mist-400 transition hover:border-white/30"
                      title="Custom color"
                    >
                      <input
                        type="color"
                        value={form.color}
                        onChange={(event) => update("color", event.target.value)}
                        className="absolute -inset-2 h-12 w-12 cursor-pointer opacity-0"
                        aria-label="Custom accent color"
                      />
                      <PlusIcon className="h-3 w-3" />
                    </label>
                  </div>
                  <p className={HINT_CLASS}>Used for the play button, progress and highlights.</p>
                </div>

                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-ink-950/40 px-3.5">
                  <Toggle
                    label="Autoplay"
                    description="Try to start when the embed loads. Browsers may require it to be muted."
                    checked={form.autoplay}
                    onChange={(value) => update("autoplay", value)}
                  />
                  <Toggle
                    label="Start muted"
                    description="Begins with sound off and shows an unmute prompt."
                    checked={form.muted}
                    onChange={(value) => update("muted", value)}
                  />
                  <Toggle
                    label="Loop"
                    description="Restart automatically when the video ends."
                    checked={form.loop}
                    onChange={(value) => update("loop", value)}
                  />
                  <Toggle
                    label="Captions on by default"
                    description="Asks YouTube to show available captions at start."
                    checked={form.captions}
                    onChange={(value) => update("captions", value)}
                  />
                </div>
              </div>
            </fieldset>

            <fieldset>
              <legend className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist-400">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-white/[0.04] text-mist-300">
                  <ShieldIcon className="h-3.5 w-3.5" />
                </span>
                Access
              </legend>

              <div className="mt-4 space-y-4">
                <label className="block">
                  <span className={LABEL_CLASS}>Allowed domains</span>
                  <textarea
                    value={form.allowDomains}
                    onChange={(event) => update("allowDomains", event.target.value)}
                    rows={4}
                    spellCheck={false}
                    placeholder={"example.com\napp.example.com"}
                    className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-ink-950 px-3 py-2.5 font-mono text-xs leading-relaxed text-mist-100 placeholder:text-mist-500 transition focus:border-signal/60 focus:outline-none focus:ring-2 focus:ring-signal/15"
                  />
                  <p className={HINT_CLASS}>
                    One host per line. Subdomains are included. Empty means any site. Enforced with
                    frame-ancestors.
                  </p>
                </label>

                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-ink-950/40 px-3.5">
                  <Toggle
                    label="Require signed links"
                    description="Reject unsigned embed URLs. Generate expiring links from the embed panel or your backend."
                    checked={form.requireToken}
                    onChange={(value) => update("requireToken", value)}
                  />
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-ink-950/40 p-3.5">
                  <label className="block">
                    <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-mist-500">
                      <KeyIcon className="h-3 w-3" />
                      Default link lifetime
                    </span>
                    <select
                      value={form.tokenTtl}
                      onChange={(event) => update("tokenTtl", Number(event.target.value))}
                      className={INPUT_CLASS}
                    >
                      {TOKEN_TTLS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                      {!isKnownTokenTtl(form.tokenTtl) && (
                        <option value={form.tokenTtl}>{form.tokenTtl} seconds</option>
                      )}
                    </select>
                    <p className={HINT_CLASS}>
                      Used as the starting value when signing new links. Existing links keep their own
                      expiry. Turning signed links on immediately blocks unsigned embeds.
                    </p>
                  </label>
                </div>
              </div>
            </fieldset>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div aria-live="polite" className="min-h-[18px]">
              {error ? (
                <p className="flex items-start gap-1.5 text-[11px] text-red-300">
                  <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {error}
                </p>
              ) : message ? (
                <p className="flex items-start gap-1.5 text-[11px] text-emerald-300/90">
                  <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {message}
                </p>
              ) : (
                <p className="text-[10px] text-mist-500">Changes apply to new and reloaded embeds.</p>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-signal px-4 text-xs font-semibold text-ink-950 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && (
                <span className="pf-spinner h-3.5 w-3.5 rounded-full border-2 border-ink-950/25 border-t-ink-950" />
              )}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </section>

      <section className="mt-5 rounded-2xl border border-red-500/15 bg-red-500/[0.025] p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <h2 className="text-sm font-medium text-red-200">Delete video</h2>
          <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-mist-500">
            Removes this embed and its analytics from Playframe. The YouTube video and your account are
            untouched.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void remove()}
          disabled={deleting}
          className="mt-4 inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/25 px-3.5 text-xs font-medium text-red-200 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-60 sm:mt-0"
        >
          {deleting ? (
            <span className="pf-spinner h-3.5 w-3.5 rounded-full border-2 border-red-200/25 border-t-red-200" />
          ) : (
            <TrashIcon className="h-3.5 w-3.5" />
          )}
          {deleting ? "Deleting…" : "Delete video"}
        </button>
      </section>
    </>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-mist-200">{label}</p>
        <p className="mt-0.5 text-[10px] leading-relaxed text-mist-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition ${
          checked ? "border-signal/50 bg-signal" : "border-white/10 bg-white/[0.06]"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition ${
            checked ? "left-[18px] bg-ink-950" : "left-0.5 bg-mist-400"
          }`}
        />
      </button>
    </div>
  );
}
