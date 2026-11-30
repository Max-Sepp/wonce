import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { StorageDriver } from "./types";

/** Stores images in the database itself. Zero config; fine since images are <35 KB. */
export function dbStorage(): StorageDriver {
  return {
    async put(key, data, contentType) {
      await db.insert(schema.images).values({ key, data, contentType });
    },
    async get(key) {
      const [row] = await db
        .select({ data: schema.images.data, contentType: schema.images.contentType })
        .from(schema.images)
        .where(eq(schema.images.key, key))
        .limit(1);
      return row ? { data: Buffer.from(row.data), contentType: row.contentType } : null;
    },
    async delete(key) {
      await db.delete(schema.images).where(eq(schema.images.key, key));
    },
    publicUrl: () => null,
  };
}
