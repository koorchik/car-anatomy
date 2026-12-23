// The queue of a worker that works runs out: one after another, in portions between which it hears its messages, so a run
// the page no longer wants, a slider that has moved on, is dropped and not finished. An answer carries its request's id,
// and its samples are handed over, not copied.

/** A run as the queue sees it: worked at for about so long, ms, until it is done, and then its record. */
export interface PortionedRun<R> {
  advance(budgetMs: number): boolean;
  finish(): R;
  /** A first part of the record worth sending before the rest is done; null while there is none. Asked between portions until it gives one. */
  early?(): R | null;
}

export type RunMessage<Q> = { id: number; request: Q } | { drop: number };
/** `part` comes at most once, before the record it is the beginning of. */
export type RunAnswer<R> = { id: number; record: R } | { id: number; part: R } | { id: number; error: string };

/** The longest a worker works without hearing its messages, ms. @source brakes/numerics */
export const PORTION_MS = 40;

/** Makes this worker's thread answer requests with the records of their runs. */
export function serveRuns<Q, R extends { data: Float32Array }>(runOf: (request: Q) => PortionedRun<R>): void {
  const scope = self as unknown as {
    onmessage: ((e: MessageEvent<RunMessage<Q>>) => void) | null;
    postMessage(message: RunAnswer<R>, transfer?: Transferable[]): void;
  };
  const waiting: Array<{ id: number; request: Q; run?: PortionedRun<R>; parted?: boolean }> = [];
  let working = false;

  const work = (): void => {
    const job = waiting[0];
    working = !!job;
    if (!job) return;
    try {
      job.run ??= runOf(job.request);
      if (job.run.advance(PORTION_MS)) {
        const record = job.run.finish();
        waiting.shift();
        scope.postMessage({ id: job.id, record }, [record.data.buffer as ArrayBuffer]);
      } else if (!job.parted) {
        const part = job.run.early?.();
        if (part) {
          job.parted = true;
          scope.postMessage({ id: job.id, part }, [part.data.buffer as ArrayBuffer]);
        }
      }
    } catch (error) {
      waiting.shift();
      scope.postMessage({ id: job.id, error: String(error) });
    }
    setTimeout(work, 0);
  };

  scope.onmessage = ({ data }) => {
    if ('drop' in data) {
      const at = waiting.findIndex((job) => job.id === data.drop);
      if (at >= 0) waiting.splice(at, 1);
      return;
    }
    waiting.push(data);
    if (working) return;
    working = true;
    setTimeout(work, 0);
  };
}
