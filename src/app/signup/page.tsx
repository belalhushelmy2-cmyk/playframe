import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/icons";
import { countUsers } from "@/lib/db";
import { SESSION_COOKIE, safeNext, verifySessionToken } from "@/lib/auth";
import { getUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create account",
};

type SignupSearchParams = {
  error?: string;
  next?: string;
};

const ERROR_MESSAGES: Record<string, string> = {
  username: "Username must be 3–32 characters and start with a letter or number.",
  password: "Password must be at least 8 characters.",
  mismatch: "The two passwords do not match.",
  taken: "That username is already taken.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<SignupSearchParams>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = verifySessionToken(token);
  if (session.ok) {
    const user = await getUser(session.user.id);
    if (user) redirect(next);
  }

  const isFirst = (await countUsers()) === 0;
  const error = params.error ? ERROR_MESSAGES[params.error] ?? "Please check the form and try again." : null;

  return (
    <div className="grid min-h-dvh place-items-center px-5 py-12">
      <main className="w-full max-w-sm">
        <Link href="/" className="group flex items-center justify-center gap-2.5">
          <LogoMark className="h-9 w-9 transition group-hover:brightness-105" />
          <span className="text-[17px] font-semibold tracking-tight text-mist-50">playframe</span>
        </Link>

        <div className="mt-7 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 shadow-2xl shadow-black/40 sm:p-7">
          <h1 className="text-xl font-semibold tracking-tight text-mist-50">Create account</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-mist-500">
            {isFirst
              ? "This instance has no accounts yet. The first account becomes the admin."
              : "Create an account to use this Playframe instance."}
          </p>

          {error ? (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-400/20 bg-red-400/[0.08] px-3 py-2 text-xs text-red-200"
            >
              {error}
            </p>
          ) : null}

          <form action="/api/auth/signup" method="post" className="mt-5 space-y-4">
            <input type="hidden" name="next" value={next} />

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium text-mist-300">Username</span>
              <input
                type="text"
                name="username"
                required
                autoFocus
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                className="h-10 w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 text-sm text-mist-100 outline-none transition placeholder:text-mist-500/60 focus:border-signal/60 focus:ring-2 focus:ring-signal/20"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium text-mist-300">Password</span>
              <input
                type="password"
                name="password"
                required
                autoComplete="new-password"
                className="h-10 w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 text-sm text-mist-100 outline-none transition placeholder:text-mist-500/60 focus:border-signal/60 focus:ring-2 focus:ring-signal/20"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium text-mist-300">Confirm password</span>
              <input
                type="password"
                name="confirm"
                required
                autoComplete="new-password"
                className="h-10 w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 text-sm text-mist-100 outline-none transition placeholder:text-mist-500/60 focus:border-signal/60 focus:ring-2 focus:ring-signal/20"
              />
            </label>

            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-signal px-4 text-sm font-semibold text-ink-950 transition hover:bg-signal-soft"
            >
              Create account
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-[11px] text-mist-500">
          Already have an account?{" "}
          <Link href="/login" className="text-mist-300 underline-offset-2 hover:text-mist-100 hover:underline">
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}
