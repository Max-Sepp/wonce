import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageDriver } from "./types";

const TYPES: Record<string, string> = { jpg: "image/jpeg", webp: "image/webp", png: "image/png" };

/** Stores images on the local filesystem (needs a persistent disk). */
export function localStorage(dir = process.env.LOCAL_STORAGE_DIR || "./data/uploads"): StorageDriver {
  const root = path.resolve(/*turbopackIgnore: true*/ dir);
  const resolve = (key: string) => {
    const p = path.resolve(/*turbopackIgnore: true*/ root, key);
    if (!p.startsWith(root + path.sep)) throw new Error("Invalid key");
    return p;
  };
  return {
    async put(key, data) {
      await mkdir(root, { recursive: true });
      await writeFile(resolve(key), data, { flag: "wx" });
    },
    async get(key) {
      try {
        const data = await readFile(resolve(key));
        return { data, contentType: TYPES[key.split(".").pop() ?? ""] ?? "application/octet-stream" };
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
    },
    async delete(key) {
      await unlink(resolve(key)).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
    },
    publicUrl: () => null,
  };
}
