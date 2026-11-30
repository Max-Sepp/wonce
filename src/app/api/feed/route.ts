import { getFeed, getLeaderboard } from "@/lib/data";

export async function GET() {
  const [leaderboard, feed] = await Promise.all([getLeaderboard(), getFeed()]);
  return Response.json(
    { leaderboard, feed },
    { headers: { "Cache-Control": "no-store" } },
  );
}
