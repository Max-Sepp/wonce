// Postgres schema (production). Keep in sync with schema.sqlite.ts —
// both files must declare the same tables, columns and JS types.
import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  timestamp,
  customType,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

const createdAt = () =>
  timestamp("created_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow();

export const teams = pgTable(
  "teams",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("teams_name_key_idx").on(t.nameKey)],
);

export const challenges = pgTable("challenges", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  points: integer("points").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const submissions = pgTable(
  "submissions",
  {
    id: serial("id").primaryKey(),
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

export const images = pgTable("images", {
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});
