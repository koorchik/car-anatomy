// Where a page gets the site's own figures of a car as made: a worker works each out once and the answer is kept for
// every section. Where a worker cannot start, the same job runs on the page's thread in a chunk of its own, after the
// dictionaries its modules name.

import type { SiteFigureRequest } from '../../data/site-figures.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';

interface Answer {
  key: string;
  value?: number | null;
  error?: string;
}

const keyOf = (r: SiteFigureRequest): string => `${r.car} ${r.figure}${r.figure === 'stop' ? ` ${r.fromKmh}` : ''}`;

class SiteFigures {
  private worker: Worker | null | undefined;
  private readonly kept = new Map<string, Promise<number | null>>();
  private readonly waiting = new Map<string, { resolve: (value: number | null) => void; reject: (e: Error) => void }>();

  get(request: SiteFigureRequest): Promise<number | null> {
    const key = keyOf(request);
    const hit = this.kept.get(key);
    if (hit) return hit;
    const job = this.run(key, request);
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(key));
    this.kept.set(key, job);
    return job;
  }

  private run(key: string, request: SiteFigureRequest): Promise<number | null> {
    const worker = this.start();
    if (!worker) return this.here(request);
    return new Promise<number | null>((resolve, reject) => {
      this.waiting.set(key, { resolve, reject });
      worker.postMessage({ key, request });
    }).catch(() => this.here(request));
  }

  private here(request: SiteFigureRequest): Promise<number | null> {
    return withDictionaries(['engines', 'presets', 'systems', 'lubrication', 'drivetrains'], () => import('./site-figures-job.ts')).then((m) => m.siteFigure(request));
  }

  private start(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('./site-figures-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Answer>) => {
        const wait = this.waiting.get(e.data.key);
        if (!wait) return;
        this.waiting.delete(e.data.key);
        if (e.data.error === undefined) wait.resolve(e.data.value ?? null);
        else wait.reject(new Error(e.data.error));
      };
      worker.onerror = () => {
        // A worker that cannot load: everything it owes and everything after runs on this thread.
        this.worker = null;
        for (const wait of this.waiting.values()) wait.reject(new Error('site figures worker failed to load'));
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

/** One for the page: a figure worked out for one section is the next one's too. */
export const SITE_FIGURES = new SiteFigures();
