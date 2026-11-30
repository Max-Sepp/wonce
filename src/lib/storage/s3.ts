import { AwsClient } from "aws4fetch";
import { requiredEnv } from "../env";
import type { StorageDriver } from "./types";

/**
 * Any S3-compatible store: AWS S3, Cloudflare R2, MinIO, Backblaze B2, or
 * Supabase's S3 endpoint (https://<ref>.supabase.co/storage/v1/s3).
 * Uses path-style URLs: <S3_ENDPOINT>/<bucket>/<key>.
 */
export function s3Storage(): StorageDriver {
  const endpoint = requiredEnv("S3_ENDPOINT").replace(/\/$/, "");
  const bucket = requiredEnv("S3_BUCKET");
  const publicBase = process.env.S3_PUBLIC_BASE_URL?.replace(/\/$/, "");
  const client = new AwsClient({
    accessKeyId: requiredEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnv("S3_SECRET_ACCESS_KEY"),
    region: process.env.S3_REGION || "auto",
    service: "s3",
  });
  const url = (k: string) => `${endpoint}/${bucket}/${encodeURIComponent(k)}`;

  return {
    async put(k, data, contentType) {
      const res = await client.fetch(url(k), {
        method: "PUT",
        headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=31536000, immutable" },
        body: new Uint8Array(data),
      });
      if (!res.ok) throw new Error(`S3 upload failed: ${res.status} ${await res.text()}`);
    },
    async get(k) {
      const res = await client.fetch(url(k), { cache: "no-store" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`S3 download failed: ${res.status}`);
      return {
        data: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get("content-type") || "application/octet-stream",
      };
    },
    async delete(k) {
      const res = await client.fetch(url(k), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`S3 delete failed: ${res.status}`);
    },
    publicUrl: (k) => (publicBase ? `${publicBase}/${encodeURIComponent(k)}` : null),
  };
}
