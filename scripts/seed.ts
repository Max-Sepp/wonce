/**
 * Seeds simple climbing challenges. Safe to run repeatedly: challenges whose
 * title already exists are skipped.
 *
 *   npm run db:seed
 *
 * Works against whichever database DATABASE_URL points at (SQLite or Postgres).
 */
import "./env";
import { dialect } from "../src/db";
import { seedChallenges } from "./challenges";

seedChallenges()
  .then(({ inserted, skipped }) => {
    console.log(`[${dialect}] seeded ${inserted} climbing challenge(s), skipped ${skipped} already present.`);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
