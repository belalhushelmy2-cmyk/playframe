import { NextResponse } from "next/server";
import { getVideo } from "@/lib/db";
import { apiUser } from "@/lib/session";
import { errorResponse, isRecord, isSameOrigin } from "@/lib/http";
import { expiryFromTtl, signEmbedToken } from "@/lib/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  const { id } = await context.params;
  const user = await apiUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const video = await getVideo(id);
  if (!video || video.ownerId !== user.id) return errorResponse("Video not found.", 404);

  let payload: unknown = {};
  try {
    payload = await request.json();
  } catch {
    // An empty body is fine; fall back to the saved lifetime.
  }

  const requestedTtl = isRecord(payload) ? payload.ttl : undefined;
  const ttl = requestedTtl === undefined ? video.tokenTtl : requestedTtl;

  if (typeof ttl !== "number" || !Number.isInteger(ttl)) {
    return errorResponse("Token lifetime must be a whole number of seconds.");
  }
  if (ttl !== 0 && (ttl < 60 || ttl > 31_536_000)) {
    return errorResponse("Token lifetime must be 0 or between 60 seconds and 365 days.");
  }

  const expiresAt = expiryFromTtl(ttl);
  const token = signEmbedToken(video.id, expiresAt);

  return NextResponse.json({
    token,
    path: `/embed/${video.id}?token=${encodeURIComponent(token)}`,
    expiresAt: expiresAt === 0 ? null : new Date(expiresAt * 1000).toISOString(),
    ttl,
  });
}
