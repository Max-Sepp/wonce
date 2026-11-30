import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { safeEqual, sign, unsign } from "./crypto";
import { requiredEnv, sessionSecret } from "./env";

const TEAM_COOKIE = "team_session";
const ADMIN_COOKIE = "admin_session";
const TEAM_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const ADMIN_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

type TeamPayload = { t: number; exp: number };
type AdminPayload = { admin: true; exp: number };

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

// Admin tokens are signed with a key that also depends on ADMIN_PASSWORD,
// so rotating the admin password instantly invalidates every admin session.
function adminKey() {
  return `${sessionSecret()}:admin:${requiredEnv("ADMIN_PASSWORD")}`;
}
function teamKey() {
  return `${sessionSecret()}:team`;
}

// ---- Team ----

export async function setTeamSession(teamId: number) {
  const exp = Date.now() + TEAM_TTL_MS;
  (await cookies()).set(TEAM_COOKIE, sign({ t: teamId, exp } satisfies TeamPayload, teamKey()), {
    ...cookieBase,
    expires: new Date(exp),
  });
}

export async function clearTeamSession() {
  (await cookies()).delete(TEAM_COOKIE);
}

/** The logged-in team, or null. Verifies the team still exists. */
export async function getTeam() {
  await connection(); // request-time only (reads the clock + DB)
  const p = unsign<TeamPayload>((await cookies()).get(TEAM_COOKIE)?.value, teamKey());
  if (!p || typeof p.t !== "number" || p.exp < Date.now()) return null;
  const [team] = await db
    .select({ id: schema.teams.id, name: schema.teams.name })
    .from(schema.teams)
    .where(eq(schema.teams.id, p.t))
    .limit(1);
  return team ?? null;
}

// ---- Admin ----

export function checkAdminPassword(password: string): boolean {
  return safeEqual(password, requiredEnv("ADMIN_PASSWORD"));
}

export async function setAdminSession() {
  const exp = Date.now() + ADMIN_TTL_MS;
  (await cookies()).set(ADMIN_COOKIE, sign({ admin: true, exp } satisfies AdminPayload, adminKey()), {
    ...cookieBase,
    sameSite: "strict",
    path: "/",
    expires: new Date(exp),
  });
}

export async function clearAdminSession() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  await connection(); // request-time only (reads the clock)
  const p = unsign<AdminPayload>((await cookies()).get(ADMIN_COOKIE)?.value, adminKey());
  return !!p && p.admin === true && p.exp > Date.now();
}

/** Call at the top of every admin Server Action / route. */
export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}
