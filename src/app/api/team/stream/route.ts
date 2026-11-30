import { getTeamSnapshot } from "@/lib/data";
import { liveChannel, liveResponse } from "@/lib/live";
import { getTeam } from "@/lib/session";

/** Live challenge list for the signed-in team (Server-Sent Events). */
export async function GET(request: Request) {
  const team = await getTeam();
  if (!team) return new Response("Not in a team", { status: 401 });
  const teamId = team.id;
  return liveResponse(request, liveChannel(`team:${teamId}`, () => getTeamSnapshot(teamId)));
}
