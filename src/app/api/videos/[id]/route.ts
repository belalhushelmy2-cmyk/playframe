import { NextResponse } from "next/server";
import { deleteVideo, getVideo, updateVideo } from "@/lib/db";
import { apiUser } from "@/lib/session";
import { parseDomains } from "@/lib/domains";
import { errorResponse, isRecord, isSameOrigin } from "@/lib/http";
import { isAspect, type VideoPatch } from "@/lib/video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  const { id } = await context.params;
  const user = await apiUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const video = await getVideo(id);
  if (!video || video.ownerId !== user.id) return errorResponse("Video not found.", 404);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("Invalid JSON body.");
  }

  if (!isRecord(payload)) return errorResponse("Invalid request body.");

  const patch: VideoPatch = {};

  if ("title" in payload) {
    if (typeof payload.title !== "string") return errorResponse("Title must be a string.");
    const title = payload.title.trim();
    if (!title || title.length > 200) return errorResponse("Title must be between 1 and 200 characters.");
    patch.title = title;
  }

  if ("startAt" in payload) {
    if (typeof payload.startAt !== "number" || !Number.isInteger(payload.startAt)) {
      return errorResponse("Start time must be a whole number of seconds.");
    }
    if (payload.startAt < 0 || payload.startAt > 43_200) {
      return errorResponse("Start time must be between 0 and 43200 seconds.");
    }
    patch.startAt = payload.startAt;
  }

  if ("aspect" in payload) {
    if (!isAspect(payload.aspect)) return errorResponse("Unsupported aspect ratio.");
    patch.aspect = payload.aspect;
  }

  for (const key of ["autoplay", "muted", "loop", "captions", "requireToken"] as const) {
    if (key in payload) {
      if (typeof payload[key] !== "boolean") return errorResponse(`${key} must be true or false.`);
      patch[key] = payload[key] as boolean;
    }
  }

  if ("color" in payload) {
    if (typeof payload.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(payload.color)) {
      return errorResponse("Accent color must be a hex color like #ff6a3d.");
    }
    patch.color = payload.color.toLowerCase();
  }

  if ("allowDomains" in payload) {
    const parsed = parseDomains(payload.allowDomains);
    if (parsed.invalid.length > 0) {
      return errorResponse(`Invalid domain${parsed.invalid.length > 1 ? "s" : ""}: ${parsed.invalid.slice(0, 3).join(", ")}`);
    }
    if (parsed.tooMany) return errorResponse("You can allow up to 25 domains.");
    patch.allowDomains = parsed.domains;
  }

  if ("tokenTtl" in payload) {
    const ttl = payload.tokenTtl;
    if (typeof ttl !== "number" || !Number.isInteger(ttl)) {
      return errorResponse("Token lifetime must be a whole number of seconds.");
    }
    if (ttl !== 0 && (ttl < 60 || ttl > 31_536_000)) {
      return errorResponse("Token lifetime must be 0 or between 60 seconds and 365 days.");
    }
    patch.tokenTtl = ttl;
  }

  if (Object.keys(patch).length === 0) {
    return errorResponse("No supported changes were provided.");
  }

  const updated = await updateVideo(id, patch);
  if (!updated) return errorResponse("Video not found.", 404);

  return NextResponse.json({ video: updated });
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  const { id } = await context.params;
  const user = await apiUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const video = await getVideo(id);
  if (!video || video.ownerId !== user.id) return errorResponse("Video not found.", 404);

  if (!(await deleteVideo(id))) return errorResponse("Video not found.", 404);

  return new NextResponse(null, { status: 204 });
}
