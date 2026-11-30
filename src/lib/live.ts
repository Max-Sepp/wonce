import "server-only";

/**
 * Fan-out hub for the live Server-Sent Events streams.
 *
 * Each channel ("board", "team:<id>") has a loader that reads its snapshot.
 * - Mutations on this instance call `notifyLive()` → every watched channel
 *   re-reads and pushes almost immediately.
 * - While a channel has viewers, it also re-reads every SYNC_MS and only
 *   broadcasts when the snapshot changed. That catches writes made by other
 *   server instances (serverless / replicas) without Postgres LISTEN/NOTIFY,
 *   which doesn't work through transaction poolers.
 *
 * Either way the DB is queried once per channel per change, not once per
 * viewer. Loaders run outside the request (from timers), so they must not
 * call request APIs like `connection()` or `cookies()`.
 */

const SYNC_MS = Number(process.env.LIVE_SYNC_MS || 3000);
const NOTIFY_DEBOUNCE_MS = 150;
const HEARTBEAT_MS = 20_000;

type Listener = (json: string) => void;
type Loader = () => Promise<unknown>;

class LiveChannel {
  private listeners = new Set<Listener>();
  private last: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private debounce: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private load: Loader,
    private onIdle: () => void,
  ) {}

  /** Subscribe; returns the current snapshot to send first, and an unsubscribe fn. */
  async subscribe(fn: Listener): Promise<{ initial: string; unsubscribe: () => void }> {
    this.listeners.add(fn);
    if (!this.timer) this.timer = setInterval(() => void this.refresh(), SYNC_MS);
    const initial = this.last ?? JSON.stringify(await this.load());
    this.last ??= initial;
    return {
      initial,
      unsubscribe: () => {
        this.listeners.delete(fn);
        if (this.listeners.size === 0) this.stop();
      },
    };
  }

  notify() {
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.debounce = null;
      void this.refresh();
    }, NOTIFY_DEBOUNCE_MS);
  }

  private stop() {
    if (this.timer) clearInterval(this.timer);
    if (this.debounce) clearTimeout(this.debounce);
    this.timer = this.debounce = null;
    this.onIdle();
  }

  /** Re-read the snapshot and broadcast if it changed. Coalesces overlapping calls. */
  private refresh(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          const json = JSON.stringify(await this.load());
          if (json !== this.last) {
            this.last = json;
            for (const l of this.listeners) l(json);
          }
        } while (this.again);
      } catch (e) {
        console.error("[live] refresh failed", e);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }
}

const g = globalThis as unknown as { __liveChannels?: Map<string, LiveChannel> };
const channels = (g.__liveChannels ??= new Map());

/** Get (or create) the channel for `key`. Channels are dropped when their last viewer leaves. */
export function liveChannel(key: string, load: Loader): LiveChannel {
  let ch = channels.get(key);
  if (!ch) {
    const created = new LiveChannel(load, () => {
      if (channels.get(key) === created) channels.delete(key);
    });
    channels.set(key, created);
    ch = created;
  }
  return ch;
}

/** Call after any write that affects the leaderboard, feed or challenge lists. */
export function notifyLive() {
  for (const ch of channels.values()) ch.notify();
}

/**
 * A Server-Sent Events response for `channel`: a full `snapshot` event on
 * connect and whenever it changes. EventSource reconnects on its own if the
 * connection drops (e.g. a serverless function timeout).
 */
export function liveResponse(request: Request, channel: LiveChannel): Response {
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const sendSnapshot = (json: string) => send(`event: snapshot\ndata: ${json}\n\n`);

      const { initial, unsubscribe } = await channel.subscribe(sendSnapshot);
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      request.signal.addEventListener("abort", cleanup);
      if (request.signal.aborted) return cleanup();

      send("retry: 3000\n\n");
      sendSnapshot(initial);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // disable proxy buffering (nginx)
    },
  });
}
