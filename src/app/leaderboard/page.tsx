import { Suspense } from "react";
import { getFeed, getLeaderboard } from "@/lib/data";
import { LiveBoard } from "@/components/live-board";

async function Board() {
  const [leaderboard, feed] = await Promise.all([getLeaderboard(), getFeed()]);
  return <LiveBoard initial={{ leaderboard, feed }} />;
}

export default function LeaderboardPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading leaderboard…</p>}>
      <Board />
    </Suspense>
  );
}
