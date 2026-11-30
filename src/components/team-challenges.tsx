"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { TeamChallenge, TeamSnapshot } from "@/lib/data";
import { ChallengeCard } from "./challenge-card";
import { CountUp, LiveBadge, useLiveStream } from "./live";

const EFFECT_MS = 2600;

/** The team's challenge list, kept live so teammates see each other's completions and new challenges. */
export function TeamChallenges({ initial }: { initial: TeamChallenge[] }) {
  const [list, setList] = useState(initial);
  const [justDone, setJustDone] = useState<Map<number, number>>(new Map());
  const [justAdded, setJustAdded] = useState<Set<number>>(new Set());

  const listRef = useRef(initial);
  const effectKey = useRef(0);
  const clearTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function apply(next: TeamChallenge[]) {
    const prev = new Map(listRef.current.map((c) => [c.id, c]));
    listRef.current = next;
    const key = ++effectKey.current;

    const done = new Map<number, number>();
    const added = new Set<number>();
    for (const c of next) {
      const before = prev.get(c.id);
      if (!before) added.add(c.id);
      else if (!before.completedImage && c.completedImage) done.set(c.id, key);
    }

    setList(next);
    if (done.size) setJustDone(done);
    if (added.size) setJustAdded(added);
    if (done.size || added.size) {
      clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(() => {
        setJustDone(new Map());
        setJustAdded(new Set());
      }, EFFECT_MS);
    }
  }

  const router = useRouter();
  const status = useLiveStream<TeamSnapshot>("/api/team/stream", (snap) => {
    if ("gone" in snap) router.push("/join");
    else apply(snap.challenges);
  });

  // After our own submission the server action re-renders the page with fresh
  // props; apply those right away rather than waiting for the stream.
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });
  const firstProps = useRef(true);
  useEffect(() => {
    if (firstProps.current) {
      firstProps.current = false;
      return;
    }
    applyRef.current(initial);
  }, [initial]);

  useEffect(() => () => clearTimeout(clearTimer.current), []);

  const completed = list.filter((c) => c.completedImage);
  const earned = completed.reduce((s, c) => s + c.points, 0);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Challenges</h1>
            <LiveBadge status={status} />
          </div>
          <p className="text-sm text-muted">
            Snap a photo proving you did it. Photos are compressed on your device before upload.
          </p>
        </div>
        <div className="text-right text-sm">
          <div
            key={justDone.size ? Math.max(...justDone.values()) : "pts"}
            className={`text-2xl font-bold text-accent ${justDone.size ? "anim-pop" : ""}`}
          >
            <CountUp value={earned} /> pts
          </div>
          <div className="text-muted">
            {completed.length}/{list.length} completed
          </div>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="card p-6 text-center text-muted">No challenges yet — check back soon.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((c) => (
            <ChallengeCard key={c.id} challenge={c} celebrate={justDone.get(c.id)} isNew={justAdded.has(c.id)} />
          ))}
        </div>
      )}
    </>
  );
}
