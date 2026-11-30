// Import this first in scripts: loads the same env files as Next.js
// (existing env vars win) before the db module reads DATABASE_URL.
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
  } catch {}
}
