import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getTeam } from "@/lib/session";
import { getChallengesForTeam } from "@/lib/data";
import { ChallengeCard } from "@/components/challenge-card";

async function Challenges() {
  const team = await getTeam();
  if (!team) redirect("/join");
  const list = await getChallengesForTeam(team.id);
  const done = list.filter((c) => c.completedImage).length;
  const earned = list.filter((c) => c.completedImage).reduce((s, c) => s + c.points, 0);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Challenges</h1>
          <p className="text-sm text-muted">
            Snap a photo proving you did it. Photos are compressed on your device before upload.
          </p>
        </div>
        <div className="text-right text-sm">
          <div className="text-2xl font-bold text-accent">{earned} pts</div>
          <div className="text-muted">{done}/{list.length} completed</div>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="card p-6 text-center text-muted">No challenges yet — check back soon.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((c) => (
            <ChallengeCard key={c.id} challenge={c} />
          ))}
        </div>
      )}
    </>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<p className="text-muted">Loading challenges…</p>}>
      <Challenges />
    </Suspense>
  );
}
