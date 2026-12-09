import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";
import { DeleteAccountButton } from "@/components/delete-account-button";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { listUsers, listVideos } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { formatDate } from "@/lib/video";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Accounts",
};

export default async function AccountsPage() {
  const user = await requireAdmin();
  const [users, videos] = await Promise.all([listUsers(), listVideos()]);
  const videoCounts = new Map<string, number>();
  for (const video of videos) {
    if (video.ownerId) videoCounts.set(video.ownerId, (videoCounts.get(video.ownerId) ?? 0) + 1);
  }
  const admins = users.filter((candidate) => candidate.role === "admin").length;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader user={user} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-7">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[11px] text-mist-400 transition hover:text-mist-200"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Library
        </Link>

        <div className="mt-4">
          <h1 className="text-2xl font-semibold tracking-tight text-mist-50">Accounts</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-mist-500">
            Manage who can use this Playframe instance. Deleting an account removes its videos and
            embeds.
          </p>
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/80">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.14em] text-mist-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Videos</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {users.map((account) => {
                  const isSelf = account.id === user.id;
                  const isLastAdmin = account.role === "admin" && admins <= 1;
                  const disabled = isSelf || isLastAdmin;
                  const reason = isSelf
                    ? "You cannot delete your own account."
                    : isLastAdmin
                      ? "Keep at least one admin account."
                      : undefined;

                  return (
                    <tr key={account.id} className="text-mist-200">
                      <td className="px-4 py-3">
                        <span className="font-medium text-mist-100">@{account.username}</span>
                        {isSelf ? (
                          <span className="ml-2 rounded-full border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9px] text-mist-400">
                            you
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            account.role === "admin"
                              ? "border border-signal/30 bg-signal/10 text-signal"
                              : "border border-white/10 bg-white/[0.03] text-mist-400"
                          }`}
                        >
                          {account.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-mist-400">{videoCounts.get(account.id) ?? 0}</td>
                      <td className="px-4 py-3 text-mist-400">{formatDate(account.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <DeleteAccountButton
                          userId={account.id}
                          disabled={disabled}
                          disabledReason={reason}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {users.length === 0 ? (
            <p className="px-4 py-6 text-xs text-mist-500">No accounts yet.</p>
          ) : null}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
