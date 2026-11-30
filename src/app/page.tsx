import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getTeam } from "@/lib/session";
import { getChallengesForTeam } from "@/lib/data";
import { TeamChallenges } from "@/components/team-challenges";

async function Challenges() {
  const team = await getTeam();
  if (!team) redirect("/join");
  const list = await getChallengesForTeam(team.id);
  return <TeamChallenges initial={list} />;
}

export default function Home() {
  return (
    <Suspense fallback={<p className="text-muted">Loading challenges…</p>}>
      <Challenges />
    </Suspense>
  );
}
