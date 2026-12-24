// Where the drivetrains section gets its K2 runs (stage V2c1): a worker works them out (drive-layout/k2-runs-worker.ts)
// and the answers are kept by the description of the run (k2Key), so a lane, a surface or a height of the centre of mass
// seen before costs nothing. Where a worker cannot start, the same run goes on the page's thread in portions, in a chunk
// of its own, after the dictionaries its modules name.
//
// A race asks for all its lanes at once (race, stage V5c). Two workers share them where the machine has the threads, and
// a lane still queued for a race nobody waits for any more is left out, so a slider moved twice costs one race and a part.
// A worker without a run for a while ends (worker-jobs.ts): the records are the page's, and the next run starts another.

import type { K2Request, K2RunRequest } from '../../data/k2-car.ts';
import type { K2Record } from '../../drive-layout/k2-record.ts';
import type { CircleRun } from '../../drive-layout/k2-runs.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { WorkerJobs } from '../../shared/worker-jobs.ts';

/** The runs kept: four lanes on two surfaces at three heights; a launch on snow is up to a megabyte. */
const KEEP = 24;

const pause = (): Promise<void> => new Promise((done) => setTimeout(done));

/** The key of a request, in one order of its fields: the same description, the same run. */
export const k2Key = ({ car, lane, design, figures: f = {}, splitFront, surfaceMu, devices, lockCentre, centreClutch, lashScale, brakes, sideSplit, mode, sized, tyresOf, run = {} }: K2Request): string => {
  // What most requests do not have, by name: absent, it leaves the key as it was.
  const more = inOrder({ design, lashScale, brakes, sideSplit, mode, sized, tyresOf }) as unknown[];
  return JSON.stringify([car, lane, lane === 'split' ? splitFront : null, f.massKg, f.frontShare, f.cgHeightM, surfaceMu, inOrder(devices), lockCentre, centreClutch, runKey(run), ...(more.length ? [more] : [])]);
};

/** Plain data with every object as its pairs in the order of their names, and without the fields left undefined. */
const inOrder = (v: unknown): unknown =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.entries(v)
        .filter(([, x]) => x !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, x]) => [k, inOrder(x)])
    : v;

/** A run's changes to its protocol, in one order of their names. */
const runKey = (run: K2RunRequest): unknown => {
  const { kind = 'launch', step, ...rest } = run as Partial<CircleRun>;
  return [kind, step && [step.atS, step.pedal, step.hands, ...(step.pullG === undefined ? [] : [step.pullG])], step === null, Object.entries(rest).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))];
};

/** Threads a machine must have for a second worker: the page, the 3D and another worker of the section want theirs. */
const SECOND_WORKER_FROM = 6;

/** A run left out because the race that wanted it gave way to another. */
export class K2Dropped extends Error {}

interface Job {
  key: string;
  request: K2Request;
  resolve: (r: K2Record) => void;
  reject: (e: Error) => void;
}

/** A worker and whether it is at a run: it gets one at a time, so that what waits can still be dropped. */
interface Slot {
  readonly jobs: WorkerJobs<{ request: K2Request }, K2Record>;
  busy: boolean;
}

export class K2Runner {
  private readonly slots: Slot[] = [];
  private readonly queue: Job[] = [];
  private readonly kept = new Map<string, Promise<K2Record>>();

  get(request: K2Request): Promise<K2Record> {
    const key = k2Key(request);
    const hit = this.kept.get(key);
    if (hit) {
      // The last asked for is the last to go.
      this.kept.delete(key);
      this.kept.set(key, hit);
      return hit;
    }
    const job = this.run(key, request);
    // A failed job is not kept: the next request tries again.
    job.catch(() => {
      if (this.kept.get(key) === job) this.kept.delete(key);
    });
    if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(key, job);
    return job;
  }

  /**
   * The lanes of one race, in the order asked, the first first; `done` counts them as they come. Runs that still wait for a
   * worker and are not among them were another race's: they are dropped, and their promises fail with K2Dropped.
   */
  race(requests: readonly K2Request[], done: (count: number) => void = () => {}): Promise<K2Record[]> {
    const wanted = new Set(requests.map(k2Key));
    for (const job of this.queue.splice(0).filter((j) => wanted.has(j.key) || this.drop(j))) this.queue.push(job);
    let count = 0;
    return Promise.all(
      requests.map((r) =>
        this.get(r).then((record) => {
          done(++count);
          return record;
        }),
      ),
    );
  }

  /** False, for the filter above. */
  private drop(job: Job): false {
    this.kept.delete(job.key);
    job.reject(new K2Dropped(job.key));
    return false;
  }

  private run(key: string, request: K2Request): Promise<K2Record> {
    return new Promise<K2Record>((resolve, reject) => {
      this.queue.push({ key, request, resolve, reject });
      this.feed();
    }).catch((error: unknown) => {
      if (error instanceof K2Dropped) throw error;
      return this.here(request);
    });
  }

  /** The run on this thread, a portion at a time. */
  private async here(request: K2Request): Promise<K2Record> {
    const { anyK2RunOf } = await withDictionaries(['engine-common', 'engine-records', 'gearbox-records'], () => import('../../data/k2-electric.ts'));
    const run = anyK2RunOf(request);
    do await pause();
    while (!run.advance());
    return run.record;
  }

  /** Gives waiting runs to free workers, and takes another while there is more to do than there are workers. */
  private feed(): void {
    while (this.queue.length) {
      const slot = this.slots.find((s) => !s.busy) ?? this.another();
      if (!slot) return;
      const { request, resolve, reject } = this.queue.shift()!;
      slot.busy = true;
      const free = (): void => {
        slot.busy = false;
        this.feed();
      };
      const answer = slot.jobs.ask({ request });
      answer.then(resolve, reject);
      answer.then(free, free);
    }
  }

  /** Another worker, or null while the machine has no room for one. */
  private another(): Slot | null {
    const most = (globalThis.navigator?.hardwareConcurrency ?? 1) >= SECOND_WORKER_FROM ? 2 : 1;
    if (this.slots.length >= most) return null;
    const slot: Slot = { jobs: new WorkerJobs(() => new Worker(new URL('../../drive-layout/k2-runs-worker.ts', import.meta.url), { type: 'module' })), busy: false };
    this.slots.push(slot);
    return slot;
  }
}

/** The section's runs: the comparison page and the scenes of the layout pages ask for the same cars. */
export const k2Runs = new K2Runner();

/** The runs the scenes and the designer ask for one by one: apart from k2Runs, whose races drop what others still wait for. */
export const k2Singles = new K2Runner();
