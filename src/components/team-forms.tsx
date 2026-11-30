"use client";

import { useActionState, useEffect } from "react";
import { createTeam, joinTeam, type FormState } from "@/app/actions";

function TeamForm({
  title,
  hint,
  submit,
  fn,
  autoComplete,
}: {
  title: string;
  hint: string;
  submit: string;
  fn: (s: FormState, fd: FormData) => Promise<FormState>;
  autoComplete: string;
}) {
  const [state, action, pending] = useActionState(fn, undefined);
  const redirecting = !!state?.redirectTo;

  // Full page load so the header and challenge list render with the new session.
  useEffect(() => {
    if (state?.redirectTo) window.location.assign(state.redirectTo);
  }, [state]);

  return (
    <form action={action} className="card flex flex-col gap-3 p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Team name
        <input name="name" required minLength={2} maxLength={40} className="input" autoComplete="username" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Team passphrase
        <input name="password" type="password" required minLength={6} className="input" autoComplete={autoComplete} />
      </label>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn mt-1" disabled={pending || redirecting}>
        {redirecting ? "Taking you to the challenges…" : pending ? "…" : submit}
      </button>
    </form>
  );
}

export function TeamForms() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TeamForm
        title="Create a team"
        hint="Pick a name and a passphrase (6+ characters)."
        submit="Create team"
        fn={createTeam}
        autoComplete="new-password"
      />
      <TeamForm
        title="Join a team"
        hint="Already have a team? Enter its name and passphrase."
        submit="Join team"
        fn={joinTeam}
        autoComplete="current-password"
      />
    </div>
  );
}
