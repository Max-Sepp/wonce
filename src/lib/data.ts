import "server-only";
import { connection } from "next/server";
import { and, asc, count, desc, eq, max, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { imageUrl } from "./storage";

const { teams, challenges, submissions } = schema;

export type LeaderboardRow = {
  id: number;
  name: string;
  points: number;
  completed: number;
  lastAt: string | null;
};

export type FeedItem = {
  id: number;
  teamName: string;
  challengeTitle: string;
  points: number;
  imageUrl: string;
  createdAt: string;
};

export async function getLeaderboard(): Promise<LeaderboardRow[]> {
  await connection();
  return queryLeaderboard();
}

export async function getFeed(limit = 40): Promise<FeedItem[]> {
  await connection();
  return queryFeed(limit);
}

export type LiveSnapshot = { leaderboard: LeaderboardRow[]; feed: FeedItem[] };

/**
 * Leaderboard + feed for the live display. Safe to call outside a request
 * (the live hub refreshes it from a timer), so it skips `connection()`.
 */
export async function getLiveSnapshot(): Promise<LiveSnapshot> {
  const [leaderboard, feed] = await Promise.all([queryLeaderboard(), queryFeed()]);
  return { leaderboard, feed };
}

async function queryLeaderboard(): Promise<LeaderboardRow[]> {
  const points = sql<number>`coalesce(sum(${challenges.points}), 0)`.mapWith(Number);
  const lastAt = max(submissions.createdAt);
  const rows = await db
    .select({
      id: teams.id,
      name: teams.name,
      points,
      completed: count(submissions.id),
      lastAt,
    })
    .from(teams)
    .leftJoin(submissions, eq(submissions.teamId, teams.id))
    .leftJoin(challenges, eq(challenges.id, submissions.challengeId))
    .groupBy(teams.id, teams.name)
    // Ties go to whoever reached the score first.
    .orderBy(desc(points), asc(lastAt), asc(teams.name));
  return rows.map((r) => ({ ...r, lastAt: r.lastAt ? new Date(r.lastAt).toISOString() : null }));
}

async function queryFeed(limit = 40): Promise<FeedItem[]> {
  const rows = await db
    .select({
      id: submissions.id,
      teamName: teams.name,
      challengeTitle: challenges.title,
      points: challenges.points,
      imageKey: submissions.imageKey,
      createdAt: submissions.createdAt,
    })
    .from(submissions)
    .innerJoin(teams, eq(teams.id, submissions.teamId))
    .innerJoin(challenges, eq(challenges.id, submissions.challengeId))
    .orderBy(desc(submissions.createdAt), desc(submissions.id))
    .limit(limit);
  return rows.map(({ imageKey, createdAt, ...r }) => ({
    ...r,
    imageUrl: imageUrl(imageKey),
    createdAt: new Date(createdAt).toISOString(),
  }));
}

export async function getChallengesForTeam(teamId: number) {
  await connection();
  return queryChallengesForTeam(teamId);
}

export type TeamChallenge = Awaited<ReturnType<typeof queryChallengesForTeam>>[number];
export type TeamSnapshot = { challenges: TeamChallenge[] } | { gone: true };

/** A team's challenge list for its live stream; `gone` if the team was deleted. Request-free like getLiveSnapshot. */
export async function getTeamSnapshot(teamId: number): Promise<TeamSnapshot> {
  const [team] = await db.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!team) return { gone: true };
  return { challenges: await queryChallengesForTeam(teamId) };
}

async function queryChallengesForTeam(teamId: number) {
  const [list, done] = await Promise.all([
    db
      .select()
      .from(challenges)
      .where(eq(challenges.active, true))
      .orderBy(asc(challenges.points), asc(challenges.id)),
    db
      .select({ challengeId: submissions.challengeId, imageKey: submissions.imageKey })
      .from(submissions)
      .where(eq(submissions.teamId, teamId)),
  ]);
  const doneMap = new Map(done.map((d) => [d.challengeId, imageUrl(d.imageKey)]));
  return list.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    points: c.points,
    completedImage: doneMap.get(c.id) ?? null,
  }));
}

export async function getAdminData() {
  await connection();
  const [challengeRows, teamRows, submissionRows] = await Promise.all([
    db.select().from(challenges).orderBy(asc(challenges.id)),
    getLeaderboard(),
    db
      .select({
        id: submissions.id,
        teamName: teams.name,
        challengeTitle: challenges.title,
        points: challenges.points,
        imageKey: submissions.imageKey,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .innerJoin(teams, eq(teams.id, submissions.teamId))
      .innerJoin(challenges, eq(challenges.id, submissions.challengeId))
      .orderBy(desc(submissions.createdAt))
      .limit(500),
  ]);
  return {
    challenges: challengeRows.map((c) => ({ ...c, createdAt: new Date(c.createdAt).toISOString() })),
    teams: teamRows,
    submissions: submissionRows.map(({ imageKey, createdAt, ...s }) => ({
      ...s,
      imageUrl: imageUrl(imageKey),
      createdAt: new Date(createdAt).toISOString(),
    })),
  };
}

export async function findActiveChallenge(id: number) {
  const [c] = await db
    .select({ id: challenges.id })
    .from(challenges)
    .where(and(eq(challenges.id, id), eq(challenges.active, true)))
    .limit(1);
  return c ?? null;
}
