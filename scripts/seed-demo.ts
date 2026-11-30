/**
 * Demo data so the leaderboard looks alive: the climbing challenges plus a set
 * of teams with completions spread over the last few hours, each with a small
 * generated placeholder image stored via the configured STORAGE_DRIVER.
 *
 *   npm run db:seed:demo              # add demo teams (skips ones that exist)
 *   npm run db:seed:demo -- --reset   # remove demo teams, their submissions and images
 *
 * Demo teams all use the passphrase below, so you can log in as one.
 */
import "./env";
import { deflateSync } from "node:zlib";
import { eq, inArray } from "drizzle-orm";
import { db, dialect, schema } from "../src/db";
import { hashPassword } from "../src/lib/crypto";
import { deleteImages, newImageKey, storage } from "../src/lib/storage";
import { seedChallenges } from "./challenges";

export const DEMO_PASSPHRASE = "demo-climb";

// [name, number of challenges completed, base colour]
const TEAMS: [string, number, [number, number, number]][] = [
  ["Crimp Lords", 10, [232, 89, 12]],
  ["Sloper Sloths", 9, [47, 158, 68]],
  ["The Jug Huggers", 8, [25, 113, 194]],
  ["Chalk & Awe", 7, [174, 62, 201]],
  ["Gravity Defiers", 5, [240, 140, 0]],
  ["Beta Breakers", 4, [12, 166, 120]],
  ["Pinch Me", 3, [224, 49, 49]],
  ["Dyno-mite", 1, [73, 80, 87]],
];

const { teams, submissions } = schema;

// Deterministic PRNG so demo data is the same every run.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Minimal PNG encoder for placeholder images (well under 35 KB) ----
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** A "climbing wall": coloured background with scattered round holds. */
function placeholderPng(color: [number, number, number], seed: number, w = 320, h = 240): Buffer {
  const rand = rng(seed);
  const holds = Array.from({ length: 14 }, () => ({
    x: rand() * w,
    y: rand() * h,
    r: 6 + rand() * 12,
    c: [Math.floor(rand() * 255), Math.floor(rand() * 255), Math.floor(rand() * 255)] as const,
  }));
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0; // filter: none
    const shade = 0.75 + 0.35 * (1 - y / h);
    for (let x = 0; x < w; x++) {
      let px: readonly number[] = color.map((v) => Math.min(255, Math.round(v * shade)));
      for (const hd of holds) {
        if ((x - hd.x) ** 2 + (y - hd.y) ** 2 < hd.r ** 2) px = hd.c;
      }
      raw[row + 1 + x * 3] = px[0];
      raw[row + 2 + x * 3] = px[1];
      raw[row + 3 + x * 3] = px[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function reset() {
  const names = TEAMS.map(([n]) => n.toLowerCase());
  const demo = await db.select({ id: teams.id }).from(teams).where(inArray(teams.nameKey, names));
  const ids = demo.map((t) => t.id);
  if (!ids.length) return console.log(`[${dialect}] no demo teams to remove.`);
  const removed = await db
    .delete(submissions)
    .where(inArray(submissions.teamId, ids))
    .returning({ imageKey: submissions.imageKey });
  await deleteImages(removed.map((r) => r.imageKey));
  await db.delete(teams).where(inArray(teams.id, ids));
  console.log(`[${dialect}] removed ${ids.length} demo team(s) and ${removed.length} submission(s).`);
}

async function seed() {
  const { rows: challenges } = await seedChallenges();
  const passwordHash = await hashPassword(DEMO_PASSPHRASE);
  const rand = rng(42);
  const now = Date.now();
  const WINDOW_MS = 3 * 60 * 60 * 1000; // completions spread over the last 3 hours
  let created = 0;
  let subs = 0;

  for (const [ti, [name, count, color]] of TEAMS.entries()) {
    const [exists] = await db.select({ id: teams.id }).from(teams).where(eq(teams.nameKey, name.toLowerCase())).limit(1);
    if (exists) continue;

    const [team] = await db
      .insert(teams)
      .values({ name, nameKey: name.toLowerCase(), passwordHash, createdAt: new Date(now - WINDOW_MS - 10 * 60_000) })
      .returning({ id: teams.id });
    created++;

    // Pick `count` distinct challenges, biased toward cheaper ones first.
    const picked = [...challenges]
      .map((c) => ({ c, k: rand() + c.points / 40 }))
      .sort((a, b) => a.k - b.k)
      .slice(0, Math.min(count, challenges.length))
      .map((x) => x.c);

    for (const [ci, c] of picked.entries()) {
      const key = newImageKey("png");
      await storage().put(key, placeholderPng(color, ti * 100 + ci), "image/png");
      const createdAt = new Date(now - Math.floor(rand() * WINDOW_MS));
      await db.insert(submissions).values({ teamId: team.id, challengeId: c.id, imageKey: key, createdAt });
      subs++;
    }
  }

  console.log(
    `[${dialect}] created ${created} demo team(s) with ${subs} submission(s)` +
      (created < TEAMS.length ? `, skipped ${TEAMS.length - created} existing` : "") +
      `.\nDemo team passphrase: ${DEMO_PASSPHRASE}`,
  );
}

(process.argv.includes("--reset") ? reset() : seed())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
