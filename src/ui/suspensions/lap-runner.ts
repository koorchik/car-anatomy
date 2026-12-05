// Where the lap scene gets its laps: a worker works them out (lap-worker.ts) and the answers are kept, so coming back to
// a car or a tyre costs nothing. Where a worker cannot start, the same job runs on the page's thread in a chunk of its
// own, after the dictionaries its modules name.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { LapSceneData } from './lap-job.ts';

interface Answer {
  id: number;
  data?: LapSceneData;
  error?: string;
}

/** The laps the scene keeps: every oil-page car on three tyres would be a score of laps, a visitor looks at a few. */
const KEEP = 8;

export class LapRunner {
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, Promise<LapSceneData>>();
  private readonly waiting = new Map<number, { resolve: (d: LapSceneData) => void; reject: (e: Error) => void }>();
  private next = 1;

  /** The laps of record `car` on `tyre`. */
  get(car: string, tyre: TyreId): Promise<LapSceneData> {
    const key = `${car}/${tyre}`;
    const hit = this.kept.get(key);
    if (hit) return hit;
    const job = this.run(car, tyre);
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(key));
    if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(key, job);
    return job;
  }

  private run(car: string, tyre: TyreId): Promise<LapSceneData> {
    const worker = this.start();
    if (!worker) return this.here(car, tyre);
    const id = this.next++;
    return new Promise<LapSceneData>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      worker.postMessage({ id, car, tyre });
    }).catch(() => this.here(car, tyre));
  }

  /** The job on this thread. */
  private here(car: string, tyre: TyreId): Promise<LapSceneData> {
    return withDictionaries(['engines', 'presets', 'systems', 'lubrication'], () => import('./lap-job.ts')).then((m) => m.lapSceneData(car, tyre));
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('./lap-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Answer>) => {
        const wait = this.waiting.get(e.data.id);
        if (!wait) return;
        this.waiting.delete(e.data.id);
        if (e.data.data) wait.resolve(e.data.data);
        else wait.reject(new Error(e.data.error ?? 'lap worker failed'));
      };
      worker.onerror = () => {
        // A worker that cannot load: everything it owes and everything after runs on this thread.
        this.worker = null;
        for (const wait of this.waiting.values()) wait.reject(new Error('lap worker failed to load'));
        this.waiting.clear();
        worker.terminate();
      };
      this.worker = worker;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.waiting.clear();
  }
}
