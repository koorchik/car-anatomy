// Where a scene of the brakes gets its records: a worker works them out and they are kept by the request itself, so a road
// seen before costs nothing. Each slot of a scene has one run at a time: a later request drops the one before unfinished,
// as a slider does at every step. Where a worker cannot start, the same run goes on the page's thread in portions, in a
// chunk of its own.

import type { PortionedRun, RunAnswer, RunMessage } from '../../brakes/runs/serve.ts';

interface Job<Q, R> {
  id: number;
  key: string;
  request: Q;
  /** Who waits, by the slot. */
  readonly listeners: Map<string, (record: R) => void>;
}

/** The records kept: a long one is some 3 MB. */
const KEEP = 12;
/** Of the page's thread at a time, ms, where there is no worker. */
const HERE_MS = 8;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

/** Where the runs are worked out: a worker by serveRuns(), or their chunk on this thread, with the dictionaries its modules name. */
export interface RunPlace<Q, R> {
  worker(): Worker;
  here(): Promise<(request: Q) => PortionedRun<R>>;
}

export class SlotRunner<Q, R> {
  private readonly place: RunPlace<Q, R>;
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, R>();
  private readonly jobs = new Map<string, Job<Q, R>>();
  private next = 1;

  constructor(place: RunPlace<Q, R>) {
    this.place = place;
  }

  /** Asks for a run in place of the slot's last; the listener hears at once when it is kept. */
  ask(slot: string, request: Q, listener: (record: R) => void): void {
    const key = JSON.stringify(request);
    this.forget(slot, key);
    const hit = this.kept.get(key);
    if (hit) {
      // The last asked for is the last to go.
      this.kept.delete(key);
      this.kept.set(key, hit);
      listener(hit);
      return;
    }
    const running = this.jobs.get(key);
    if (running) {
      running.listeners.set(slot, listener);
      return;
    }
    const job: Job<Q, R> = { id: this.next++, key, request, listeners: new Map([[slot, listener]]) };
    this.jobs.set(key, job);
    const worker = this.start();
    if (worker) worker.postMessage({ id: job.id, request } satisfies RunMessage<Q>);
    else void this.here(job);
  }

  /** The slot wants nothing more, but for the stop of the key `but`. */
  forget(slot: string, but?: string): void {
    for (const job of [...this.jobs.values()]) {
      if (job.key === but || !job.listeners.delete(slot) || job.listeners.size > 0) continue;
      this.jobs.delete(job.key);
      this.worker?.postMessage({ drop: job.id } satisfies RunMessage<Q>);
    }
  }

  private hear(job: Job<Q, R>, record: R): void {
    this.jobs.delete(job.key);
    if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(job.key, record);
    for (const listener of job.listeners.values()) listener(record);
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = this.place.worker();
      worker.onmessage = ({ data }: MessageEvent<RunAnswer<R>>) => {
        const job = [...this.jobs.values()].find((j) => j.id === data.id);
        if (!job) return;
        if ('record' in data) this.hear(job, data.record);
        else if ('error' in data) {
          this.jobs.delete(job.key);
          console.error(data.error);
        }
      };
      worker.onerror = () => {
        // A worker that cannot load: everything it owes and everything after runs on this thread.
        this.worker = null;
        worker.terminate();
        for (const job of this.jobs.values()) void this.here(job);
      };
      this.worker = worker;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  /** The run on the page's thread, in portions between the frames. */
  private async here(job: Job<Q, R>): Promise<void> {
    try {
      const run = (await this.place.here())(job.request);
      do {
        if (this.jobs.get(job.key) !== job) return;
        await pause();
      } while (!run.advance(HERE_MS));
      if (this.jobs.get(job.key) === job) this.hear(job, run.finish());
    } catch (error) {
      this.jobs.delete(job.key);
      console.error(error);
    }
  }
}
