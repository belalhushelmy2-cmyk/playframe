import type { Store } from "./types";

const globalForStore = globalThis as unknown as { __playframeStore?: Promise<Store> };

async function resolveStore(): Promise<Store> {
  const mode = process.env.PLAYFRAME_STORE?.trim().toLowerCase();
  const hasSupabase = Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SECRET_KEY?.trim(),
  );
  const useSupabase = mode === "supabase" || (mode !== "sqlite" && hasSupabase);

  if (useSupabase) {
    return (await import("./supabase")).supabaseStore;
  }

  return (await import("./sqlite")).sqliteStore;
}

export function getStore(): Promise<Store> {
  globalForStore.__playframeStore ??= resolveStore();
  return globalForStore.__playframeStore;
}
