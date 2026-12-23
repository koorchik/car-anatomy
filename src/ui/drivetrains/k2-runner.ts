// Where the drivetrains section gets its K2 runs (stage V2c1): a worker works them out (drive-layout/k2-runs-worker.ts)
// and the answers are kept by the description of the run (k2Key), so a lane, a surface or a height of the centre of mass
// seen before costs nothing. Where a worker cannot start, the same run goes on the page's thread in portions, in a chunk
// of its own, after the dictionaries its modules name.

import type { K2Request, K2RunRequest } from '../../data/k2-car.ts';
import type { K2Record } from '../../drive-layout/k2-record.ts';
import type { CircleRun } from '../../drive-layout/k2-runs.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';

interface Answer {
  id: number;
  record?: K2Record;
  error?: string;
}

/** The runs kept: four lanes on two surfaces at three heights; a launch on snow is up to a megabyte. */
const KEEP = 24;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

/** The key of a request, in one order of its fields: the same description, the same run. */
export const k2Key = ({ car, lane, design, figures: f = {}, splitFront, surfaceMu, lockCentre, run = {} }: K2Request): string =>
  JSON.stringify([car, lane, lane === 'split' ? splitFront : null, f.massKg, f.frontShare, f.cgHeightM, surfaceMu, lockCentre, runKey(run), ...(design === undefined ? [] : [design])]);

/** A run's changes to its protocol, in one order of their names. */
const runKey = (run: K2RunRequest): unknown => {
  const { kind = 'launch', step, ...rest } = run as Partial<CircleRun>;
  return [kind, step && [step.atS, step.pedal, step.hands], step === null, Object.entries(rest).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))];
};

export class K2Runner {
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, Promise<K2Record>>();
  private readonly waiting = new Map<number, { resolve: (r: K2Record) => void; reject: (e: Error) => void }>();
  private next = 1;

  get(request: K2Request): Promise<K2Record> {
    const key = k2Key(request);
    const hit = this.kept.get(key);
    if (hit) {
      // The last asked for is the last to go.
      this.kept.delete(key);
      this.kept.set(key, hit);
      return hit;
    }
    const job = this.run(request);
    // A failed job is not kept: the next request tries again.
    job.catch(() => {
      if (this.kept.get(key) === job) this.kept.delete(key);
    });
    if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(key, job);
    return job;
  }

  private run(request: K2Request): Promise<K2Record> {
    const worker = this.start();
    if (!worker) return this.here(request);
    const id = this.next++;
    return new Promise<K2Record>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      worker.postMessage({ id, request });
    }).catch(() => this.here(request));
  }

  /** The run on this thread, a portion at a time. */
  private async here(request: K2Request): Promise<K2Record> {
    const { anyK2RunOf } = await withDictionaries(['engines', 'presets', 'systems'], () => import('../../data/k2-electric.ts'));
    const run = anyK2RunOf(request);
    do await pause();
    while (!run.advance());
    return run.record;
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('../../drive-layout/k2-runs-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Answer>) => {
        const wait = this.waiting.get(e.data.id);
        if (!wait) return;
        this.waiting.delete(e.data.id);
        if (e.data.record) wait.resolve(e.data.record);
        else wait.reject(new Error(e.data.error ?? 'K2 worker failed'));
      };
      worker.onerror = () => {
        // A worker that cannot load: everything it owes and everything after runs on this thread.
        this.worker = null;
        for (const wait of this.waiting.values()) wait.reject(new Error('K2 worker failed to load'));
        this.waiting.clear();
        worker.terminate();
      };
      this.worker = worker;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }
}
