import { NextResponse } from "next/server";
import { attachSession } from "@/lib/session";
import { safeNext } from "@/lib/auth";
import {
  assignUnownedVideos,
  countUsers,
  createUser,
  findUserByUsername,
} from "@/lib/db";
import { errorResponse, isSameOrigin } from "@/lib/http";
import { hashPassword } from "@/lib/password";
import {
  UsernameTakenError,
  normalizeUsername,
  validatePassword,
  validateUsername,
} from "@/lib/user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

function signupFailure(request: Request, code: string, next: string): NextResponse {
  const url = new URL("/signup", request.url);
  url.searchParams.set("error", code);
  if (next !== "/") url.searchParams.set("next", next);
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Send the signup form as form data.");
  }

  const username = normalizeUsername(String(form.get("username") ?? ""));
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));

  const usernameError = validateUsername(username);
  if (usernameError) return signupFailure(request, "username", next);

  const passwordError = validatePassword(password);
  if (passwordError) return signupFailure(request, "password", next);

  if (password !== confirm) return signupFailure(request, "mismatch", next);

  const existing = await findUserByUsername(username);
  if (existing) return signupFailure(request, "taken", next);

  const passwordHash = await hashPassword(password);

  let user;
  try {
    user = await createUser({ username, passwordHash });
  } catch (error) {
    if (error instanceof UsernameTakenError) return signupFailure(request, "taken", next);
    throw error;
  }

  if (user.role === "admin") {
    try {
      await assignUnownedVideos(user.id);
    } catch {
      // Claiming legacy videos is best effort.
    }
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  attachSession(response, user, request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
