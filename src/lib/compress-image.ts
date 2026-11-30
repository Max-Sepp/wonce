/**
 * Client-side image compression to a hard byte budget.
 *
 * Strategy: decode (respecting EXIF orientation) → draw onto a canvas at most
 * MAX_DIM px on the long edge → binary-search the encoder quality to the
 * largest file that fits → if even the lowest quality is too big, shrink the
 * dimensions by 20% and try again. Prefers WebP, falls back to JPEG.
 */
export const TARGET_BYTES = 35 * 1024 - 512; // a little headroom under the 35 KB server limit

const MAX_DIM = 1280;
const MIN_DIM = 160;
const MIN_Q = 0.3;
const MAX_Q = 0.9;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Fallback (e.g. older Safari / formats createImageBitmap can't decode).
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, q: number) {
  return new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
}

let webpSupported: boolean | undefined;
async function pickType(): Promise<string> {
  if (webpSupported === undefined) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const b = await toBlob(c, "image/webp", 0.8);
    webpSupported = b?.type === "image/webp";
  }
  return webpSupported ? "image/webp" : "image/jpeg";
}

export async function compressImage(file: File, maxBytes = TARGET_BYTES): Promise<File> {
  const src = await decode(file);
  const w0 = "naturalWidth" in src ? src.naturalWidth : src.width;
  const h0 = "naturalHeight" in src ? src.naturalHeight : src.height;
  if (!w0 || !h0) throw new Error("Could not read that image.");

  const type = await pickType();
  const ext = type === "image/webp" ? "webp" : "jpg";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  let scale = Math.min(1, MAX_DIM / Math.max(w0, h0));
  try {
    while (true) {
      const w = Math.max(1, Math.round(w0 * scale));
      const h = Math.max(1, Math.round(h0 * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = "#fff"; // flatten transparency (JPEG has no alpha)
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src, 0, 0, w, h);

      let best: Blob | null = null;
      let lo = MIN_Q;
      let hi = MAX_Q;
      for (let i = 0; i < 6; i++) {
        const q = (lo + hi) / 2;
        const b = await toBlob(canvas, type, q);
        if (!b) break;
        if (b.size <= maxBytes) {
          best = b;
          lo = q;
        } else {
          hi = q;
        }
      }
      if (!best) {
        const b = await toBlob(canvas, type, MIN_Q);
        if (b && b.size <= maxBytes) best = b;
      }
      if (best) {
        const base = file.name.replace(/\.[^.]+$/, "") || "photo";
        return new File([best], `${base}.${ext}`, { type });
      }
      if (Math.max(w, h) <= MIN_DIM) throw new Error("Couldn't compress this image enough.");
      scale *= 0.8;
    }
  } finally {
    if ("close" in src) src.close();
  }
}
