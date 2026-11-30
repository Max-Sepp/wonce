import { getLiveSnapshot } from "@/lib/data";
import { liveChannel, liveResponse } from "@/lib/live";

/** Live leaderboard + feed (Server-Sent Events). */
export async function GET(request: Request) {
  return liveResponse(request, liveChannel("board", getLiveSnapshot));
}
