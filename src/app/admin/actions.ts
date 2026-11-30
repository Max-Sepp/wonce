"use server";

import { eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { notifyLive } from "@/lib/live";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import {
  checkAdminPassword,
  clearAdminSession,
  requireAdmin,
  setAdminSession,
} from "@/lib/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { deleteImages } from "@/lib/storage";
import type { FormState } from "../actions";

const { teams, challenges, submissions } = schema;

export async function adminLogin(_: FormState, fd: FormData): Promise<FormState> {
  if (!rateLimit(`admin-login:${await clientIp()}`, 5, 15 * 60 * 1000))
    return { error: "Too many attempts. Try again in 15 minutes." };
  const password = fd.get("password");
  if (typeof password !== "string" || !checkAdminPassword(password)) {
    await new Promise((r) => setTimeout(r, 500));
    return { error: "Incorrect password." };
  }
  await setAdminSession();
  redirect("/admin");
}

export async function adminLogout() {
  await clearAdminSession();
  redirect("/admin");
}

function idFrom(fd: FormData) {
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid id");
  return id;
}

// Delete child rows + images explicitly rather than relying on FK cascades,
// so stored images are cleaned up on every storage backend.
async function deleteSubmissionsWhere(where: ReturnType<typeof eq>) {
  const rows = await db.delete(submissions).where(where).returning({ imageKey: submissions.imageKey });
  await deleteImages(rows.map((r) => r.imageKey));
}

export async function deleteSubmission(fd: FormData) {
  await requireAdmin();
  await deleteSubmissionsWhere(eq(submissions.id, idFrom(fd)));
  refresh();
  notifyLive();
}

export async function deleteSubmissions(fd: FormData) {
  await requireAdmin();
  const ids = fd.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length === 0) return;
  const rows = await db.delete(submissions).where(inArray(submissions.id, ids)).returning({ imageKey: submissions.imageKey });
  await deleteImages(rows.map((r) => r.imageKey));
  refresh();
  notifyLive();
}

export async function deleteTeam(fd: FormData) {
  await requireAdmin();
  const id = idFrom(fd);
  await deleteSubmissionsWhere(eq(submissions.teamId, id));
  await db.delete(teams).where(eq(teams.id, id));
  refresh();
  notifyLive();
}

export async function deleteChallenge(fd: FormData) {
  await requireAdmin();
  const id = idFrom(fd);
  await deleteSubmissionsWhere(eq(submissions.challengeId, id));
  await db.delete(challenges).where(eq(challenges.id, id));
  refresh();
  notifyLive();
}

export async function toggleChallenge(fd: FormData) {
  await requireAdmin();
  const id = idFrom(fd);
  await db.update(challenges).set({ active: fd.get("active") === "true" }).where(eq(challenges.id, id));
  refresh();
  notifyLive();
}

export async function createChallenge(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const title = String(fd.get("title") ?? "").trim();
  const description = String(fd.get("description") ?? "").trim();
  const points = Number(fd.get("points"));
  if (!title || title.length > 120) return { error: "Title is required (max 120 chars)." };
  if (description.length > 1000) return { error: "Description too long." };
  if (!Number.isInteger(points) || points < 0 || points > 100000) return { error: "Points must be a whole number." };
  await db.insert(challenges).values({ title, description, points });
  refresh();
  notifyLive();
  return { ok: `Added “${title}”.` };
}
