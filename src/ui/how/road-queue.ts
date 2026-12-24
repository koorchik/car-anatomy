// The runs of steps 7 to 9 worked out ahead, while the visitor reads: first the car itself, then the runs asked for, in
// the order they were asked for. A worker does it one run after another (road-runner.ts); without one the work goes in
// portions of a few milliseconds a frame (the shell's IdleQueue). A run worked out in portions is the run of one pass,
// bit for bit (road-record.ts). The last few stay, so that a switch turned back plays at once. No DOM, for the test.

import type { IdleQueue } from '../../shell/section.ts';
import { RoadRecorder, type RoadCar, type RoadRecord } from '../../vehicle/road-record.ts';
import { runOf } from './road-readings.ts';
import type { RunKey } from './road-steps.ts';

/** Milliseconds a portion takes: within the shell's own frame budget while a run plays or the visitor reads, … */
const PORTION_MS = 4;
/** … and longer for the run a visitor waits for: nothing moves on the stage then. */
const WAITED_MS = 14;
/** Records kept: the six of the first two steps, and the last few brake pedals [each up to 3 MB]. */
const KEPT = 12;

/** The same work done away from this thread. */
export interface FarRuns<C> {
  car(): Promise<C>;
  record(key: RunKey): Promise<RoadRecord>;
}

export class RoadRuns<C extends RoadCar = RoadCar> {
  /** The car, once it is built. */
  car: C | null = null;
  /** The work threw: no run will come. */
  failed = false;
  private readonly idle: IdleQueue;
  /** Fetches the car's evaluation for this thread; the evaluation itself once it is here. */
  private readonly near: () => Promise<Generator<void, C, void>>;
  private building: Generator<void, C, void> | null = null;
  private far: FarRuns<C> | null;
  private wanted: readonly RunKey[] = [];
  private waited: RunKey | null = null;
  private readonly records = new Map<RunKey, RoadRecord>();
  private work: { key: RunKey; recorder: RoadRecorder } | null = null;
  private busy = false;

  /** `building`: the car's evaluation, or what fetches it where `far` cannot do the work. */
  constructor(idle: IdleQueue, building: Generator<void, C, void> | (() => Promise<Generator<void, C, void>>), far: FarRuns<C> | null = null) {
    this.idle = idle;
    this.far = far;
    if (typeof building !== 'function') this.building = building;
    this.near = typeof building === 'function' ? building : async () => building;
  }

  /** The runs to have ready, the most wanted first, in place of the last list; `waited`: the one a visitor waits for. */
  want(keys: readonly RunKey[], waited: RunKey | null = null): void {
    this.wanted = keys;
    this.waited = waited;
    if (this.busy || this.failed || !this.next) return;
    this.busy = true;
    if (this.far) void this.ask(this.far);
    else if (this.building) this.idle.add(() => this.portion());
    else void this.here();
  }

  /** A run that is ready, or null. */
  get(key: RunKey): RoadRecord | null {
    const record = this.records.get(key) ?? null;
    if (record) {
      // The least lately used goes first.
      this.records.delete(key);
      this.records.set(key, record);
    }
    return record;
  }

  /** The run to work on now. */
  private get next(): RunKey | null {
    if (this.waited && !this.records.has(this.waited)) return this.waited;
    return this.wanted.find((key) => !this.records.has(key)) ?? null;
  }

  /** One run after another from the worker. What it cannot do this thread does from then on, and says whether it can. */
  private async ask(far: FarRuns<C>): Promise<void> {
    try {
      for (let key = this.next; key; key = this.next) {
        this.car ??= await far.car();
        this.keep(key, await far.record(key));
      }
      this.busy = false;
    } catch (error) {
      console.error(error);
      this.far = null;
      await this.here();
    }
  }

  private async here(): Promise<void> {
    try {
      this.building ??= await this.near();
      this.idle.add(() => this.portion());
    } catch (error) {
      console.error(error);
      this.failed = true;
      this.busy = false;
    }
  }

  private keep(key: RunKey, record: RoadRecord): void {
    this.records.set(key, record);
    for (const old of this.records.keys()) {
      if (this.records.size <= KEPT) break;
      if (!this.wanted.includes(old)) this.records.delete(old);
    }
  }

  /** A portion of the work; true when there is no more. */
  private portion(): boolean {
    const key = this.next;
    if (!key) return this.rest();
    try {
      if (!this.car) {
        const step = this.building!.next();
        if (step.done) this.car = step.value;
        return false;
      }
      // A run left half done for a more wanted one starts again when its turn comes: the slider has moved on by then.
      if (this.work?.key !== key) this.work = { key, recorder: new RoadRecorder(this.car, runOf(key)) };
      if (this.work.recorder.advance(key === this.waited ? WAITED_MS : PORTION_MS)) {
        this.keep(key, this.work.recorder.record);
        this.work = null;
      }
      return this.next ? false : this.rest();
    } catch (error) {
      this.failed = true;
      this.busy = false;
      throw error;
    }
  }

  private rest(): boolean {
    this.busy = false;
    return true;
  }
}
