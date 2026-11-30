"use client";

import { useActionState } from "react";
import { adminLogin } from "@/app/admin/actions";

export function AdminLogin() {
  const [state, action, pending] = useActionState(adminLogin, undefined);
  return (
    <form action={action} className="card mx-auto mt-10 flex max-w-sm flex-col gap-3 p-6">
      <h1 className="text-xl font-bold">Admin sign in</h1>
      <input
        name="password"
        type="password"
        required
        autoFocus
        autoComplete="current-password"
        placeholder="Admin password"
        className="input"
      />
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Checking…" : "Sign in"}</button>
    </form>
  );
}
