"use client";

import { useEffect, useRef, useState } from "react";

export type LiveStatus = "connecting" | "live" | "offline";

/**
 * Subscribes to a Server-Sent Events endpoint that emits `snapshot` events.
 * Disconnects while the tab is hidden and resyncs when it's visible again.
 */
export function useLiveStream<T>(url: string, onSnapshot: (data: T) => void): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const handler = useRef(onSnapshot);
  useEffect(() => {
    handler.current = onSnapshot;
  });

  useEffect(() => {
    let es: EventSource | null = null;
    function open() {
      if (es) return;
      const src = (es = new EventSource(url));
      src.addEventListener("open", () => setStatus("live"));
      src.addEventListener("error", () =>
        setStatus(src.readyState === EventSource.CLOSED ? "offline" : "connecting"),
      );
      src.addEventListener("snapshot", (e) => {
        setStatus("live");
        let data: T;
        try {
          data = JSON.parse((e as MessageEvent<string>).data);
        } catch {
          return; // ignore a malformed frame
        }
        handler.current(data);
      });
    }
    function close() {
      es?.close();
      es = null;
    }
    function onVisibility() {
      if (document.visibilityState === "visible") open();
      else close();
    }
    open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      close();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [url]);

  return status;
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LiveBadge({ status }: { status: LiveStatus }) {
  const live = status === "live";
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span className="relative flex h-2 w-2">
        {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-60" />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${live ? "bg-good" : "bg-muted"}`} />
      </span>
      {live ? "Live" : status === "connecting" ? "Connecting…" : "Offline"}
    </span>
  );
}

/** Tweens from the previous value to the new one. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value) return;
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    const dur = 900;
    let raf = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown}</>;
}

const CONFETTI = ["🎉", "✨", "⭐", "🔥", "💥", "🎊", "🙌", "⚡"];

/** A burst of emoji that fly out from the centre of the parent and fade. Parent must be `relative`. */
export function Confetti({ seed, count }: { seed: number; count: number }) {
  // Deterministic pseudo-random so re-renders don't reshuffle the burst.
  const rand = (n: number) => {
    const x = Math.sin(seed * 9301 + n * 49297) * 233280;
    return x - Math.floor(x);
  };
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-visible">
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + rand(i) * 0.6;
        const dist = 60 + rand(i + 50) * 90;
        return (
          <span
            key={i}
            className="anim-confetti absolute left-1/2 top-1/2 text-lg"
            style={
              {
                "--dx": `${Math.cos(angle) * dist}px`,
                "--dy": `${Math.sin(angle) * dist * 0.7 - 20}px`,
                "--rot": `${(rand(i + 99) - 0.5) * 720}deg`,
                animationDelay: `${rand(i + 7) * 120}ms`,
              } as React.CSSProperties
            }
          >
            {CONFETTI[Math.floor(rand(i + 3) * CONFETTI.length)]}
          </span>
        );
      })}
    </span>
  );
}
