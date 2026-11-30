export type Dialect = "sqlite" | "postgres";

/** postgres:// or postgresql:// → Postgres; anything else (file:, libsql:) → SQLite. */
export function dialectFromUrl(url: string): Dialect {
  return /^postgres(ql)?:\/\//i.test(url) ? "postgres" : "sqlite";
}

export function databaseUrl(): string {
  return process.env.DATABASE_URL || "file:./data/local.db";
}
