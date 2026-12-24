// Where the page of the laps against the clock gets its runs: a worker works them out lap by lap and the last few are
// kept, so a setting put back costs nothing. Where a worker cannot start, the same queue (attack-job.ts) works on the
// page's thread. stop() ends the worker with whatever it was at: the page is being left.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { Seconds } from '../../shared/units.ts';
import type { AttackLap } from '../../tyres/attack.ts';
import { buildTrack, TEST_CIRCUIT, type Track } from '../../vehicle/track.ts';
import type { AttackAnswer, AttackMessage, AttackRequest } from './attack-job.ts';

/** A run as far as it has come; the laps fill in as they are ready. */
export interface AttackResult {
  readonly request: AttackRequest;
  readonly laps: readonly AttackLap[];
  /** The lap without heat: this car's canonical one on tyres of this type. */
  readonly canonical: Seconds | null;
  readonly done: boolean;
  readonly failed: boolean;
}

type Making = { -readonly [K in keyof AttackResult]: AttackResult[K] } & { laps: AttackLap[] };

/** The runs kept: one of fifteen laps is some four megabytes. */
const KEEP = 6;

/** The circuit of the laps: the job's own, built once more here, for a message would copy it with every lap. */
let circuit: Track | null = null;
export const attackTrack = (): Track => (circuit ??= buildTrack(TEST_CIRCUIT, 1));

type Port = (message: AttackMessage) => void;

export class AttackRunner {
  private readonly kept = new Map<string, AttackResult>();
  private worker: Worker | null = null;
  private port: Port | null = null;
  private job: { id: number; result: Making; key: string; heard: (result: AttackResult) => void } | null = null;
  private next = 1;
  /** No worker can run here. */
  private alone = false;

  /** The run of `request`; `heard` is called for every lap that comes, and at once when the run is kept. It takes the place of the run asked for before. */
  ask(request: AttackRequest, heard: (result: AttackResult) => void): void {
    const key = JSON.stringify(request);
    const hit = this.kept.get(key);
    if (hit) {
      this.drop();
      // The last asked for is the last to go.
      this.kept.delete(key);
      this.kept.set(key, hit);
      heard(hit);
      return;
    }
    if (this.job?.key === key) {
      this.job.heard = heard;
      return;
    }
    this.job = { id: this.next++, key, heard, result: { request, laps: [], canonical: null, done: false, failed: false } };
    this.post({ id: this.job.id, request });
  }

  /** Ends the work and the worker; the runs that were finished stay. */
  stop(): void {
    this.drop();
    this.worker?.terminate();
    this.worker = null;
    this.port = null;
  }

  private drop(): void {
    if (this.job) this.port?.({ stop: true });
    this.job = null;
  }

  private post(message: AttackMessage): void {
    this.port ??= this.alone ? null : this.start();
    if (this.port) this.port(message);
    else void this.here();
  }

  private start(): Port | null {
    try {
      const worker = new Worker(new URL('./attack-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<AttackAnswer>) => this.hear(data);
      worker.onerror = () => {
        // A worker that cannot load: what it owes and everything after goes on this thread.
        worker.terminate();
        if (this.worker !== worker) return;
        this.worker = this.port = null;
        void this.here();
      };
      this.worker = worker;
      return (message) => worker.postMessage(message);
    } catch {
      return null;
    }
  }

  /** The queue on the page's thread. */
  private async here(): Promise<void> {
    this.alone = true;
    try {
      const { serveAttack } = await withDictionaries(['engines', 'presets', 'systems', 'lubrication', 'engine-records', 'gearbox-records'], () => import('./attack-job.ts'));
      this.port ??= serveAttack((answer) => this.hear(answer));
      if (this.job) this.port({ id: this.job.id, request: this.job.result.request });
    } catch (error) {
      if (this.job) this.hear({ id: this.job.id, error: String(error) });
    }
  }

  private hear(answer: AttackAnswer): void {
    const { job } = this;
    if (!job || job.id !== answer.id) return;
    const { result } = job;
    if ('lap' in answer) result.laps.push({ ...answer.lap, trace: { ...answer.lap.trace, track: attackTrack() } });
    else if ('canonical' in answer) result.canonical = answer.canonical;
    else {
      this.job = null;
      if ('error' in answer) {
        result.failed = true;
        console.error(answer.error);
      } else {
        result.done = true;
        if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
        this.kept.set(job.key, result);
      }
    }
    job.heard(result);
  }
}
