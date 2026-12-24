// Where the scene 'Regeneration' gets its records: a worker works them out (src/data/brake-blend-worker.ts). The scene
// says each time which it wants, the most wanted first: what it no longer wants is dropped, what it has seen is kept.
// Where a worker cannot start, the same runs go on the page's thread in portions, in a chunk of their own after the
// dictionaries their modules name.

import type { BlendRecord } from '../../brakes/runs/blend-record.ts';
import type { RunAnswer, RunMessage } from '../../brakes/runs/serve.ts';
import type { BlendRequest } from '../../data/brake-blend.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';

const keyOf = (r: BlendRequest): string => JSON.stringify(r);
/** The records kept: each is up to one and a half megabytes. */
const KEEP = 12;
const HERE_MS = 12;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

export class RegenRuns {
  private readonly records = new Map<string, BlendRecord>();
  private readonly failures = new Set<string>();
  /** What is being worked out, by its key; the worker knows it by its id. */
  private readonly pending = new Map<string, { id: number; request: BlendRequest }>();
  /** Undefined until it is first needed, null where it cannot start. */
  private worker: Worker | null | undefined;
  private working = false;
  private next = 1;
  private readonly done: () => void;

  /** `done` is called whenever a record has come or failed. */
  constructor(done: () => void) {
    this.done = done;
  }

  get(request: BlendRequest): BlendRecord | null {
    return this.records.get(keyOf(request)) ?? null;
  }

  failed(request: BlendRequest): boolean {
    return this.failures.has(keyOf(request));
  }

  /** The scene wants these and no others. */
  want(requests: readonly BlendRequest[]): void {
    const wanted = new Set(requests.map(keyOf));
    for (const [key, { id }] of this.pending) {
      if (wanted.has(key)) continue;
      this.pending.delete(key);
      this.worker?.postMessage({ drop: id } satisfies RunMessage<BlendRequest>);
    }
    for (const request of requests) {
      const key = keyOf(request);
      const kept = this.records.get(key);
      if (kept) {
        // The last asked for is the last to go.
        this.records.delete(key);
        this.records.set(key, kept);
      } else if (!this.pending.has(key)) this.ask(key, request);
    }
  }

  private ask(key: string, request: BlendRequest): void {
    this.failures.delete(key);
    const id = this.next++;
    this.pending.set(key, { id, request });
    this.worker ??= this.worker === undefined ? this.start() : null;
    if (this.worker) this.worker.postMessage({ id, request } satisfies RunMessage<BlendRequest>);
    else void this.workHere();
  }

  private settle(key: string, record: BlendRecord | null): void {
    this.pending.delete(key);
    if (record) {
      this.records.set(key, record);
      while (this.records.size > KEEP) this.records.delete(this.records.keys().next().value!);
    } else this.failures.add(key);
    this.done();
  }

  private start(): Worker | null {
    try {
      const worker = new Worker(new URL('../../data/brake-blend-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<RunAnswer<BlendRecord>>) => {
        const key = [...this.pending].find(([, p]) => p.id === data.id)?.[0];
        if (key === undefined) return;
        if ('error' in data) console.error(data.error);
        this.settle(key, 'record' in data ? data.record : null);
      };
      worker.onerror = () => {
        // It cannot load: what it owes and all that follows is worked out here.
        worker.terminate();
        this.worker = null;
        void this.workHere();
      };
      return worker;
    } catch {
      return null;
    }
  }

  /** What is pending, on this thread, a portion at a time. */
  private async workHere(): Promise<void> {
    if (this.working) return;
    this.working = true;
    for (let first = this.pending.entries().next().value; first; first = this.pending.entries().next().value) {
      const [key, { id, request }] = first;
      const wanted = (): boolean => this.pending.get(key)?.id === id;
      let record: BlendRecord | null = null;
      try {
        const { blendRunOf } = await withDictionaries(['engines', 'presets', 'systems', 'engine-records', 'gearbox-records'], () => import('../../data/brake-blend.ts'));
        const run = blendRunOf(request);
        do await pause();
        while (wanted() && !run.advance(HERE_MS));
        if (wanted()) record = run.finish();
      } catch (error) {
        console.error(error);
      }
      if (wanted()) this.settle(key, record);
    }
    this.working = false;
  }
}
