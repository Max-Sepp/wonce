import { inArray } from "drizzle-orm";
import { db, schema } from "../src/db";

export const CHALLENGES: { title: string; description: string; points: number }[] = [
  { title: "Team chalk-up", description: "Whole team with chalky hands raised in front of the wall.", points: 5 },
  { title: "First ascent", description: "Top out (or match the top hold of) any problem.", points: 10 },
  { title: "Rainbow wall", description: "Each team member on a problem of a different hold colour.", points: 10 },
  { title: "Feet off the ground", description: "Every team member hanging on the wall at the same time.", points: 15 },
  { title: "Dead hang", description: "Hang from the top bar or a jug for 30 seconds. Photo mid-hang.", points: 15 },
  { title: "Flag it", description: "Catch someone mid-flag (one leg flagged out for balance).", points: 15 },
  { title: "Heel hook hero", description: "A clear photo of a heel hook in action.", points: 20 },
  { title: "Overhang", description: "Climb a problem on the steepest overhang in the gym.", points: 20 },
  { title: "Dyno", description: "Snap a climber airborne during a dynamic move.", points: 25 },
  { title: "Belay buddies", description: "One roped climb with a teammate belaying (supervised, certified belayers only).", points: 25 },
  { title: "Graded up", description: "Send a problem one grade harder than your usual.", points: 30 },
  { title: "Route setter's pick", description: "Photo with a route setter or staff member in front of their latest set.", points: 30 },
];

/** Inserts any missing climbing challenges; returns all of them with ids. */
export async function seedChallenges() {
  const titles = CHALLENGES.map((c) => c.title);
  const existing = await db
    .select({ title: schema.challenges.title })
    .from(schema.challenges)
    .where(inArray(schema.challenges.title, titles));
  const have = new Set(existing.map((e) => e.title));
  const toInsert = CHALLENGES.filter((c) => !have.has(c.title));
  if (toInsert.length) await db.insert(schema.challenges).values(toInsert);

  const rows = await db
    .select({ id: schema.challenges.id, title: schema.challenges.title, points: schema.challenges.points })
    .from(schema.challenges)
    .where(inArray(schema.challenges.title, titles));
  return { inserted: toInsert.length, skipped: have.size, rows };
}
