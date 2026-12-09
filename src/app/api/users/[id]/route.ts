import { NextResponse } from "next/server";
import { deleteUser, getUser, listUsers, listVideos, deleteVideo } from "@/lib/db";
import { apiUser } from "@/lib/session";
import { errorResponse, isSameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);

  const admin = await apiUser();
  if (!admin || admin.role !== "admin") return errorResponse("Forbidden.", 403);

  const { id } = await context.params;
  if (id === admin.id) return errorResponse("You cannot delete your own account.", 400);

  const target = await getUser(id);
  if (!target) return errorResponse("Account not found.", 404);

  if (target.role === "admin") {
    const admins = (await listUsers()).filter((user) => user.role === "admin");
    if (admins.length <= 1) return errorResponse("Keep at least one admin account.", 400);
  }

  const ownedVideos = await listVideos(target.id);
  for (const video of ownedVideos) {
    await deleteVideo(video.id);
  }

  const deleted = await deleteUser(id);
  if (!deleted) return errorResponse("Account not found.", 404);

  return NextResponse.json({ ok: true });
}
