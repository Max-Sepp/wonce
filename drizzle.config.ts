import { defineConfig } from "drizzle-kit";
import { databaseUrl, dialectFromUrl } from "./src/db/dialect";

// Load the same env files Next.js does (existing env vars win).
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
  } catch {}
}

// Picks the dialect from DATABASE_URL. Migrations are kept per dialect:
//   drizzle/sqlite   (local dev)
//   drizzle/postgres (production)
const url = databaseUrl();
const dialect = dialectFromUrl(url);

export default defineConfig(
  dialect === "postgres"
    ? {
        dialect: "postgresql",
        schema: "./src/db/schema.pg.ts",
        out: "./drizzle/postgres",
        dbCredentials: { url },
      }
    : {
        dialect: "turso", // libsql-compatible SQLite
        schema: "./src/db/schema.sqlite.ts",
        out: "./drizzle/sqlite",
        dbCredentials: { url, authToken: process.env.DATABASE_AUTH_TOKEN },
      },
);
