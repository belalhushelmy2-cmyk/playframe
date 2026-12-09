import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getVideo } from "@/lib/db";
import { frameAncestors } from "@/lib/domains";

function safeEqual(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/embed/")) {
    const response = NextResponse.next();
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "private, no-store");

    const id = pathname.split("/")[2] ?? "";
    try {
      const video = id ? await getVideo(decodeURIComponent(id)) : null;
      if (video) {
        const csp = frameAncestors(video.allowDomains);
        if (csp) response.headers.set("Content-Security-Policy", csp);
      }
    } catch {
      // A database hiccup should not take down the embed page shell.
    }

    return response;
  }

  if (pathname === "/api/track") return NextResponse.next();

  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return NextResponse.next();

  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Basic ")) {
    try {
      const decoded = atob(authorization.slice(6));
      const separator = decoded.indexOf(":");
      const username = separator >= 0 ? decoded.slice(0, separator) : "";
      const givenPassword = separator >= 0 ? decoded.slice(separator + 1) : "";
      if (username === "admin" && safeEqual(givenPassword, password)) {
        return NextResponse.next();
      }
    } catch {
      // Malformed Basic auth header.
    }
  }

  return new NextResponse("Authentication required.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Playframe", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  matcher: ["/((?!_next|favicon.ico|icon.svg|robots.txt).*)"],
};
