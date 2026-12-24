// The ladder for weak devices (whole-car plan, the real-time budget; stage C6c, after the gearbox plan's coarse step of
// stage K3a): what the audio thread gives up, rung by rung, while process() takes too much of the block's time. The
// share comes from process-meter.ts once a window, whatever clock it was timed with.
//
// 1. Above half for UP_WINDOWS windows: the car's step (transmission, wheels, chassis, with the engine) goes from 16
//    samples to 32 (0.67 ms at 48 kHz), if the load on the crank is stable at it.
// 2. Above 0.8: the gears' voice keeps only the first harmonic of the whine, and the rattle is left out.
// 3. Above 0.9: the page offers to drive without the sound; muted, the main-thread copy steps the car in steps no
//    longer than the load is stable at (Drive.tick, maxStepS: 0.62–0.85 ms in the overview's cars; the plan said 1 ms).
//
// A rung comes only after the one below it has held for UP_WINDOWS windows, since each changes the share the next is
// judged by; the first window is the module compiling and does not count. A rung goes when the share has stayed under
// its DOWN share for DOWN_WINDOWS windows, so a passing spike does not cost the rest of the visit.
//
// No DOM, no Web Audio: the tests feed it shares.

import type { Hertz, Seconds } from '../shared/units.ts';

/** The rungs: 0 none, 1 the coarse step, 2 the light gear voice, 3 the offer to mute. */
export type LadderRung = 0 | 1 | 2 | 3;
/** @source sound/load-ladder */
export const TOP_RUNG: LadderRung = 3;

/** The share above which rung k + 1 comes, for UP_WINDOWS windows in a row (the plan's 50, 80 and 90 %). @source sound/load-ladder */
export const UP_SHARE: readonly number[] = [0.5, 0.8, 0.9];
/** @source sound/load-ladder */
export const UP_WINDOWS = 2;
/**
 * The share below which rung k + 1 goes, for DOWN_WINDOWS windows in a row. The coarse step at most halves the share,
 * so its return waits for well under half of UP_SHARE[0], or the two would chase each other; the voice and the offer
 * save little, so theirs sit a margin under their own UP_SHARE [estimates].
 * @source sound/load-ladder
 */
export const DOWN_SHARE: readonly number[] = [0.2, 0.6, 0.75];
/** @source sound/load-ladder */
export const DOWN_WINDOWS = 5;

export class LoadLadder {
  rung: LadderRung = 0;
  /** The highest rung so far. */
  peak: LadderRung = 0;
  private over = 0;
  private under = 0;
  private windows = 0;

  /** A window ended with this share of the block's time. True when the rung changed. */
  push(share: number): boolean {
    if (++this.windows === 1) return false;
    const r = this.rung;
    this.over = r < TOP_RUNG && share > UP_SHARE[r]! ? this.over + 1 : 0;
    this.under = r > 0 && share < DOWN_SHARE[r - 1]! ? this.under + 1 : 0;
    if (this.over >= UP_WINDOWS) this.set((r + 1) as LadderRung);
    else if (this.under >= DOWN_WINDOWS) this.set((r - 1) as LadderRung);
    else return false;
    return true;
  }

  private set(rung: LadderRung): void {
    this.rung = rung;
    if (rung > this.peak) this.peak = rung;
    this.over = 0;
    this.under = 0;
  }
}

/**
 * What the audio thread itself gives up at a rung: the synth's step and its gears' voice (the worklet, each block).
 * A load whose longest stable step is under the usual 16 samples gets 8 whatever the rung: a dual-clutch car put on
 * both axles in the car builder has shafts so stiff (0.15 ms) that 16 samples (0.36 ms at 44.1 kHz) make them diverge.
 * @source sound/load-ladder
 */
export function applyRung(synth: { stepSamples: number; lightGears: boolean }, rung: LadderRung, maxStepS: Seconds, sampleRate: Hertz): void {
  synth.stepSamples = rung >= 1 && maxStepS >= 32 / sampleRate ? 32 : maxStepS < 16 / sampleRate ? 8 : 16;
  synth.lightGears = rung >= 2;
}
