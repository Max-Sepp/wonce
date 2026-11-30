"use client";

import { useActionState, useState } from "react";
import {
  adminLogout,
  createChallenge,
  deleteChallenge,
  deleteSubmission,
  deleteSubmissions,
  deleteTeam,
  toggleChallenge,
} from "@/app/admin/actions";
import type { getAdminData } from "@/lib/data";
import { timeAgo } from "@/lib/format";

type Data = Awaited<ReturnType<typeof getAdminData>>;
type Tab = "submissions" | "teams" | "challenges";

function confirmSubmit(message: string) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    if (!window.confirm(message)) e.preventDefault();
  };
}

export function AdminDashboard({ data }: { data: Data }) {
  const [tab, setTab] = useState<Tab>("submissions");
  const counts = { submissions: data.submissions.length, teams: data.teams.length, challenges: data.challenges.length };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Admin</h1>
        <form action={adminLogout}>
          <button className="btn-ghost">Sign out</button>
        </form>
      </div>
      <div className="mb-4 flex gap-1 border-b border-border">
        {(Object.keys(counts) as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm capitalize ${
              tab === t ? "border-accent font-semibold" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {t} <span className="text-muted">({counts[t]})</span>
          </button>
        ))}
      </div>
      {tab === "submissions" && <Submissions rows={data.submissions} />}
      {tab === "teams" && <Teams rows={data.teams} />}
      {tab === "challenges" && <Challenges rows={data.challenges} />}
    </div>
  );
}

function Submissions({ rows }: { rows: Data["submissions"] }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState("");
  const q = filter.toLowerCase();
  const visible = rows.filter(
    (r) => !q || r.teamName.toLowerCase().includes(q) || r.challengeTitle.toLowerCase().includes(q),
  );
  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          className="input max-w-xs"
          placeholder="Filter by team or challenge"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {selected.size > 0 && (
          <form
            action={async (fd) => {
              await deleteSubmissions(fd);
              setSelected(new Set());
            }}
            onSubmit={confirmSubmit(`Delete ${selected.size} submission(s)? Points will be removed.`)}
          >
            {[...selected].map((id) => (
              <input key={id} type="hidden" name="ids" value={id} />
            ))}
            <button className="btn-danger">Delete {selected.size} selected</button>
          </form>
        )}
      </div>
      {visible.length === 0 ? (
        <p className="text-muted">No submissions.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((s) => (
            <li key={s.id} className={`card overflow-hidden ${selected.has(s.id) ? "border-danger" : ""}`}>
              <a href={s.imageUrl} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.imageUrl} alt="" loading="lazy" className="aspect-video w-full object-cover" />
              </a>
              <div className="flex items-start gap-2 p-3">
                <input
                  type="checkbox"
                  className="mt-1 accent-[var(--danger)]"
                  checked={selected.has(s.id)}
                  onChange={() => toggle(s.id)}
                  aria-label="Select"
                />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="truncate font-semibold">{s.teamName}</div>
                  <div className="truncate">{s.challengeTitle}</div>
                  <div className="text-xs text-muted">
                    +{s.points} · {timeAgo(s.createdAt)}
                  </div>
                </div>
                <form action={deleteSubmission} onSubmit={confirmSubmit(`Delete ${s.teamName}'s "${s.challengeTitle}"?`)}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="btn-danger">Delete</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Teams({ rows }: { rows: Data["teams"] }) {
  if (rows.length === 0) return <p className="text-muted">No teams.</p>;
  return (
    <ul className="card divide-y divide-border">
      {rows.map((t) => (
        <li key={t.id} className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
          <span className="text-sm text-muted">{t.completed} done</span>
          <span className="w-14 text-right font-bold tabular-nums">{t.points}</span>
          <form
            action={deleteTeam}
            onSubmit={confirmSubmit(`Delete team "${t.name}" and all of its submissions? This can't be undone.`)}
          >
            <input type="hidden" name="id" value={t.id} />
            <button className="btn-danger">Delete</button>
          </form>
        </li>
      ))}
    </ul>
  );
}

function Challenges({ rows }: { rows: Data["challenges"] }) {
  const [state, action, pending] = useActionState(createChallenge, undefined);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <ul className="card divide-y divide-border self-start">
        {rows.length === 0 && <li className="p-4 text-muted">No challenges yet — add one.</li>}
        {rows.map((c) => (
          <li key={c.id} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className={`font-medium ${c.active ? "" : "text-muted line-through"}`}>{c.title}</div>
              {c.description && <div className="line-clamp-2 text-sm text-muted">{c.description}</div>}
            </div>
            <span className="w-14 text-right font-bold tabular-nums">{c.points}</span>
            <form action={toggleChallenge}>
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="active" value={String(!c.active)} />
              <button className="btn-ghost !px-2 !py-1 text-xs">{c.active ? "Hide" : "Show"}</button>
            </form>
            <form
              action={deleteChallenge}
              onSubmit={confirmSubmit(`Delete "${c.title}" and every submission for it?`)}
            >
              <input type="hidden" name="id" value={c.id} />
              <button className="btn-danger">Delete</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={action} className="card flex flex-col gap-3 self-start p-4">
        <h2 className="font-semibold">New challenge</h2>
        <input name="title" required maxLength={120} placeholder="Title" className="input" />
        <textarea name="description" maxLength={1000} rows={3} placeholder="Description (optional)" className="input" />
        <input name="points" type="number" min={0} max={100000} required placeholder="Points" className="input" />
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        {state?.ok && <p className="text-sm text-good">{state.ok}</p>}
        <button className="btn" disabled={pending}>{pending ? "Adding…" : "Add challenge"}</button>
      </form>
    </div>
  );
}
