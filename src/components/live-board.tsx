"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FeedItem, LeaderboardRow } from "@/lib/data";
import { timeAgo } from "@/lib/format";
import { Confetti, CountUp, LiveBadge, prefersReducedMotion, useLiveStream } from "./live";

type Data = { leaderboard: LeaderboardRow[]; feed: FeedItem[] };
/** Per-team animation state for the latest update. `key` restarts CSS animations. */
type Bump = { gained: number; climbed: number; key: number };

const MEDALS = ["🥇", "🥈", "🥉"];
const EFFECT_MS = 2600;

export function LiveBoard({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [freshFeed, setFreshFeed] = useState<Set<number>>(new Set());
  const [bumps, setBumps] = useState<Map<number, Bump>>(new Map());
  const [newLeaderKey, setNewLeaderKey] = useState(0);

  const dataRef = useRef(initial);
  const seenFeed = useRef(new Set(initial.feed.map((f) => f.id)));
  const effectKey = useRef(0);
  const clearTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // ── Live stream (SSE) ────────────────────────────────────────────────────
  function apply(next: Data) {
    const prev = dataRef.current;
    dataRef.current = next;
    const key = ++effectKey.current;

    const newFeed = next.feed.filter((f) => !seenFeed.current.has(f.id)).map((f) => f.id);
    newFeed.forEach((id) => seenFeed.current.add(id));

    const prevRank = new Map(prev.leaderboard.map((t, i) => [t.id, i]));
    const prevPoints = new Map(prev.leaderboard.map((t) => [t.id, t.points]));
    const nextBumps = new Map<number, Bump>();
    next.leaderboard.forEach((t, i) => {
      const gained = t.points - (prevPoints.get(t.id) ?? t.points);
      const was = prevRank.get(t.id);
      const climbed = was === undefined ? 0 : was - i;
      if (gained > 0 || climbed > 0) nextBumps.set(t.id, { gained, climbed, key });
    });

    const oldLeader = prev.leaderboard[0];
    const newLeader = next.leaderboard[0];
    const leaderChanged =
      newLeader && newLeader.points > 0 && oldLeader?.id !== newLeader.id && prev.leaderboard.length > 0;

    setData(next);
    setNow(Date.now());
    if (newFeed.length) setFreshFeed(new Set(newFeed));
    if (nextBumps.size) setBumps(nextBumps);
    if (leaderChanged) setNewLeaderKey(key);

    clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => {
      setFreshFeed(new Set());
      setBumps(new Map());
      setNewLeaderKey(0);
    }, EFFECT_MS + 400);
  }

  const status = useLiveStream<Data>("/api/feed/stream", apply);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearInterval(clock);
      clearTimeout(clearTimer.current);
    };
  }, []);

  // ── FLIP: slide leaderboard rows to their new positions ──────────────────
  const rowEls = useRef(new Map<number, HTMLLIElement>());
  const lastTops = useRef(new Map<number, number>());
  useLayoutEffect(() => {
    const reduce = prefersReducedMotion();
    const tops = new Map<number, number>();
    rowEls.current.forEach((el, id) => {
      const top = el.offsetTop;
      tops.set(id, top);
      const before = lastTops.current.get(id);
      if (!reduce && before !== undefined && before !== top) {
        const climbing = before > top;
        el.animate(
          [
            { transform: `translateY(${before - top}px) scale(${climbing ? 1.04 : 1})`, zIndex: climbing ? 2 : 1 },
            { transform: `translateY(${(before - top) * 0.4}px) scale(${climbing ? 1.06 : 1})`, zIndex: climbing ? 2 : 1, offset: 0.4 },
            { transform: "none", zIndex: climbing ? 2 : 1 },
          ],
          { duration: 900, easing: "cubic-bezier(.34,1.56,.64,1)" },
        );
      }
    });
    lastTops.current = tops;
  }, [data.leaderboard]);

  const leader = data.leaderboard[0];
  const hasLeader = leader && leader.points > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Leaderboard</h1>
          <LiveBadge status={status} />
        </div>

        {hasLeader && (
          <div
            key={newLeaderKey || "leader"}
            className={`card relative mb-4 overflow-hidden border-accent/50 bg-accent/10 p-5 ${newLeaderKey ? "anim-new-leader" : ""}`}
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-accent">
              {newLeaderKey ? <span className="anim-pop inline-block">👑 New leader!</span> : "In the lead"}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <div className="truncate text-2xl font-bold">{leader.name}</div>
              <div className="shrink-0 text-3xl font-black tabular-nums text-accent">
                <CountUp value={leader.points} />
              </div>
            </div>
            <div className="text-sm text-muted">
              {leader.completed} {leader.completed === 1 ? "challenge" : "challenges"} completed
            </div>
            {newLeaderKey > 0 && <Confetti seed={newLeaderKey} count={14} />}
          </div>
        )}

        {data.leaderboard.length === 0 ? (
          <p className="card p-6 text-center text-muted">No teams yet.</p>
        ) : (
          <ol className="card relative divide-y divide-border">
            {data.leaderboard.map((t, i) => {
              const bump = bumps.get(t.id);
              return (
                <li
                  key={t.id}
                  ref={(el) => {
                    if (el) rowEls.current.set(t.id, el);
                    else rowEls.current.delete(t.id);
                  }}
                  className="relative flex items-center gap-3 bg-card px-4 py-3 first:rounded-t-[inherit] last:rounded-b-[inherit]"
                >
                  {bump && <span key={bump.key} className={`anim-row-flash ${bump.climbed > 0 ? "bg-good/15" : "bg-accent/15"}`} />}
                  <span className="relative w-7 text-center text-sm font-bold tabular-nums text-muted">
                    {t.points > 0 && MEDALS[i] ? MEDALS[i] : i + 1}
                  </span>
                  <span className="relative min-w-0 flex-1 truncate font-medium">
                    {t.name}
                    {bump && bump.climbed > 0 && (
                      <span key={bump.key} className="anim-pop ml-2 inline-block rounded-full bg-good px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">
                        ▲{bump.climbed}
                      </span>
                    )}
                  </span>
                  <span className="relative text-xs text-muted">{t.completed} done</span>
                  <span className="relative w-16 text-right font-bold tabular-nums">
                    <CountUp value={t.points} />
                    {bump && bump.gained > 0 && (
                      <span key={bump.key} className="anim-float-up pointer-events-none absolute right-0 -top-1 text-sm font-black text-accent">
                        +{bump.gained}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Latest completions</h2>
        {data.feed.length === 0 ? (
          <p className="card p-6 text-center text-muted">Nothing completed yet. Who&apos;ll be first?</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.feed.map((f) => {
              const fresh = freshFeed.has(f.id);
              return (
                <li
                  key={f.id}
                  className={`card relative flex gap-3 p-2 transition-colors duration-1000 ${
                    fresh ? "anim-feed-in border-accent bg-accent/10" : ""
                  }`}
                >
                  <a href={f.imageUrl} target="_blank" rel="noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={f.imageUrl}
                      alt={`${f.teamName}: ${f.challengeTitle}`}
                      loading="lazy"
                      className={`h-20 w-20 rounded-lg object-cover sm:h-24 sm:w-24 ${fresh ? "anim-photo-spin" : ""}`}
                    />
                  </a>
                  <div className="min-w-0 flex-1 py-1">
                    <div className="truncate text-sm">
                      <span className="font-semibold">{f.teamName}</span> completed
                    </div>
                    <div className="truncate font-medium">{f.challengeTitle}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <span className={`font-bold text-accent ${fresh ? "anim-pop inline-block" : ""}`}>+{f.points}</span>
                      <span suppressHydrationWarning>{timeAgo(f.createdAt, now)}</span>
                    </div>
                  </div>
                  {fresh && <Confetti seed={f.id} count={10} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
