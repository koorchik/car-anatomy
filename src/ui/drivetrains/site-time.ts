// Where the page gets the site's 0–100 of a car: a worker works it out once and the answer is kept. Where a worker
// cannot start, the same job runs on the page's thread in a chunk of its own, after the dictionaries its modules name.

import { withDictionaries } from '../../i18n/dictionaries.ts';

interface Answer {
  car: string;
  seconds?: number | null;
  error?: string;
}

export class SiteTimes {
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, Promise<number | null>>();
  private readonly waiting = new Map<string, { resolve: (s: number | null) => void; reject: (e: Error) => void }>();

  get(car: string): Promise<number | null> {
    const hit = this.kept.get(car);
    if (hit) return hit;
    const job = this.run(car);
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(car));
    this.kept.set(car, job);
    return job;
  }

  private run(car: string): Promise<number | null> {
    const worker = this.start();
    if (!worker) return this.here(car);
    return new Promise<number | null>((resolve, reject) => {
      this.waiting.set(car, { resolve, reject });
      worker.postMessage(car);
    }).catch(() => this.here(car));
  }

  private here(car: string): Promise<number | null> {
    return withDictionaries(['engines', 'presets', 'systems', 'lubrication', 'drivetrains'], () => import('./site-time-job.ts')).then((m) => m.siteZeroTo100(car));
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('./site-time-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Answer>) => {
        const wait = this.waiting.get(e.data.car);
        if (!wait) return;
        this.waiting.delete(e.data.car);
        if (e.data.error === undefined) wait.resolve(e.data.seconds ?? null);
        else wait.reject(new Error(e.data.error));
      };
      worker.onerror = () => {
        // A worker that cannot load: everything it owes and everything after runs on this thread.
        this.worker = null;
        for (const wait of this.waiting.values()) wait.reject(new Error('site time worker failed to load'));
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
