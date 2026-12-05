// The gearbox plan's tests of the drivetrain's sound. Test 6 (stage K4): the crunch of a synchroniser forced through
// sounds at the skipping rate of the dog teeth. Test 7 (stage K3a): the engine on its drivetrain sounds
// sane through a whole drive, pull-away, every upshift, braking with downshifts and idle, as the worklet renders it,
// at the usual step and at the coarse one the audio thread falls back to when it runs short of time.

import { describe, expect, it } from 'vitest';
import { peak, renderDrive, type DriveRender } from '../scripts/render-audio.ts';
import { renderGearSound } from '../src/audio/gear-voice.ts';
import { LAB_SYNCHRO, runSynchroLab } from '../src/drivetrain/synchro.ts';

const FS = 48000;

function finite(x: Float32Array): boolean {
  for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i]!)) return false;
  return true;
}

describe('7. the sound is sound', () => {
  const drives = new Map<number, DriveRender>();
  const drive = (step: number): DriveRender => {
    let d = drives.get(step);
    if (!d) drives.set(step, (d = renderDrive('bmw-m3-e30', { downshift: true, idleS: 1.5, topS: 2, endIdleS: 1 }, step)));
    return d;
  };

  it('BMW M3 E30: pull-away, 1→5, braking with 5→2, idle: no NaN, peak at most 1, heard all the way', () => {
    const d = drive(16);
    expect(d.story.done).toBe(true);
    expect(d.story.shifts.map((s) => `${s.from}→${s.to}`)).toEqual(['1→2', '2→3', '3→4', '4→5']);
    expect(finite(d.l) && finite(d.r)).toBe(true);
    expect(Math.max(peak(d.l), peak(d.r))).toBeLessThanOrEqual(1);
    // Every second of it is heard: the engine never fell silent or stalled on the way.
    for (let s = 0; s + FS <= d.l.length; s += FS) expect(peak(d.l.subarray(s, s + FS)), `second ${s / FS}`).toBeGreaterThan(0.01);
    // The downshifts happened while the car slowed, and after each the clutch locked the engine to the lower gear: before
    // the next one was asked for, the engine turned as the driven wheels turn it through that gear (to 3 %; under the
    // brakes the wheels turn slower than the road runs).
    const downs = d.story.downshifts;
    expect(downs.map((s) => s.shift)).toEqual(['5→4', '4→3', '3→2']);
    const { cd } = d.story;
    const rpmIn = (gear: string, wheel: number): number => (wheel * cd.axle.ratio * cd.gears.find((g) => g.name === gear)!.ratio * 30) / Math.PI;
    const block = 128 / FS;
    downs.forEach(({ shift, t }, k) => {
      const to = shift.split('→')[1]!;
      const from = Math.round(t / block);
      const until = k + 1 < downs.length ? Math.round(downs[k + 1]!.t / block) : d.rpm.length;
      let best = Infinity;
      for (let i = from; i < until; i++) if (d.wheel[i]! > 5) best = Math.min(best, Math.abs(d.rpm[i]! / rpmIn(to, d.wheel[i]!) - 1));
      expect(best, shift).toBeLessThan(0.03);
      expect(d.speed[until - 1]!, shift).toBeLessThan(d.speed[from]!);
    });
  }, 120_000);

  it('the coarse step (32 samples) drives the same car: as sound, and to the same top speed within 2 %', () => {
    const fine = drive(16);
    const coarse = drive(32);
    expect(coarse.story.done).toBe(true);
    expect(finite(coarse.l) && finite(coarse.r)).toBe(true);
    expect(Math.max(peak(coarse.l), peak(coarse.r))).toBeLessThanOrEqual(1);
    expect(coarse.story.topSpeed).toBeGreaterThan(fine.story.topSpeed * 0.98);
    expect(coarse.story.topSpeed).toBeLessThan(fine.story.topSpeed * 1.02);
  }, 120_000);
});

describe('6. the crunch', () => {
  // The lab's synchroniser with a 100° roof, which breaks the blocking inequality: the sleeve skips over the dog teeth
  // from the start of the shift until the knocks have brought the speeds together.
  const OUT = (6000 * Math.PI) / 30 / 2.05;
  const run = runSynchroLab({
    def: { ...LAB_SYNCHRO, chamfer: 50 }, forceN: 600, inputInertia: 0.01, ratio: 1.3, outputOmega: OUT, inputOmega: OUT * 2.05,
    spinLoss: { a: 1, b: 0 }, dragScale: 1,
  });
  const fs = 48000;
  // The lab samples at 20 kHz; the voice takes a state every 16 samples of 48 kHz, as in the worklet.
  const every = 16;
  const steps = Math.floor((run.length * run.dt * fs) / every);
  const frameAt = (i: number) => Math.min(run.length - 1, Math.round((i * every) / fs / run.dt));
  const audio = renderGearSound((i, into) => {
    into.crunchHz = run.crunchHz[frameAt(i)]!;
  }, steps, every, fs);

  /** The period of the strongest repetition in a window, Hz: the lag of the autocorrelation's highest peak. */
  function pitch(from: number, length: number, lo: number, hi: number): number {
    let best = 0;
    let bestLag = 0;
    for (let lag = Math.floor(fs / hi); lag <= Math.ceil(fs / lo); lag++) {
      let sum = 0;
      let a2 = 0;
      let b2 = 0;
      for (let k = from - lag / 2; k < from + length - lag / 2; k++) {
        const a = audio[Math.round(k)]!;
        const b = audio[Math.round(k) + lag]!;
        sum += a * b;
        a2 += a * a;
        b2 += b * b;
      }
      const r = sum / Math.sqrt(a2 * b2 + 1e-24);
      if (r > best) {
        best = r;
        bestLag = lag;
      }
    }
    return fs / bestLag;
  }

  it('sounds at z·|Δω|/2π of the slip, to 3 %, and the pitch falls with the slip', () => {
    const windows = [0.05, 0.15, 0.25, 0.35];
    const heard: number[] = [];
    for (const t of windows) {
      const expected = run.crunchHz[Math.round(t / run.dt)]!;
      expect(expected).toBeGreaterThan(0);
      // Four periods round the moment: the pitch slides by about a percent over them.
      const length = Math.round((4 * fs) / expected);
      const f = pitch(Math.round(t * fs) - length / 2, length, expected * 0.6, expected * 1.6);
      heard.push(f);
      expect(Math.abs(f / expected - 1), `${t} s`).toBeLessThan(0.03);
    }
    for (let k = 1; k < heard.length; k++) expect(heard[k]!).toBeLessThan(heard[k - 1]!);
  });

  it('stops once the sleeve is in, and is a sound sound: no NaN, peak under 1', () => {
    let peakAll = 0;
    for (let k = 0; k < audio.length; k++) {
      expect(Number.isFinite(audio[k]!)).toBe(true);
      peakAll = Math.max(peakAll, Math.abs(audio[k]!));
    }
    expect(peakAll).toBeLessThan(1);
    expect(peakAll).toBeGreaterThan(0.05);
    const tail = audio.subarray(Math.round((run.doneS + 0.015) * fs));
    expect(peak(tail)).toBeLessThan(0.02);
  });
});
