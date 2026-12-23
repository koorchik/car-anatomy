// The stops' worker: works them out off the page's thread, as k2-runs-worker.ts does the launches. Between two portions
// it hears its messages, so a request the page no longer wants, a slider that has moved on, is dropped and not finished.
// An answer carries its request's id, and its samples are handed over, not copied.

import { stopRunOf, type StopRequest } from './brake-stops.ts';
import type { StopRun } from '../brakes/runs/stop.ts';
import type { StopRecord } from '../brakes/runs/stop-record.ts';

export type StopWorkerRequest = { id: number; request: StopRequest } | { drop: number };
export type StopWorkerAnswer = { id: number; record: StopRecord } | { id: number; error: string };

/** The longest the worker works without hearing its messages, ms. */
const PORTION_MS = 40;

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<StopWorkerRequest>) => void) | null;
  postMessage(message: StopWorkerAnswer, transfer?: Transferable[]): void;
};

/** Waiting stops, first come first served. */
const waiting: Array<{ id: number; request: StopRequest; run?: StopRun }> = [];
let working = false;

function work(): void {
  const job = waiting[0];
  working = !!job;
  if (!job) return;
  try {
    job.run ??= stopRunOf(job.request);
    if (job.run.advance(PORTION_MS)) {
      const record = job.run.record()!;
      waiting.shift();
      scope.postMessage({ id: job.id, record }, [record.data.buffer as ArrayBuffer]);
    }
  } catch (error) {
    waiting.shift();
    scope.postMessage({ id: job.id, error: String(error) });
  }
  setTimeout(work, 0);
}

scope.onmessage = ({ data }) => {
  if ('drop' in data) {
    const at = waiting.findIndex((job) => job.id === data.drop);
    if (at >= 0) waiting.splice(at, 1);
    return;
  }
  waiting.push(data);
  if (!working) {
    working = true;
    setTimeout(work, 0);
  }
};
