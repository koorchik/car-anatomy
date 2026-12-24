// Where the scene 'Heat' gets its runs: a worker works them out (src/data/brake-heat-worker.ts) and the answers are kept
// by the request itself, so a pad seen before costs nothing. A request that a later one has replaced is dropped unfinished.
// The beginning of a long run comes first (`part`), so that the first lap plays while the others are worked out. Where a
// worker cannot start, the same run goes on the page's thread in portions, in a chunk of its own.

import type { HeatRecord } from '../../brakes/runs/heat-record.ts';
import type { HeatRun } from '../../brakes/runs/heat-run.ts';
import type { RunAnswer, RunMessage } from '../../brakes/runs/serve.ts';
import type { HeatRequest } from '../../data/brake-heat.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';

/**
 * What a run is for: the brakes set now, the ones remembered as A, both ends of the estimate's band, or a run the visitor
 * may ask for next. Each has one at a time.
 */
export type HeatSlot = 'now' | 'a' | 'warm' | 'cool' | 'next';
/** These wait for nobody's eyes: the worker does one run after another, so a run wanted now drops them. */
export const LATER = ['warm', 'cool', 'next'] as const satisfies readonly HeatSlot[];
export type HeatListener = (record: HeatRecord, whole: boolean) => void;

interface Job {
  id: number;
  key: string;
  part: HeatRecord | null;
  /** Who waits, by what for. */
  readonly listeners: Map<HeatSlot, HeatListener>;
}

/** The runs kept: a run of laps with its stand is some megabytes. */
const KEEP = 12;
/** Of the page's thread at a time, ms, where there is no worker. */
const HERE_MS = 8;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

export class HeatRunner {
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, HeatRecord>();
  private readonly jobs = new Map<string, Job>();
  private readonly requests = new Map<string, HeatRequest>();
  private next = 1;

  /** Asks for a run in place of the slot's last. The listener hears at once when the run is kept, else a part and then the whole. */
  ask(slot: HeatSlot, request: HeatRequest, listener: HeatListener): void {
    const key = JSON.stringify(request);
    this.forget(slot, key);
    if (slot === 'now') for (const later of LATER) this.forget(later, key);
    const hit = this.kept.get(key);
    if (hit) {
      // The last asked for is the last to go.
      this.kept.delete(key);
      this.kept.set(key, hit);
      listener(hit, true);
      return;
    }
    const running = this.jobs.get(key);
    if (running) {
      running.listeners.set(slot, listener);
      if (running.part) listener(running.part, false);
      return;
    }
    const job: Job = { id: this.next++, key, part: null, listeners: new Map([[slot, listener]]) };
    this.jobs.set(key, job);
    this.requests.set(key, request);
    const worker = this.start();
    if (worker) worker.postMessage({ id: job.id, request } satisfies RunMessage<HeatRequest>);
    else void this.here(job);
  }

  /** The slot wants nothing more, but for the run of `but`. */
  forget(slot: HeatSlot, but?: string): void {
    for (const job of [...this.jobs.values()]) {
      if (job.key === but || !job.listeners.delete(slot) || job.listeners.size) continue;
      this.end(job);
      this.worker?.postMessage({ drop: job.id } satisfies RunMessage<HeatRequest>);
    }
  }

  private end(job: Job): void {
    this.jobs.delete(job.key);
    this.requests.delete(job.key);
  }

  private hear(job: Job, record: HeatRecord, whole: boolean): void {
    if (whole) {
      this.end(job);
      if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
      this.kept.set(job.key, record);
    } else job.part = record;
    for (const listener of job.listeners.values()) listener(record, whole);
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('../../data/brake-heat-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<RunAnswer<HeatRecord>>) => {
        const job = [...this.jobs.values()].find((j) => j.id === data.id);
        if (!job) return;
        if ('error' in data) {
          this.end(job);
          console.error(data.error);
        } else if ('part' in data) this.hear(job, data.part, false);
        else this.hear(job, data.record, true);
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
  private async here(job: Job): Promise<void> {
    const request = this.requests.get(job.key)!;
    try {
      const { heatRunOf } = await withDictionaries(['engines', 'presets', 'systems', 'engine-records', 'gearbox-records'], () => import('../../data/brake-heat.ts'));
      if (this.jobs.get(job.key) !== job) return;
      const run: HeatRun = heatRunOf(request);
      while (!run.advance(HERE_MS)) {
        await pause();
        if (this.jobs.get(job.key) !== job) return;
        const part = job.part ? null : run.early();
        if (part) this.hear(job, part, false);
      }
      this.hear(job, run.finish(), true);
    } catch (error) {
      this.end(job);
      console.error(error);
    }
  }
}
