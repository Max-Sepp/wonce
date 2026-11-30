"use client";

import { useEffect, useRef, useState } from "react";
import type { FeedItem, LeaderboardRow } from "@/lib/data";
import { timeAgo } from "@/lib/format";

type Data = { leaderboard: LeaderboardRow[]; feed: FeedItem[] };

const POLL_MS = 5000;
const MEDALS = ["🥇", "🥈", "🥉"];

export function LiveBoard({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const seen = useRef(new Set(initial.feed.map((f) => f.id)));

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/feed", { cache: "no-store" });
          if (res.ok) {
            const next: Data = await res.json();
            const newIds = next.feed.filter((f) => !seen.current.has(f.id)).map((f) => f.id);
            newIds.forEach((id) => seen.current.add(id));
            if (newIds.length) setFresh(new Set(newIds));
            setData(next);
          }
        } catch {
          /* offline: try again next tick */
        }
        setNow(Date.now());
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const leader = data.leaderboard[0];
  const hasLeader = leader && leader.points > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Leaderboard</h1>
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-good" /> Live
          </span>
        </div>

        {hasLeader && (
          <div className="card mb-4 border-accent/50 bg-accent/10 p-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-accent">In the lead</div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <div className="truncate text-2xl font-bold">{leader.name}</div>
              <div className="shrink-0 text-3xl font-black tabular-nums text-accent">{leader.points}</div>
            </div>
            <div className="text-sm text-muted">{leader.completed} {leader.completed === 1 ? "challenge" : "challenges"} completed</div>
          </div>
        )}

        {data.leaderboard.length === 0 ? (
          <p className="card p-6 text-center text-muted">No teams yet.</p>
        ) : (
          <ol className="card divide-y divide-border">
            {data.leaderboard.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <span className="w-7 text-center text-sm font-bold tabular-nums text-muted">
                  {t.points > 0 && MEDALS[i] ? MEDALS[i] : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                <span className="text-xs text-muted">{t.completed} done</span>
                <span className="w-16 text-right font-bold tabular-nums">{t.points}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Latest completions</h2>
        {data.feed.length === 0 ? (
          <p className="card p-6 text-center text-muted">Nothing completed yet. Who&apos;ll be first?</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.feed.map((f) => (
              <li
                key={f.id}
                className={`card flex gap-3 overflow-hidden p-2 transition-colors duration-1000 ${
                  fresh.has(f.id) ? "border-accent bg-accent/10" : ""
                }`}
              >
                <a href={f.imageUrl} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.imageUrl} alt={`${f.teamName}: ${f.challengeTitle}`} loading="lazy" className="h-20 w-20 rounded-lg object-cover sm:h-24 sm:w-24" />
                </a>
                <div className="min-w-0 flex-1 py-1">
                  <div className="truncate text-sm">
                    <span className="font-semibold">{f.teamName}</span> completed
                  </div>
                  <div className="truncate font-medium">{f.challengeTitle}</div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                    <span className="font-bold text-accent">+{f.points}</span>
                    <span suppressHydrationWarning>{timeAgo(f.createdAt, now)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
