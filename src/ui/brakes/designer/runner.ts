// Where the brake designer gets its runs (stage B8c): a worker works them out (src/data/brake-design-runs-worker.ts), and
// the answers are kept by the request, so a run seen before costs nothing. Where a worker cannot start, the same run goes
// on the page's thread in portions.

import { designRunOf, type DesignRunKind, type DesignRunRequest, type RecordOf } from '../../../data/brake-design-runs.ts';
import type { RunAnswer, RunMessage } from '../../../brakes/runs/serve.ts';

type AnyRecord = RecordOf<DesignRunKind>;

/** The runs kept: a row of stops is some 100 KB, laps half a megabyte. */
const KEEP = 12;
/** The longest a run on the page's own thread works at a time, ms. */
const PORTION_MS = 6;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

const keyOf = ({ code, run, tyre, surface }: DesignRunRequest): string => [run, code, tyre ?? '', surface ?? ''].join('|');

interface Job {
  request: DesignRunRequest;
  resolve: (r: AnyRecord) => void;
  reject: (e: Error) => void;
}

export class BrakeRunner {
  /** Null once it could not start: every run then goes on this thread. */
  private worker: Worker | null | undefined;
  private readonly jobs = new Map<number, Job>();
  private readonly kept = new Map<string, Promise<AnyRecord>>();
  /** How many wait for each run in work: the page's findings and a scene may want the same laps. */
  private readonly wanted = new Map<string, number>();
  private next = 1;

  get<K extends DesignRunKind>(request: DesignRunRequest & { run: K }): Promise<RecordOf<K>> {
    const key = keyOf(request);
    let run = this.kept.get(key);
    // The last asked for is the last to go.
    if (run) this.kept.delete(key);
    else {
      run = this.start(request);
      // A failed run is not kept: the next request tries again.
      const mine = run;
      const done = (): void => void this.wanted.delete(key);
      run.then(done, () => {
        done();
        if (this.kept.get(key) === mine) this.kept.delete(key);
      });
      this.wanted.set(key, 0);
    }
    const waiting = this.wanted.get(key);
    if (waiting !== undefined) this.wanted.set(key, waiting + 1);
    this.kept.set(key, run);
    if (this.kept.size > KEEP) this.kept.delete(this.kept.keys().next().value!);
    return run as Promise<RecordOf<K>>;
  }

  /** A run nobody waits for any more, a design changed meanwhile, is not finished. */
  drop(request: DesignRunRequest): void {
    const key = keyOf(request);
    const waiting = this.wanted.get(key) ?? 0;
    if (waiting > 1) return void this.wanted.set(key, waiting - 1);
    for (const [id, job] of this.jobs) {
      if (keyOf(job.request) !== key) continue;
      this.jobs.delete(id);
      this.kept.delete(key);
      this.wanted.delete(key);
      this.worker?.postMessage({ drop: id } satisfies RunMessage<DesignRunRequest>);
    }
  }

  private start(request: DesignRunRequest): Promise<AnyRecord> {
    const worker = this.ready();
    if (!worker) return this.here(request);
    return new Promise((resolve, reject) => {
      const id = this.next++;
      this.jobs.set(id, { request, resolve, reject });
      worker.postMessage({ id, request } satisfies RunMessage<DesignRunRequest>);
    });
  }

  private async here(request: DesignRunRequest): Promise<AnyRecord> {
    const run = designRunOf(request);
    do await pause();
    while (!run.advance(PORTION_MS));
    return run.finish();
  }

  private ready(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = new Worker(new URL('../../../data/brake-design-runs-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<RunAnswer<AnyRecord>>) => {
        // The first lap comes before the rest, and the designer wants them all: its verdict reads the last one.
        if ('part' in data) return;
        const job = this.jobs.get(data.id);
        if (!job) return;
        this.jobs.delete(data.id);
        if ('record' in data) job.resolve(data.record);
        else job.reject(new Error(data.error));
      };
      worker.onerror = () => this.giveUp();
      return (this.worker = worker);
    } catch {
      return (this.worker = null);
    }
  }

  /** A worker that cannot load: everything it owes and everything after runs on this thread. */
  private giveUp(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const { request, resolve, reject } of this.jobs.values()) this.here(request).then(resolve, reject);
    this.jobs.clear();
  }
}
