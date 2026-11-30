"use client";

import { leaveTeam } from "@/app/actions";

export function LeaveTeamButton() {
  return (
    <button
      className="text-xs text-muted underline-offset-2 hover:underline"
      onClick={async () => {
        const res = await leaveTeam();
        window.location.assign(res?.redirectTo ?? "/join");
      }}
    >
      Leave
    </button>
  );
}
