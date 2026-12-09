import { NextResponse } from "next/server";
import { recordEvent } from "@/lib/db";
import { normalizeDomain } from "@/lib/domains";
import { isRecord, isSameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MILESTONES = new Set([25, 50, 75, 100]);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403 });

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  if (!isRecord(payload)) return new NextResponse(null, { status: 400 });

  const { videoId, session, type } = payload;
  if (typeof videoId !== "string" || typeof session !== "string" || !SESSION_RE.test(session)) {
    return new NextResponse(null, { status: 400 });
  }
  if (type !== "play" && type !== "milestone") {
    return new NextResponse(null, { status: 400 });
  }

  let value: number | null = null;
  if (type === "milestone") {
    if (typeof payload.value !== "number" || !MILESTONES.has(payload.value)) {
      return new NextResponse(null, { status: 400 });
    }
    value = payload.value;
  }

  let domain: string | null = null;
  if (typeof payload.domain === "string" && payload.domain.length <= 253) {
    domain = normalizeDomain(payload.domain);
  }

  await recordEvent({ videoId, session, type, value, domain });
  return new NextResponse(null, { status: 204 });
}
