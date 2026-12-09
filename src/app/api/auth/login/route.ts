import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  authConfig,
  createSessionToken,
  safeNext,
  verifyCredentials,
} from "@/lib/auth";
import { errorResponse, isSameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  const config = authConfig();
  if (!config.enabled) {
    return NextResponse.redirect(new URL("/", request.url), 303);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Send the login form as form data.");
  }

  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));

  if (!verifyCredentials(username, password)) {
    // Slow down repeated guesses without locking out a legitimate retry.
    await new Promise((resolve) => setTimeout(resolve, 400));
    const failure = new URL("/login", request.url);
    failure.searchParams.set("error", "1");
    if (next !== "/") failure.searchParams.set("next", next);
    const response = NextResponse.redirect(failure, 303);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(SESSION_COOKIE, createSessionToken(config.username), {
    httpOnly: true,
    secure: isSecure(request),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    priority: "high",
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
