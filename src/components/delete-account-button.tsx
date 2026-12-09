"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteAccountButton({
  userId,
  disabled,
  disabledReason,
}: {
  userId: string;
  disabled: boolean;
  disabledReason?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (disabled) return;
    if (!window.confirm("Delete this account? Their videos and embeds will be removed.")) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not delete the account.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the account.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={disabled || pending}
        title={disabledReason}
        className="h-8 rounded-lg border border-red-400/20 px-2.5 text-[11px] font-medium text-red-200 transition hover:border-red-400/40 hover:bg-red-400/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error ? <span className="max-w-32 text-[10px] text-red-300">{error}</span> : null}
    </div>
  );
}
