import "server-only";
import { MAX_IMAGE_BYTES } from "./env";

/** Sniffs the real image type from magic bytes; never trust the client's MIME. */
export function detectImageType(buf: Buffer): "image/jpeg" | "image/webp" | "image/png" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  return null;
}

export const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/png": "png",
};

export async function readUploadedImage(file: FormDataEntryValue | null) {
  if (!(file instanceof File)) return { error: "No image uploaded." } as const;
  if (file.size === 0) return { error: "Image is empty." } as const;
  if (file.size > MAX_IMAGE_BYTES) return { error: "Image must be under 35 KB." } as const;
  const data = Buffer.from(await file.arrayBuffer());
  if (data.length > MAX_IMAGE_BYTES) return { error: "Image must be under 35 KB." } as const;
  const contentType = detectImageType(data);
  if (!contentType) return { error: "Only JPEG, WebP or PNG images are allowed." } as const;
  return { data, contentType } as const;
}
