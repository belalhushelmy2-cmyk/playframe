# Playframe

**Self-hosted video embeds with your player, YouTube's bandwidth.**

Playframe is an open-source, Bunny-style embedding layer for YouTube videos. It gives you a
library, custom player chrome, signed embed links, domain locking and first-party analytics —
without downloading, re-hosting or proxying a single video byte. Playback is streamed directly
from YouTube's CDN through the official YouTube IFrame Player API.

- **MIT licensed** and fully self-hostable.
- **No media storage.** The SQLite database only holds metadata and analytics.
- **Custom player:** play/pause, seek, volume, fullscreen, 0.25×–2× speed and a quality menu.
- **Signed embeds:** HMAC-SHA256 links with optional expiry.
- **Domain locking:** `frame-ancestors` CSP plus a server-side referrer check.
- **Analytics:** plays, unique sessions, 25/50/75/100% milestones and top referrer domains.
- **Small footprint:** Next.js standalone build, SQLite through Node's built-in `node:sqlite`.

> Playframe is not affiliated with YouTube or Google. It is a control and analytics layer around
> the official embedded player. You are responsible for the content you embed and for complying
> with the [YouTube Terms of Service](https://www.youtube.com/t/terms) and the embedded-player
> policies that apply to your use case.

## How it works

```
Browser ──► Playframe embed page (token + domain checks)
              │
              └──► YouTube IFrame Player API (youtube-nocookie.com)
                     └──► video segments stream from YouTube's CDN
```

Playframe stores a YouTube video ID, title, author, thumbnail URL, player preferences and access
rules. The embed page verifies signed links and allowed domains on the server, sets the
`frame-ancestors` CSP in `src/proxy.ts`, and renders a client-side player. The player uses
`controls: 0` and drives the official iframe through the IFrame Player API to render custom
controls.

No video data is fetched by Playframe. Thumbnails are loaded from `i.ytimg.com`; the video itself
is played by YouTube.

## Quick start

Requirements: **Node.js 24+** (Node 22.13+ may work), npm, and a modern browser.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. The library is seeded with Big Buck Bunny on first run. Set
`SEED_DEMO=false` to start empty.

Production build:

```bash
npm run build
npm start
```

The app writes to `./data` by default: `playframe.db` plus an auto-generated `.embed-secret`.
Persist and back up that directory. Serverless hosts need the Supabase Storage backend below.

## Supabase Storage (serverless)

SQLite lives on local disk, which is ephemeral on serverless hosts. For Vercel, Playframe can keep
its library and analytics in two JSON documents in a private Supabase Storage bucket instead.

1. Create a **private** bucket named `playframe` in Supabase (Storage → New bucket, Public off).
   From a shell:

   ```bash
   curl -X POST "$SUPABASE_URL/storage/v1/bucket" \
     -H "apikey: $SUPABASE_SECRET_KEY" \
     -H "Authorization: Bearer $SUPABASE_SECRET_KEY" \
     -H "content-type: application/json" \
     -d '{"id":"playframe","name":"playframe","public":false}'
   ```

2. Set the backend variables:

   ```bash
   SUPABASE_URL=https://<project>.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   SUPABASE_STORAGE_BUCKET=playframe
   SUPABASE_STORAGE_PREFIX=state
   EMBED_SECRET=<a long random string>
   ```

   Setting `SUPABASE_URL` and `SUPABASE_SECRET_KEY` switches the backend automatically. Use
   `PLAYFRAME_STORE=sqlite` to force the local database instead.

3. Keep `SUPABASE_SECRET_KEY` server-side only — never rename it to `NEXT_PUBLIC_*` and never ship
   it to the browser. The bucket stays private; Playframe reads and writes it from route handlers
   and Server Components.

`EMBED_SECRET` is required on multi-instance/serverless deployments. Without it each instance
would generate its own signing secret and previously issued embed links would stop validating.

The documents live at `state/videos.json` and `state/events.json` (override with
`SUPABASE_STORAGE_PREFIX`). Writes are read-modify-write with last-write-wins semantics, reads are
cached in-process for two seconds, and analytics are capped at the newest 5,000 events / 120 days.
That is a good fit for a demo or small library; for heavier multi-tenant use, replace the storage
adapter with Postgres.

## Deploy on Vercel

1. Import the repository at <https://vercel.com/new>. The framework preset is Next.js.
2. Select Node.js 24.x and keep the default build command (`npm run build`).
3. Add `EMBED_SECRET`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` and
   `SUPABASE_STORAGE_PREFIX`. Add `ADMIN_PASSWORD` if the dashboard should not be public, plus
   `ADMIN_USER` and `AUTH_SECRET` if you want a custom username or a dedicated session secret.
4. Deploy. Playback still streams directly from YouTube; Vercel only serves the player shell,
   dashboard and analytics API.

Or with the CLI:

```bash
npx vercel --prod
```

## Docker

```bash
docker compose up -d --build
```

or without Compose:

```bash
docker build -t playframe .
docker run -d -p 3000:3000 \
  -v playframe-data:/app/data \
  -e ADMIN_PASSWORD='change-me' \
  playframe
```

The image builds with `BUILD_STANDALONE=1`, runs the Next.js standalone server as the unprivileged
`node` user, and keeps the database in the `/app/data` volume. Local `npm run build` stays in normal
output mode so `npm start` works without the standalone warning.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `EMBED_SECRET` | random, persisted in `data/.embed-secret` | HMAC secret for signed links. Set it explicitly when running more than one instance or using Supabase. |
| `ADMIN_PASSWORD` | empty (auth off) | Enables the `/login` account for the dashboard and management APIs. Use HTTPS. |
| `ADMIN_USER` | `admin` | Username for the dashboard account. |
| `AUTH_SECRET` | fallback chain | HMAC secret for login sessions. Falls back to `EMBED_SECRET`, then `ADMIN_PASSWORD`. Set a long random value in production. |
| `DATA_DIR` | `./data` | Directory for the SQLite database and the generated secret. |
| `SEED_DEMO` | `true` | Seeds Big Buck Bunny when the library is empty. Set to `false` to disable. |
| `PLAYFRAME_STORE` | auto | `sqlite` or `supabase`. Auto-detects Supabase when `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are set. |
| `SUPABASE_URL` | empty | Supabase project URL for the Storage backend. |
| `SUPABASE_SECRET_KEY` | empty | Server-only Supabase secret key. Never expose it to the client. |
| `SUPABASE_STORAGE_BUCKET` | `playframe` | Private bucket that holds the library and analytics documents. |
| `SUPABASE_STORAGE_PREFIX` | `state` | Folder inside the bucket for `videos.json` and `events.json`. |
| `PORT` / `HOSTNAME` | Next.js defaults | Standard Next.js server settings. The Docker image sets `3000` and `0.0.0.0`. |

Copy `.env.example` to `.env.local` for local development. Environment variables are read at
runtime by the server.

### Dashboard login

Set `ADMIN_PASSWORD` to enable the account (username `admin` by default, or `ADMIN_USER`). The
dashboard then redirects to `/login`, verifies the credentials and sets a signed, `HttpOnly`,
`SameSite=Lax` session cookie for seven days. **Sign out** is in the header. Failed attempts are
slowed down, and only same-site `next` paths are accepted after signing in.

Sessions are signed with `AUTH_SECRET` (falling back to `EMBED_SECRET`, then `ADMIN_PASSWORD`).
Keep the signing secret stable across deploys. Rotating the signing secret signs everyone out;
rotating only `ADMIN_PASSWORD` does not invalidate existing sessions when `EMBED_SECRET` or
`AUTH_SECRET` is set.

HTTP Basic auth with the same credentials is still accepted for scripts and `curl`.

## Using Playframe

1. **Add a video** from the header. Paste a watch, `youtu.be`, Shorts, live or embed URL.
2. **Tune the player** in Settings: start time, aspect ratio, accent color, autoplay, muted start,
   loop and captions.
3. **Set access rules.** Add allowed domains and/or require signed links.
4. **Copy the embed code** from the video page. The snippet is responsive and uses an
   aspect-ratio box.

### Embed URL parameters

```
/embed/<videoId>?token=<signed>&autoplay=1&muted=1&loop=1&start=30&aspect=9:16
```

| Parameter | Values | Notes |
| --- | --- | --- |
| `token` | signed token | Required when the video requires signed links. |
| `autoplay` | `1` / `0` | Overrides the saved default. Browsers may require muted autoplay. |
| `muted` | `1` / `0` | Overrides the saved default. |
| `loop` | `1` / `0` | Overrides the saved default. |
| `start` | seconds | Overrides the saved start time. |
| `aspect` | `16:9`, `9:16`, `1:1`, `4:3` | Overrides the embed footprint. |

When autoplay is blocked, Playframe retries muted and shows a **Tap to unmute** prompt. Speed is
stored per browser. Quality selection is a suggestion; YouTube's adaptive player may keep its own
level. The UI shows the level YouTube reports and says when a selection was not applied.

### Keyboard shortcuts

In an embed, with the player focused:

- `Space` / `K` — play / pause
- `←` / `J` — back 5 seconds
- `→` / `L` — forward 5 seconds
- `↑` — volume up 10%
- `↓` — volume down 10%
- `M` — mute / unmute
- `F` — fullscreen
- `0`–`9` — seek to 0–90%

### Signed embed links

Enable **Require signed links** in Settings. Unsigned embed URLs are rejected, and the embed page
does not expose the video title in its metadata. Generate a link from the Embed panel or from your
own backend:

```bash
curl -X POST http://localhost:3000/api/videos/<videoId>/sign \
  -H "content-type: application/json" \
  -H "authorization: Basic $(printf 'admin:%s' "$ADMIN_PASSWORD" | base64)" \
  -d '{"ttl": 3600}'
```

`ttl` is in seconds; `0` means the link never expires. The response contains `token`, `path`,
`expiresAt` and the resolved `ttl`. Tokens are bound to the video ID and expiry with
HMAC-SHA256.

### Domain locking

Allowed domains are normalized to bare hostnames. An entry covers that host and all of its
subdomains. The server sets a `Content-Security-Policy` with `frame-ancestors` on the embed
request, so browsers refuse to render the embed on other sites. A server-side referrer check also
rejects known-bad referrers. Missing referrers are allowed on purpose (privacy settings and direct
previews), with the CSP remaining the primary frame lock.

Local development entries such as `localhost` and IP addresses also allow HTTP on any port; normal
domains require HTTPS.

### Link-copy deterrence

The embed player places a transparent click shield over YouTube's iframe, disables the context menu
on Playframe's surface, prevents text selection and image dragging, and no longer renders a
"Watch on YouTube" link. The iframe is also removed from the tab order and hidden from assistive
tech so keyboard users cannot reach YouTube's internal links. This blocks the usual right-click →
"Copy video URL" flow and YouTube's own logo/context-menu links during normal use. Playback errors
show only **Try again**.

`controlsList="nodownload"` only exists on native `<video>` elements. YouTube renders its own media
inside a cross-origin iframe, so the click shield is the equivalent control for this surface.

This is deterrence, not DRM. The YouTube video id is still present in the iframe URL, the page
source and DevTools, and the browser address bar still contains the embed URL. A determined viewer
can extract the id; hiding it completely would mean not using YouTube's player, which is outside
Playframe's YouTube-only model. YouTube's branding and pause overlays can still be visible — the
shield blocks interaction with them, not their display.

## API

All management endpoints require the same origin (when an `Origin` header is present) and, if
`ADMIN_PASSWORD` is set, either a signed-in dashboard session or HTTP Basic auth.

| Method | Path | Body / result |
| --- | --- | --- |
| `GET` | `/api/videos` | `{ videos: [...] }` with 30-day stats. |
| `POST` | `/api/videos` | `{ "url": "https://youtu.be/…" }` → `201 { video }`; duplicate → `409`. |
| `PATCH` | `/api/videos/:id` | Partial `title`, `startAt`, `aspect`, `autoplay`, `muted`, `loop`, `captions`, `color`, `allowDomains`, `requireToken`, `tokenTtl`. |
| `DELETE` | `/api/videos/:id` | `204` on success. |
| `POST` | `/api/videos/:id/sign` | `{ "ttl": 3600 }` → `{ token, path, expiresAt, ttl }`. |
| `POST` | `/api/track` | Public, same-origin. `{ videoId, session, type, value?, domain? }`. |

`GET /api/videos` is convenient for CI or a custom dashboard, but keep management APIs behind
`ADMIN_PASSWORD` in production.

## Analytics

Playback events are stored locally in SQLite:

- `play` when playback first starts for the current player mount.
- `milestone` at 25%, 50%, 75% and 100%, deduplicated per session.
- Referrer host recorded from the embed request.

Sessions are anonymous, cookie-free IDs kept in `sessionStorage` by the player. **Completion** is
the share of plays that reached 100%; **Average watched** is the mean of each session's highest
milestone. These are approximations, not frame-accurate watch time. No third-party analytics or
cookies are involved.

## Limitations

- **Quality control is a suggestion.** YouTube's current adaptive/SABR player often ignores
  `setPlaybackQuality()`, the `vq` player parameter and `suggestedQuality`; the UI shows the actual
  level from `getPlaybackQuality()` and says when YouTube kept its own choice. Guaranteed rendition
  control needs self-hosted HLS/DASH, not the YouTube iframe.
- **Embedding must be allowed.** Private, removed, age-restricted, region-locked or
  embedding-disabled videos cannot be played. YouTube may also show a sign-in or bot check in some
  networks/browser environments; the player surfaces an error and a retry action.
- **No DRM or downloading.** Playframe never downloads or proxies media.
- **YouTube only.** Other sources would need a different player backend.
- **Single-node SQLite by default.** Fine for a small self-hosted deployment. The optional Supabase
  Storage backend uses two JSON documents with last-write-wins writes; it is intended for small
  libraries and demos, not high-concurrency analytics. For that, plug in Postgres.

## Development

```bash
npm run dev        # Next.js dev server
npm run typecheck  # TypeScript
npm test           # Vitest: URL parsing, tokens, domains/CSP
npm run build      # production build
```

Tests live in `tests/`. The player and dashboard are client components under `src/components`;
server-only data access lives in `src/lib`. The embed security layer is in `src/proxy.ts`.

## License

MIT — see [LICENSE](./LICENSE).
