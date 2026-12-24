// Where the brakes' scenes get their stops: a worker works them out (src/data/brake-stops-worker.ts) and the records are
// kept by the request itself, so a road seen before costs nothing. Each slot of a scene has one stop at a time: a later
// request drops the one before unfinished, as a slider does at every step. Where a worker cannot start, the same stop
// goes on the page's thread in portions, in a chunk of its own.

import type { StopRecord } from '../../brakes/runs/stop-record.ts';
import type { RunAnswer, RunMessage } from '../../brakes/runs/serve.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';

export type StopListener = (record: StopRecord) => void;

interface Job {
  id: number;
  key: string;
  request: StopRequest;
  /** Who waits, by the slot. */
  readonly listeners: Map<string, StopListener>;
}

/** The records kept: a stop on ice from 60 km/h is some 3 MB. */
const KEEP = 12;
/** Of the page's thread at a time, ms, where there is no worker. */
const HERE_MS = 8;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

export class StopRunner {
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, StopRecord>();
  private readonly jobs = new Map<string, Job>();
  private next = 1;

  /** Asks for a stop in place of the slot's last; the listener hears at once when it is kept. */
  ask(slot: string, request: StopRequest, listener: StopListener): void {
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
    const job: Job = { id: this.next++, key, request, listeners: new Map([[slot, listener]]) };
    this.jobs.set(key, job);
    const worker = this.start();
    if (worker) worker.postMessage({ id: job.id, request } satisfies RunMessage<StopRequest>);
    else void this.here(job);
  }

  /** The slot wants nothing more, but for the stop of the key `but`. */
  forget(slot: string, but?: string): void {
    for (const job of [...this.jobs.values()]) {
      if (job.key === but || !job.listeners.delete(slot) || job.listeners.size > 0) continue;
      this.jobs.delete(job.key);
      this.worker?.postMessage({ drop: job.id } satisfies RunMessage<StopRequest>);
    }
  }

  private hear(job: Job, record: StopRecord): void {
    this.jobs.delete(job.key);
    if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(job.key, record);
    for (const listener of job.listeners.values()) listener(record);
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('../../data/brake-stops-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<RunAnswer<StopRecord>>) => {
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

  /** The stop on the page's thread, in portions between the frames. */
  private async here(job: Job): Promise<void> {
    try {
      const { stopRunOf } = await withDictionaries(['engines', 'presets', 'systems', 'engine-records', 'gearbox-records'], () => import('../../data/brake-stops.ts'));
      const run = stopRunOf(job.request);
      do {
        if (this.jobs.get(job.key) !== job) return;
        await pause();
      } while (!run.advance(HERE_MS));
      if (this.jobs.get(job.key) === job) this.hear(job, run.record()!);
    } catch (error) {
      this.jobs.delete(job.key);
      console.error(error);
    }
  }
}
