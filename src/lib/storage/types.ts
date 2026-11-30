export interface StoredObject {
  data: Buffer;
  contentType: string;
}

/**
 * Minimal, platform-agnostic blob storage. Keys are opaque, random and
 * immutable (written once, never overwritten), so they can be cached forever.
 */
export interface StorageDriver {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  /** Direct public URL if the backend serves files itself; otherwise null and the app proxies via /api/images/[key]. */
  publicUrl(key: string): string | null;
}
