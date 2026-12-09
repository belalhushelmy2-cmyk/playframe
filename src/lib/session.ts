import type { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, createSessionToken, safeNext, verifySessionToken } from "./auth";
import { getUser } from "./db";
import { publicUser, type User, type UserPublic } from "./user";

export async function getCurrentUser(): Promise<UserPublic | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = verifySessionToken(token);
  if (!session.ok) return null;

  const user = await getUser(session.user.id);
  if (!user) return null;
  return publicUser(user);
}

export async function requireUser(next = "/"): Promise<UserPublic> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeNext(next))}`);
  return user as UserPublic;
}

export async function requireAdmin(): Promise<UserPublic> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

export async function apiUser(): Promise<UserPublic | null> {
  return getCurrentUser();
}

export function attachSession(response: NextResponse, user: User, request: Request): void {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const secure = forwarded ? forwarded === "https" : new URL(request.url).protocol === "https:";
  response.cookies.set(SESSION_COOKIE, createSessionToken(user), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    priority: "high",
  });
}
