import { connection } from "next/server";
import { KEY_PATTERN, storage } from "@/lib/storage";

// Serves images for storage drivers without a public URL (db, local, private buckets).
// Keys are random UUIDs and immutable, so responses can be cached forever.
export async function GET(_req: Request, ctx: RouteContext<"/api/images/[key]">) {
  await connection();
  const { key } = await ctx.params;
  if (!KEY_PATTERN.test(key)) return new Response("Not found", { status: 404 });
  const obj = await storage().get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(obj.data), {
    headers: {
      "Content-Type": obj.contentType,
      "Content-Length": String(obj.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
