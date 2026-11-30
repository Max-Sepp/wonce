// SQLite schema (local development). Keep in sync with schema.pg.ts —
// both files must declare the same tables, columns and JS types.
import { sql } from "drizzle-orm";
import {
  sqliteTable,
  integer,
  text,
  blob,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

export const teams = sqliteTable(
  "teams",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(), // lowercased name for case-insensitive uniqueness
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("teams_name_key_idx").on(t.nameKey)],
);

export const challenges = sqliteTable("challenges", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  points: integer("points").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

export const submissions = sqliteTable(
  "submissions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    challengeId: integer("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    imageKey: text("image_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("submissions_team_challenge_idx").on(t.teamId, t.challengeId),
    index("submissions_created_at_idx").on(t.createdAt),
  ],
);

// Only used when STORAGE_DRIVER=db.
export const images = sqliteTable("images", {
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  data: blob("data", { mode: "buffer" }).notNull(),
  createdAt: createdAt(),
});
