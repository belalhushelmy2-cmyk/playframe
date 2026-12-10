import { NextResponse } from "next/server";
import { createVideo, findVideoByYoutubeId, listVideosWithStats } from "@/lib/db";
import { apiUser } from "@/lib/session";
import { errorResponse, isRecord, isSameOrigin } from "@/lib/http";
import { fetchDailymotionMeta, fetchYoutubeMeta, parseVideoSource } from "@/lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (!user) return errorResponse("Authentication required.", 401);

  return NextResponse.json({ videos: await listVideosWithStats(30, user.id) });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  const user = await apiUser();
  if (!user) return errorResponse("Authentication required.", 401);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("Invalid JSON body.");
  }

  if (!isRecord(payload) || typeof payload.url !== "string") {
    return errorResponse("Send a YouTube URL in the url field.");
  }

  const parsed = parseVideoSource(payload.url);
  if (!parsed) {
    return errorResponse("That does not look like a YouTube or DailyMotion link or video ID.");
  }

  const existing = await findVideoByYoutubeId(parsed.id, user.id);
  if (existing && existing.source === parsed.source) {
    return NextResponse.json(
      { error: "This video is already in your library.", videoId: existing.id },
      { status: 409 },
    );
  }

  const meta =
    parsed.source === "dailymotion"
      ? await fetchDailymotionMeta(parsed.id)
      : await fetchYoutubeMeta(parsed.id);

  const video = await createVideo({
    ownerId: user.id,
    source: parsed.source,
    youtubeId: parsed.id,
    title: meta?.title || `${parsed.source === "dailymotion" ? "DailyMotion" : "YouTube"} video ${parsed.id}`,
    author: meta?.author || "",
  });

  return NextResponse.json({ video }, { status: 201 });
}
