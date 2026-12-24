// Where the page of the stopping distance gets its stops: workers work them out, some the stops on cold brakes
// (src/data/brake-stops-worker.ts), some those after ten stops, which need the car's engine and gears as well
// (brake-hot-stops-worker.ts). A stop on ice takes most of a second, so the four lanes are worked out side by side, as far as
// the machine has cores for it. The page says each time which stops it wants, the most wanted first: what it no longer wants is
// dropped, what it has seen before is kept. Where a worker cannot start, the same runs go on the page's thread in
// portions, in chunks of their own after the dictionaries their modules name.

import type { RunAnswer, RunMessage } from '../../../brakes/runs/serve.ts';
import type { StopRecord } from '../../../brakes/runs/stop-record.ts';
import type { StopRequest } from '../../../data/brake-stops.ts';
import { withDictionaries } from '../../../i18n/dictionaries.ts';

export interface WantedStop {
  request: StopRequest;
  /** After ten stops. */
  hot: boolean;
}

/** One name for one stop. */
export const stopKey = ({ request: r, hot }: WantedStop): string => JSON.stringify([r.car, r.option ?? null, r.tyre, r.surface, r.electronics ?? true, r.fromKmh, hot]);

/** The records kept: a stop is a quarter of a megabyte, one on ice up to two. */
const KEEP = 32;
const HERE_MS = 12;

type Kind = 'cold' | 'hot';
/** The workers a kind may have, one a lane at most: half of the cores are left to the page and to what else runs. */
const cores = (): number => Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2));
const POOL: Readonly<Record<Kind, number>> = { cold: 4, hot: 2 };
const kindOf = (stop: WantedStop): Kind => (stop.hot ? 'hot' : 'cold');

/** A run on this thread, as both kinds of it are worked. */
interface Run {
  advance(budgetMs: number): boolean;
  record(): StopRecord | null;
}

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

export class StopRuns {
  private readonly records = new Map<string, StopRecord>();
  private readonly failures = new Set<string>();
  /** What is being worked out, by its key: the id the worker knows it by. */
  private readonly pending = new Map<string, { id: number; stop: WantedStop; worker: Worker | null }>();
  /** The workers there are, each kind's; null for a kind that cannot start. */
  private readonly workers: Record<Kind, Worker[] | null> = { cold: [], hot: [] };
  private readonly queue: string[] = [];
  private working = false;
  private next = 1;
  private readonly done: () => void;

  /** `done` is called whenever a stop has come or failed. */
  constructor(done: () => void) {
    this.done = done;
  }

  /** The stop, once it is there. */
  get(stop: WantedStop): StopRecord | null {
    return this.records.get(stopKey(stop)) ?? null;
  }

  failed(stop: WantedStop): boolean {
    return this.failures.has(stopKey(stop));
  }

  /** The page wants these and no others. */
  want(stops: readonly WantedStop[]): void {
    const keys = new Set(stops.map(stopKey));
    for (const [key, { id, worker }] of this.pending) {
      if (keys.has(key)) continue;
      this.pending.delete(key);
      worker?.postMessage({ drop: id } satisfies RunMessage<StopRequest>);
    }
    for (const stop of stops) {
      const key = stopKey(stop);
      const kept = this.records.get(key);
      if (kept) {
        // The last asked for is the last to go.
        this.records.delete(key);
        this.records.set(key, kept);
      } else if (!this.pending.has(key)) this.ask(key, stop);
    }
  }

  private ask(key: string, stop: WantedStop): void {
    this.failures.delete(key);
    const id = this.next++;
    const worker = this.worker(kindOf(stop));
    this.pending.set(key, { id, stop, worker });
    if (worker) worker.postMessage({ id, request: stop.request } satisfies RunMessage<StopRequest>);
    else this.queueHere(key);
  }

  private settle(key: string, record: StopRecord | null): void {
    this.pending.delete(key);
    if (record) {
      this.records.set(key, record);
      while (this.records.size > KEEP) this.records.delete(this.records.keys().next().value!);
    } else this.failures.add(key);
    this.done();
  }

  /** The worker with the least to do, or one more while all are at work. */
  private worker(kind: Kind): Worker | null {
    const pool = this.workers[kind];
    if (!pool) return null;
    const jobs = (w: Worker): number => [...this.pending.values()].filter((p) => p.worker === w).length;
    const free = [...pool].sort((a, b) => jobs(a) - jobs(b))[0];
    if (free && (jobs(free) === 0 || pool.length >= Math.min(POOL[kind], cores()))) return free;
    try {
      const worker =
        kind === 'hot'
          ? new Worker(new URL('../../../data/brake-hot-stops-worker.ts', import.meta.url), { type: 'module' })
          : new Worker(new URL('../../../data/brake-stops-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<RunAnswer<StopRecord>>) => {
        const key = [...this.pending].find(([, p]) => p.id === data.id)?.[0];
        if (key === undefined) return;
        if ('error' in data) console.error(data.error);
        this.settle(key, 'record' in data ? data.record : null);
      };
      worker.onerror = () => this.giveUp(kind);
      pool.push(worker);
      return worker;
    } catch {
      this.workers[kind] = pool.length ? pool : null;
      return free ?? null;
    }
  }

  /** A worker that cannot load: everything its kind owes and everything after runs on this thread. */
  private giveUp(kind: Kind): void {
    for (const worker of this.workers[kind] ?? []) worker.terminate();
    this.workers[kind] = null;
    for (const [key, p] of this.pending) {
      if (kindOf(p.stop) !== kind || !p.worker) continue;
      p.worker = null;
      this.queueHere(key);
    }
  }

  private queueHere(key: string): void {
    this.queue.push(key);
    if (this.working) return;
    this.working = true;
    void this.workHere();
  }

  /** The queue on this thread, a portion at a time. */
  private async workHere(): Promise<void> {
    for (let key = this.queue.shift(); key !== undefined; key = this.queue.shift()) {
      const wanted = (): boolean => this.pending.has(key!);
      if (!wanted()) continue;
      let record: StopRecord | null = null;
      try {
        const run = await runHere(this.pending.get(key)!.stop);
        do await pause();
        while (wanted() && !run.advance(HERE_MS));
        record = run.record();
      } catch (error) {
        console.error(error);
      }
      if (wanted()) this.settle(key, record);
    }
    this.working = false;
  }
}

/** What the modules of a run name in words, none of which the page shows. */
async function runHere({ request, hot }: WantedStop): Promise<Run> {
  if (hot) return (await withDictionaries(['engines', 'presets', 'systems', 'engine-records', 'gearbox-records'], () => import('../../../data/brake-hot-stops.ts'))).hotStopRunOf(request);
  return (await withDictionaries(['engines', 'presets', 'systems', 'engine-records', 'gearbox-records'], () => import('../../../data/brake-stops.ts'))).stopRunOf(request);
}
