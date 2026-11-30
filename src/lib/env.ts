import "server-only";

export function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

export function sessionSecret(): string {
  const s = requiredEnv("SESSION_SECRET");
  if (s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return s;
}

/** 35 KB hard limit for uploaded images (client compresses below this). */
export const MAX_IMAGE_BYTES = 35 * 1024;
