import { requiredEnv } from "../env";
import type { StorageDriver } from "./types";

/**
 * Supabase Storage via its REST API (no SDK). Uses the service-role key, so it
 * must only ever run on the server.
 * If SUPABASE_PUBLIC_BUCKET=true the bucket is public and images are served
 * straight from Supabase's CDN; otherwise they are proxied through the app.
 */
export function supabaseStorage(): StorageDriver {
  const base = requiredEnv("SUPABASE_URL").replace(/\/$/, "");
  const key = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
  const bucket = process.env.SUPABASE_BUCKET || "submissions";
  const isPublic = process.env.SUPABASE_PUBLIC_BUCKET === "true";
  const auth = { Authorization: `Bearer ${key}`, apikey: key };
  const objUrl = (k: string) => `${base}/storage/v1/object/${bucket}/${encodeURIComponent(k)}`;

  return {
    async put(k, data, contentType) {
      const res = await fetch(objUrl(k), {
        method: "POST",
        headers: { ...auth, "Content-Type": contentType, "x-upsert": "false", "Cache-Control": "31536000" },
        body: new Uint8Array(data),
      });
      if (!res.ok) throw new Error(`Supabase upload failed: ${res.status} ${await res.text()}`);
    },
    async get(k) {
      const res = await fetch(`${base}/storage/v1/object/authenticated/${bucket}/${encodeURIComponent(k)}`, {
        headers: auth,
        cache: "no-store",
      });
      if (res.status === 400 || res.status === 404) return null;
      if (!res.ok) throw new Error(`Supabase download failed: ${res.status}`);
      return {
        data: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get("content-type") || "application/octet-stream",
      };
    },
    async delete(k) {
      const res = await fetch(`${base}/storage/v1/object/${bucket}`, {
        method: "DELETE",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [k] }),
      });
      if (!res.ok) throw new Error(`Supabase delete failed: ${res.status}`);
    },
    publicUrl: (k) => (isPublic ? `${base}/storage/v1/object/public/${bucket}/${encodeURIComponent(k)}` : null),
  };
}
