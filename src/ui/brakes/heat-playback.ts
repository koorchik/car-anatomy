// The time of a heat run on the screen: it goes through the record at the pace of the mode, waits at the end of a part until
// the rest is here, stops where the car has stopped, and goes on from there only when the visitor lets the car stand. Pure:
// the scene draws the record's own moments at `at`, and the test compares them.

import { heatDuration, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import type { TimeMode } from '../../shell/section.ts';
import type { HeatRunKind } from './heat-setup.ts';

/** Seconds of a run in one of the screen's in the mode 'Readable': a row of stops, a descent or eight laps take about half a minute. */
export const READABLE_PACE: Readonly<Record<HeatRunKind, number>> = { stops: 4, descent: 40, laps: 15 };
/** The quarter of an hour of the stand goes sixty times faster in every mode but the slow motion, which slows this down as well. */
export const STAND_PACE = 60;

/**
 * ready: at the start; playing; paused by the visitor; stopped: the run is over and the car has just come to a halt; done:
 * it has stood as long as the record goes.
 */
export type PlaybackState = 'ready' | 'playing' | 'paused' | 'stopped' | 'done';

export class HeatPlayback {
  state: PlaybackState = 'ready';
  at = 0;
  private end = 0;
  private halt = Infinity;

  /**
   * A record, or the first part of one: then its last moment is not the run's. A part that ends before the moment shown is
   * refused, or a pad changed on the sixth lap would throw the visitor back to the first: false, and the record of before
   * plays on until the whole one is here.
   */
  load(record: HeatRecord, whole: boolean): boolean {
    if (!whole && this.at > heatDuration(record)) return false;
    const halt = whole ? (record.result.standsAt ?? heatDuration(record)) : Infinity;
    // Another pad or tyre makes the run a little longer or shorter: the car that stood still stands.
    const stood = this.at - this.halt;
    if (stood >= 0 && this.state !== 'ready' && Number.isFinite(this.halt)) this.at = Number.isFinite(halt) ? halt + stood : this.at;
    else if (whole) this.at = Math.min(this.at, halt);
    this.halt = halt;
    this.end = heatDuration(record);
    this.at = Math.min(this.at, this.end);
    return true;
  }

  restart(state: PlaybackState): void {
    this.at = 0;
    this.state = state;
  }

  /** What it does now, to be put back over the same record. */
  keep(): () => void {
    const { state, at, end, halt } = this;
    return () => Object.assign(this, { state, at, end, halt });
  }

  /** The car stands: the run is over at this moment. */
  get standing(): boolean {
    return this.at >= this.halt;
  }

  /** How many seconds of the run pass in one of the screen's now. */
  pace(run: HeatRunKind, mode: TimeMode, factor: number): number {
    // On the edge the stand is what comes next.
    if (this.standing) return STAND_PACE * (mode === 'slowdown' ? factor : 1);
    return mode === 'slowdown' ? factor : mode === 'real' ? 1 : READABLE_PACE[run];
  }

  /** Moves on by `seconds` of the run; gives how many it went. */
  advance(seconds: number): number {
    if (this.state !== 'playing') return 0;
    const from = this.at;
    const stop = from < this.halt ? Math.min(this.halt, this.end) : this.end;
    this.at = Math.min(stop, from + seconds);
    if (this.at >= this.end && this.at > this.halt) this.state = 'done';
    else if (this.at >= this.halt && from < this.halt) this.state = 'stopped';
    return this.at - from;
  }

  /** The big button. */
  toggle(): void {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'done') this.restart('playing');
    else this.state = 'playing';
  }

  /** Straight to the end of the run, and on. False while the rest of it is still being worked out. */
  stand(): boolean {
    if (!Number.isFinite(this.halt)) return false;
    this.at = this.halt;
    this.state = 'playing';
    return true;
  }

  /** The visitor put the time there: what played plays on. */
  seek(t: number): void {
    this.at = Math.min(this.end, Math.max(0, t));
    if (this.state !== 'playing') this.state = this.at >= this.end && this.at > this.halt ? 'done' : 'paused';
  }

  /** The moment of another record that stands beside this one: the same time of the run, the same time of the stand. */
  beside(other: HeatRecord): number {
    const halt = other.result.standsAt ?? heatDuration(other);
    return this.standing ? halt + (this.at - this.halt) : Math.min(this.at, halt);
  }
}
