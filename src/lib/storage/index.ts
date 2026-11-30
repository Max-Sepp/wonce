import "server-only";
import { randomUUID } from "node:crypto";
import { dbStorage } from "./db";
import { localStorage } from "./local";
import { supabaseStorage } from "./supabase";
import { s3Storage } from "./s3";
import type { StorageDriver } from "./types";

export type { StorageDriver } from "./types";

let driver: StorageDriver | undefined;

/** Chosen by STORAGE_DRIVER: db (default) | local | supabase | s3. */
export function storage(): StorageDriver {
  if (driver) return driver;
  const name = (process.env.STORAGE_DRIVER || "db").toLowerCase();
  switch (name) {
    case "db":
      return (driver = dbStorage());
    case "local":
      return (driver = localStorage());
    case "supabase":
      return (driver = supabaseStorage());
    case "s3":
      return (driver = s3Storage());
    default:
      throw new Error(`Unknown STORAGE_DRIVER "${name}"`);
  }
}

export const KEY_PATTERN = /^[0-9a-f-]{36}\.(jpg|webp|png)$/;

export function newImageKey(ext: string) {
  return `${randomUUID()}.${ext}`;
}

/** URL the browser should load for a stored image. */
export function imageUrl(key: string) {
  return storage().publicUrl(key) ?? `/api/images/${key}`;
}

/** Best-effort delete; storage failures shouldn't block DB cleanup. */
export async function deleteImages(keys: string[]) {
  await Promise.allSettled(keys.map((k) => storage().delete(k)));
}
