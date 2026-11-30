"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { notifyLive } from "@/lib/live";
import { db, schema } from "@/db";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { clearTeamSession, getTeam, setTeamSession } from "@/lib/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { readUploadedImage, EXT } from "@/lib/image";
import { deleteImages, newImageKey, storage } from "@/lib/storage";
import { findActiveChallenge } from "@/lib/data";

export type FormState = { error?: string; ok?: string; redirectTo?: string } | undefined;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

function isUniqueViolation(e: unknown) {
  const msg = String((e as { message?: string; cause?: { message?: string; code?: string } })?.cause?.message ?? (e as Error)?.message ?? "");
  const code = (e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code;
  return code === "23505" || /unique/i.test(msg);
}

export async function createTeam(_: FormState, fd: FormData): Promise<FormState> {
  const name = str(fd, "name").replace(/\s+/g, " ");
  const password = str(fd, "password");
  if (name.length < 2 || name.length > 40) return { error: "Team name must be 2–40 characters." };
  if (password.length < 6 || password.length > 200) return { error: "Passphrase must be at least 6 characters." };
  if (!rateLimit(`create:${await clientIp()}`, 10, 60 * 60 * 1000))
    return { error: "Too many teams created from this network. Try later." };

  let id: number;
  try {
    const [row] = await db
      .insert(schema.teams)
      .values({ name, nameKey: name.toLowerCase(), passwordHash: await hashPassword(password) })
      .returning({ id: schema.teams.id });
    id = row.id;
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "That team name is taken. Join it instead?" };
    throw e;
  }
  await setTeamSession(id);
  return { redirectTo: "/" };
}

export async function joinTeam(_: FormState, fd: FormData): Promise<FormState> {
  const name = str(fd, "name").replace(/\s+/g, " ");
  const password = str(fd, "password");
  if (!rateLimit(`join:${await clientIp()}`, 20, 15 * 60 * 1000))
    return { error: "Too many attempts. Wait a few minutes." };
  const [team] = await db
    .select()
    .from(schema.teams)
    .where(eq(schema.teams.nameKey, name.toLowerCase()))
    .limit(1);
  if (!team || !(await verifyPassword(password, team.passwordHash)))
    return { error: "Wrong team name or passphrase." };
  await setTeamSession(team.id);
  return { redirectTo: "/" };
}

export async function leaveTeam(): Promise<FormState> {
  await clearTeamSession();
  return { redirectTo: "/join" };
}

export async function submitChallenge(_: FormState, fd: FormData): Promise<FormState> {
  const team = await getTeam();
  if (!team) return { error: "Your session expired — join your team again." };
  if (!rateLimit(`submit:${team.id}`, 30, 60 * 1000)) return { error: "Slow down a little." };

  const challengeId = Number(fd.get("challengeId"));
  if (!Number.isInteger(challengeId) || !(await findActiveChallenge(challengeId)))
    return { error: "That challenge isn't available." };

  const [existing] = await db
    .select({ id: schema.submissions.id })
    .from(schema.submissions)
    .where(and(eq(schema.submissions.teamId, team.id), eq(schema.submissions.challengeId, challengeId)))
    .limit(1);
  if (existing) return { error: "Your team already completed this challenge." };

  const img = await readUploadedImage(fd.get("image"));
  if ("error" in img) return { error: img.error };

  const key = newImageKey(EXT[img.contentType]);
  await storage().put(key, img.data, img.contentType);
  try {
    await db.insert(schema.submissions).values({ teamId: team.id, challengeId, imageKey: key });
  } catch (e) {
    await deleteImages([key]);
    if (isUniqueViolation(e)) return { error: "Your team already completed this challenge." };
    throw e;
  }
  refresh();
  notifyLive();
  return { ok: "Challenge completed!" };
}
