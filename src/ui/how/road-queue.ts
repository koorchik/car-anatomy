// The runs of steps 7 to 9 worked out ahead, a few milliseconds a frame (the shell's IdleQueue), while the visitor
// reads: first the car itself, built in the portions its evaluation yields, then the runs asked for, in the order they
// were asked for. A run worked out in portions is the run of one pass, bit for bit (road-record.ts). The last few stay,
// so that a switch turned back plays at once. No DOM, for the test.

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

export class RoadRuns<C extends RoadCar = RoadCar> {
  /** The car, once it is built. */
  car: C | null = null;
  /** The work threw: no run will come. */
  failed = false;
  private readonly idle: IdleQueue;
  private readonly building: Generator<void, C, void>;
  private wanted: readonly RunKey[] = [];
  private waited: RunKey | null = null;
  private readonly records = new Map<RunKey, RoadRecord>();
  private work: { key: RunKey; recorder: RoadRecorder } | null = null;
  private queued = false;

  constructor(idle: IdleQueue, building: Generator<void, C, void>) {
    this.idle = idle;
    this.building = building;
  }

  /** The runs to have ready, the most wanted first, in place of the last list; `waited`: the one a visitor waits for. */
  want(keys: readonly RunKey[], waited: RunKey | null = null): void {
    this.wanted = keys;
    this.waited = waited;
    if (this.queued || this.failed || !this.next) return;
    this.queued = true;
    this.idle.add(() => this.portion());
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

  /** A portion of the work; true when there is no more. */
  private portion(): boolean {
    const key = this.next;
    if (!key) return this.rest();
    try {
      if (!this.car) {
        const step = this.building.next();
        if (step.done) this.car = step.value;
        return false;
      }
      // A run left half done for a more wanted one starts again when its turn comes: the slider has moved on by then.
      if (this.work?.key !== key) this.work = { key, recorder: new RoadRecorder(this.car, runOf(key)) };
      if (this.work.recorder.advance(key === this.waited ? WAITED_MS : PORTION_MS)) {
        this.records.set(key, this.work.recorder.record);
        this.work = null;
        for (const old of this.records.keys()) {
          if (this.records.size <= KEPT) break;
          if (!this.wanted.includes(old)) this.records.delete(old);
        }
      }
      return this.next ? false : this.rest();
    } catch (error) {
      this.failed = true;
      this.queued = false;
      throw error;
    }
  }

  private rest(): boolean {
    this.queued = false;
    return true;
  }
}
