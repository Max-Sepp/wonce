# Wonce

Teams sign up, complete photo challenges, and race up a live leaderboard.

- **`/join`** – create a team (name + passphrase) or join an existing one. Teammates share the passphrase.
- **`/`** – the team's challenge list, kept live (teammates' completions and new challenges appear on their own). Photos are compressed **in the browser** to < 35 KB (WebP, JPEG fallback) before upload; the server re-checks the size and the real file type.
- **`/leaderboard`** – ranking (ties go to whoever got there first) plus a live stream of completions, pushed to the browser over Server-Sent Events (`/api/feed/stream`) with animated updates.
- **`/admin`** – password-protected: create/hide/delete challenges, delete submissions (single or bulk) and teams. Deleting removes points and the stored image.

## Quick start (SQLite)

```bash
cp .env.example .env.local     # set SESSION_SECRET and ADMIN_PASSWORD
npm install
npm run db:migrate             # creates ./data/local.db
npm run db:seed                # optional: adds sample climbing challenges
npm run db:seed:demo           # optional: challenges + 8 demo teams with completions (passphrase: demo-climb)
npm run db:seed:demo -- --reset  # remove the demo teams again before the real event
npm run dev
```

## Database: SQLite locally → Postgres in production

Drizzle ORM. The dialect is picked from `DATABASE_URL`:

| `DATABASE_URL`         | Dialect  | Schema                    | Migrations         |
| ---------------------- | -------- | ------------------------- | ------------------ |
| `file:./data/local.db` | SQLite   | `src/db/schema.sqlite.ts` | `drizzle/sqlite`   |
| `postgres://…`         | Postgres | `src/db/schema.pg.ts`     | `drizzle/postgres` |

To move to Postgres (for example Supabase), set `DATABASE_URL` to the Postgres URL and run `npm run db:migrate`.

**Changing the schema:** edit **both** schema files the same way, then run `npm run db:generate`. That writes migrations for both dialects. App code only uses query-builder features both dialects support, through the single `db`/`schema` export in `src/db/index.ts`.

Moving existing data between databases is not automated. Usually you start production with an empty Postgres database.

## Image storage (`STORAGE_DRIVER`)

All drivers implement the small `StorageDriver` interface in `src/lib/storage/types.ts` (`put / get / delete / publicUrl`).

| Driver         | Notes |
| -------------- | ----- |
| `db` (default) | Stores images as bytes in the database. Needs no setup. Fine at 35 KB per image. |
| `local`        | Saves files to `LOCAL_STORAGE_DIR`. Needs a persistent disk. |
| `supabase`     | Uses the Supabase Storage REST API with the service-role key, which stays on the server only. Create the bucket first. With `SUPABASE_PUBLIC_BUCKET=true`, images are served straight from Supabase's CDN. |
| `s3`           | Works with any S3-compatible store: AWS, Cloudflare R2, MinIO, B2, or Supabase's S3 endpoint. |

Drivers without a public URL are served through `/api/images/<key>`. Keys are random UUIDs that never change, so responses are cached as immutable.

## Security notes

- Team passphrases are hashed with scrypt. Sessions are HMAC-signed, httpOnly cookies.
- Admin login checks the password in constant time and is rate-limited (5 attempts per 15 min per IP). The admin cookie is `SameSite=Strict` and lasts 8 h. Its signing key includes `ADMIN_PASSWORD`, so changing the password signs out every admin.
- Every admin Server Action runs `requireAdmin()` on the server. Next.js checks the request origin on Server Actions, which protects against CSRF.
- Uploads are limited to 35 KB, and the type is read from the file's bytes, not the client's label (JPEG, WebP or PNG only). Images are served with `nosniff` and a strict CSP.
- The rate limiter keeps its counts in memory on each instance. On serverless hosts with many instances, add a rate limit at the edge or WAF as well.

## Live updates

`/leaderboard` keeps an `EventSource` open to `/api/feed/stream`, and a team's `/` page keeps one open to `/api/team/stream` (signed-in teams only). Each server instance runs a hub (`src/lib/live.ts`) with one channel per stream (`board`, `team:<id>`):

- Writes on the same instance call `notifyLive()`, so viewers see them within about 150 ms.
- While anyone is watching, the hub also re-reads the leaderboard every `LIVE_SYNC_MS` (default 3000) and only pushes when something changed. That picks up writes from other instances or replicas without Postgres `LISTEN/NOTIFY`, which doesn't work through Supabase's transaction pooler.

The database is queried once per channel per change, not once per viewer. If a host cuts long-running responses short (serverless timeouts), `EventSource` reconnects by itself and gets a fresh snapshot. Behind nginx, the `X-Accel-Buffering: no` header turns off response buffering.
