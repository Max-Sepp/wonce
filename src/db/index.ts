import "server-only";
import { drizzle as drizzleLibsql } from "drizzle-orm/libsql";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { createClient } from "@libsql/client";
import postgres from "postgres";
import * as sqliteSchema from "./schema.sqlite";
import * as pgSchema from "./schema.pg";
import { databaseUrl, dialectFromUrl } from "./dialect";

/**
 * One `db` + `schema` for the whole app, backed by SQLite locally and
 * Postgres in production depending on DATABASE_URL.
 *
 * Both schema files declare identical tables, so app code is typed against the
 * SQLite variant and only uses query-builder features both dialects share
 * (select/insert/update/delete, joins, returning, onConflictDoNothing,
 * aggregates). Don't use dialect-specific APIs outside this folder.
 */
type DB = ReturnType<typeof drizzleLibsql<typeof sqliteSchema>>;

const url = databaseUrl();
export const dialect = dialectFromUrl(url);

const globalForDb = globalThis as unknown as { __db?: DB };

function create(): DB {
  if (dialect === "postgres") {
    const client = postgres(url, { max: Number(process.env.DATABASE_POOL_SIZE || 5) });
    return drizzlePg(client, { schema: pgSchema }) as unknown as DB;
  }
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  // Foreign keys are off by default in SQLite; cascades depend on them.
  void client.execute("PRAGMA foreign_keys = ON");
  return drizzleLibsql(client, { schema: sqliteSchema });
}

export const db: DB = globalForDb.__db ?? (globalForDb.__db = create());

export const schema = (dialect === "postgres"
  ? pgSchema
  : sqliteSchema) as unknown as typeof sqliteSchema;
