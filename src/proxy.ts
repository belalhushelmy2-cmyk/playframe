import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authConfig, verifySessionToken } from "@/lib/auth";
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

  // The login page and its handlers are the only dashboard surfaces that must
  // stay reachable without a session.
  if (pathname === "/login" || pathname.startsWith("/api/auth/")) return NextResponse.next();

  if (pathname === "/api/track") return NextResponse.next();

  const config = authConfig();
  if (!config.enabled) return NextResponse.next();

  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (session.ok) return NextResponse.next();

  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Basic ")) {
    try {
      const decoded = atob(authorization.slice(6));
      const separator = decoded.indexOf(":");
      const username = separator >= 0 ? decoded.slice(0, separator) : "";
      const givenPassword = separator >= 0 ? decoded.slice(separator + 1) : "";
      if (username === config.username && safeEqual(givenPassword, config.password)) {
        return NextResponse.next();
      }
    } catch {
      // Malformed Basic auth header.
    }
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
  const redirect = NextResponse.redirect(loginUrl);
  redirect.headers.set("Cache-Control", "no-store");
  return redirect;
}

export const config = {
  matcher: ["/((?!_next|favicon.ico|icon.svg|robots.txt).*)"],
};
