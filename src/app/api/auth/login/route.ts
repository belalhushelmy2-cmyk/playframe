import { NextResponse } from "next/server";
import { attachSession } from "@/lib/session";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  safeNext,
} from "@/lib/auth";
import { findUserByUsername } from "@/lib/db";
import { errorResponse, isSameOrigin } from "@/lib/http";
import { verifyPassword } from "@/lib/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Send the login form as form data.");
  }

  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));

  const user = await findUserByUsername(username);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const failure = new URL("/login", request.url);
    failure.searchParams.set("error", "1");
    if (next !== "/") failure.searchParams.set("next", next);
    const response = NextResponse.redirect(failure, 303);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  attachSession(response, user, request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
