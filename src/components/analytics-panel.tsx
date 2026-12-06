import { ActivityIcon, ClockIcon, PlayIcon, UsersIcon } from "@/components/icons";
import type { VideoStats } from "@/lib/db";
import { formatDay, formatDateTime, formatNumber } from "@/lib/video";

export function AnalyticsPanel({ stats }: { stats: VideoStats }) {
  const daily = stats.daily.slice(-14);
  const max = Math.max(1, ...daily.map((day) => day.plays));
  const maxDomain = Math.max(1, ...stats.domains.map((domain) => domain.plays));

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-ink-900/80">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.06] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-mist-50">Analytics</h2>
          <p className="mt-0.5 text-[11px] text-mist-500">Last 30 days · anonymous, cookie-free sessions</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10px] text-mist-400">
          <ClockIcon className="h-3 w-3" />
          {stats.lastPlayedAt ? `Last play ${formatDateTime(stats.lastPlayedAt)}` : "No plays yet"}
        </span>
      </div>

      <div className="p-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Plays" value={formatNumber(stats.plays)} icon={<PlayIcon className="h-3.5 w-3.5" />} />
          <Metric label="Viewers" value={formatNumber(stats.viewers)} icon={<UsersIcon className="h-3.5 w-3.5" />} />
          <Metric label="Completion" value={`${stats.completionRate}%`} icon={<ActivityIcon className="h-3.5 w-3.5" />} />
          <Metric label="Avg. watched" value={`${stats.avgWatched}%`} icon={<ActivityIcon className="h-3.5 w-3.5" />} />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(220px,1fr)]">
          <div className="rounded-xl border border-white/[0.06] bg-ink-950/50 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-mist-500">Plays · 14 days</p>
              <p className="text-[10px] text-mist-500">{formatNumber(stats.plays)} total</p>
            </div>

            <div className="mt-4 flex h-24 items-end gap-1">
              {daily.map((day) => (
                <div
                  key={day.day}
                  className="group relative h-full flex-1"
                  title={`${formatDay(day.day)} · ${day.plays} ${day.plays === 1 ? "play" : "plays"}`}
                >
                  <div
                    className={`absolute inset-x-0 bottom-0 rounded-t-[3px] transition ${
                      day.plays > 0 ? "bg-signal/65 group-hover:bg-signal" : "bg-white/[0.06]"
                    }`}
                    style={{ height: day.plays > 0 ? `${Math.max(7, (day.plays / max) * 100)}%` : "3px" }}
                  />
                </div>
              ))}
            </div>

            <div className="mt-2 flex justify-between text-[10px] text-mist-500">
              <span>{daily[0] ? formatDay(daily[0].day) : ""}</span>
              <span>Today</span>
            </div>

            {stats.plays === 0 && (
              <p className="mt-3 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-mist-500">
                No plays recorded yet. Open the embed and press play — data appears within a few seconds.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-ink-950/50 p-4">
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-mist-500">Top sources</p>

            {stats.domains.length === 0 ? (
              <p className="mt-3 text-[10px] leading-relaxed text-mist-500">
                Referrer data appears after the first play from an embedded page.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {stats.domains.map((source) => (
                  <li key={source.domain ?? "direct"}>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate text-mist-300">{source.domain ?? "Direct / unknown"}</span>
                      <span className="shrink-0 tabular-nums text-mist-500">{source.plays}</span>
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-mist-400/60"
                        style={{ width: `${Math.max(4, (source.plays / maxDomain) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <p className="mt-4 text-[10px] leading-relaxed text-mist-500">
          Completion and watched percentages are approximated from 25/50/75/100% playback milestones.
          Sessions are stored in your local SQLite database.
        </p>
      </div>
    </section>
  );
}

function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-mist-500">{label}</p>
        <span className="text-mist-500">{icon}</span>
      </div>
      <p className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-mist-50">{value}</p>
    </div>
  );
}
