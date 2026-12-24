// The gearbox plan's tests of the drivetrain's sound. Tests 1–5 (stage K5): the whine of the meshes, at the tooth
// frequency with its sidebands, by the law c(ε_α, ε_β) against NASA's levels, silent in the direct gear, louder loaded
// than idle, and masked by the engine near the exhaust. Test 6 (stage K4): the crunch of a synchroniser forced through
// sounds at the skipping rate of the dog teeth. Test 7 (stage K3a): the engine on its drivetrain sounds
// sane through a whole drive, pull-away, every upshift, braking with downshifts and idle, as the worklet renders it,
// at the usual step and at the coarse one the audio thread falls back to when it runs short of time. Then the tyres'
// voice (drivetrains plan, stage V10a): louder with the slip power, silent without slip, and heard in «Їзда» alone.

import { describe, expect, it } from 'vitest';
import { peak, renderDrive, rmsDb, type DriveRender } from '../scripts/render-audio.ts';
import { renderGearSound } from '../src/audio/gear-voice.ts';
import { LAB_SYNCHRO, runSynchroLab } from '../src/drivetrain/synchro.ts';
import { ERROR_UM, GEAR_MARGIN_DB, WHINE_GAIN, helixGainDb, whineFactor, type MeshWhine } from '../src/drivetrain/gear-whine.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { GEAR_TRIM } from '../src/audio/gear-trim.ts';
import { dbA, launchRun, meshOrders, orderSpectrum, pullDb, secondGearPull, WHINING_CARS } from '../scripts/gear-sound.ts';
import type { DriveStory } from '../src/drivetrain/drive-story.ts';
import { EngineSynth, synthConfig } from '../src/audio/synth.ts';
import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { Degrees, Hertz, KilogramSquareMetres, MetresPerS, NewtonMetres, NewtonMetreSecondsPerRad, Newtons, Radians, RadPerS, Seconds, Watts } from '../src/shared/units.ts';
import { VehicleLoad, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { TYRE_GAIN, TyreVoice, tyreLevel } from '../src/audio/tyre-voice.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { newTyreSlip, tyreSlip } from '../src/vehicle/tyre-slip.ts';
import { chassisFromCore } from '../src/suspension/chassis-core.ts';
import { FreeCar } from '../src/suspension/free-car.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';

const FS = 48000;

function finite(x: Float32Array): boolean {
  for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i]!)) return false;
  return true;
}

describe('7. the sound is sound', () => {
  const drives = new Map<number, DriveRender>();
  const drive = (step: number): DriveRender => {
    let d = drives.get(step);
    if (!d) drives.set(step, (d = renderDrive('bmw-m3-e30', { downshift: true, idleS: Seconds(1.5), topS: Seconds(2), endIdleS: Seconds(1) }, step)));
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
    def: { ...LAB_SYNCHRO, chamfer: Degrees(50) }, forceN: Newtons(600), inputInertia: KilogramSquareMetres(0.01), ratio: 1.3, outputOmega: RadPerS(OUT), inputOmega: RadPerS(OUT * 2.05),
    spinLoss: { a: NewtonMetres(1), b: NewtonMetreSecondsPerRad(0) }, dragScale: 1,
  });
  const fs = 48000;
  // The lab samples at 20 kHz; the voice takes a state every 16 samples of 48 kHz, as in the worklet.
  const every = 16;
  const steps = Math.floor((run.length * run.dt * fs) / every);
  const frameAt = (i: number) => Math.min(run.length - 1, Math.round((i * every) / fs / run.dt));
  const audio = renderGearSound((i, into) => {
    into.crunchHz = Hertz(run.crunchHz[frameAt(i)]!);
  }, steps, every, Hertz(fs));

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

const E30 = 'bmw-m3-e30';
const db = (x: number): number => 20 * Math.log10(x);

describe('1. the whine sounds at the tooth frequency z·n/60, with sidebands at the shaft rate', () => {
  // The E30's pull in second, the gears alone, round 5000 rpm: the constant-mesh pair turns with the input shaft (order
  // z = 23 of the crank), the pair of second with the layshaft (22·23/38).
  const pull = secondGearPull(E30, { part: 'gears' });
  const rpm = 5000;
  const spectrum = orderSpectrum(pull.render, pull.from, pull.to, rpm);
  const bin = spectrum.binOrder;
  /** The strongest order within ±half of `around`, scanned at a quarter of a bin. */
  const peakNear = (around: number, half: number): { order: number; amp: number } => {
    let best = { order: around, amp: 0 };
    for (let o = around - half; o <= around + half; o += bin / 4) {
      const amp = spectrum.at(o);
      if (amp > best.amp) best = { order: o, amp };
    }
    return best;
  };
  const meshes = meshOrders(E30, '2');
  const constant = meshes.find((m) => m.label.startsWith('input-main'))!;
  const second = meshes.find((m) => m.label.startsWith('counter-2'))!;

  it('the loaded meshes peak at their tooth orders to a bin: 23 and 22·23/38 of the crank, at z·n/60 Hz', () => {
    expect(constant.order).toBeCloseTo(23, 9);
    expect(second.order).toBeCloseTo((22 * 23) / 38, 9);
    for (const m of [constant, second]) {
      const p = peakNear(m.order, 0.4);
      expect(Math.abs(p.order - m.order), m.label).toBeLessThanOrEqual(bin);
      // As frequencies at the moment: z·n/60 with n the turning shaft's speed.
      expect(Math.abs((p.order * rpm) / 60 - (m.order * rpm) / 60)).toBeLessThanOrEqual((bin * rpm) / 60);
    }
  });

  it('the constant-mesh tone has sidebands one input-shaft order either side, about 26 dB under it (m = 0.1)', () => {
    expect(constant.shaft).toBeCloseTo(1, 9);
    const tone = peakNear(constant.order, 0.25).amp;
    // The lower one: the upper one shares its order with the idle fourth pair's lower sideband (24.02).
    const side = peakNear(constant.order - constant.shaft, 0.25);
    expect(Math.abs(side.order - (constant.order - constant.shaft))).toBeLessThanOrEqual(bin);
    const gap = spectrum.at(constant.order - constant.shaft / 2);
    expect(db(side.amp / gap)).toBeGreaterThan(10);
    expect(db(side.amp / tone)).toBeGreaterThan(-32);
    expect(db(side.amp / tone)).toBeLessThan(-20);
  });
});

describe('2. straight teeth against helical ones', () => {
  // NASA TM-106511, figures 7 and 8 (research §18.1): composite sound power at nine speed and torque points, dB, read off
  // an enlarged scan to about 0.3 dB. The contact ratios are those TM-106647, table 1, gives for the same gears.
  const NASA: Array<{ name: string; epsAlpha: number; epsBeta: number; levels: number[] }> = [
    { name: 'spur baseline', epsAlpha: 1.43, epsBeta: 0, levels: [84.6, 84.7, 85.6, 85.8, 87.1, 87.5, 93.5, 92.2, 90.8] },
    { name: 'helical 20°', epsAlpha: 1.38, epsBeta: 1.25, levels: [73, 74.1, 75.8, 78.2, 76.7, 74.9, 90.4, 86, 83.5] },
    { name: 'helical 27°', epsAlpha: 1.37, epsBeta: 1.76, levels: [70.5, 71.5, 72.5, 73.9, 74, 73, 80.5, 79.6, 78.4] },
    { name: 'helical HCR 34°', epsAlpha: 2.12, epsBeta: 2.25, levels: [65.1, 65.4, 66.9, 71.5, 70.2, 69, 76.7, 75.7, 76.3] },
  ];
  const mean = (x: number[]): number => x.reduce((a, b) => a + b, 0) / x.length;

  it("c(ε_α, ε_β) gives NASA's three helical sets against the spur baseline to 1 dB, and the high-contact spur set 2 dB", () => {
    const base = NASA[0]!;
    for (const set of NASA.slice(1)) {
      const measured = mean(set.levels) - mean(base.levels);
      const law = db(whineFactor(set.epsAlpha, set.epsBeta) / whineFactor(base.epsAlpha, base.epsBeta));
      expect(Math.abs(law - measured), set.name).toBeLessThanOrEqual(1);
    }
    // The spur pair at ε_α 2.1 is about 2 dB quieter than at 1.43 (research §18.1).
    expect(Math.abs(db(whineFactor(2.1, 0) / whineFactor(1.43, 0)) + 2)).toBeLessThanOrEqual(1);
  });

  it('demonstration 5 on the E30: «Лише коробка», the pull in second, and straight teeth are at least 8 dB louder', () => {
    const helical = pullDb(secondGearPull(E30, { part: 'gears' }));
    const straight = pullDb(secondGearPull(E30, { part: 'gears', spur: true }));
    // NASA's helical set with an overlap of 1.25 is 8.8 dB under the spur one; this pair's is 1.17, so a little less.
    expect(straight - helical).toBeGreaterThanOrEqual(8);
    // The demonstration's own figure from the shift matrix agrees with the rendered sound to 1.5 dB.
    const box = buildCarDrive(E30).box;
    expect(Math.abs(-helixGainDb(box, '2', NewtonMetres(230)) - (straight - helical))).toBeLessThan(1.5);
  }, 60_000);
});

/** The whine's states the voice got through a drive, every 128 samples, with the gear that held. */
interface Heard {
  gear: string;
  rpm: number;
  hz: number[];
  level: number[];
}

describe('3–5. the direct gear, idle meshes, reverse and the engine on top', () => {
  // One drive through every gear with the gears alone, and the same with the engine alone, by the exhaust.
  const heard: Heard[] = [];
  const record = (story: DriveStory): boolean => {
    const load = story.load;
    const w: MeshWhine | null = load.whine ? load.whine.out : null;
    if (w) heard.push({ gear: load.control.gearIn(load.vehicle.solver), rpm: story.sim.rpm, hz: Array.from(w.hz), level: Array.from(w.level) });
    return story.phase === 'brake';
  };
  const gears = renderDriveHeard(record, 'gears');
  const engine = renderDriveHeard(() => false, 'engine');
  const trim = GEAR_TRIM[E30] ?? 1;

  it('3. the direct fifth carries no torque through any mesh: every tone stays at its idle level, 14 dB and more under fourth', () => {
    const fifth = heard.filter((h) => h.gear === '5');
    expect(fifth.length).toBeGreaterThan(100);
    for (const h of fifth) {
      h.level.forEach((level, j) => {
        const idle = WHINE_GAIN * trim * 2 * Math.PI * h.hz[j]! * ERROR_UM * 1e-6;
        expect(level / idle).toBeCloseTo(1, 6);
      });
    }
    // Fourth and fifth over the same engine speeds, so the tones sit at the same frequencies.
    const band = (gear: number): number => {
      const { from, to } = segment(gears, gear);
      let sum = 0;
      let n = 0;
      for (let b = Math.ceil(from / 128); b < Math.floor(to / 128); b++) {
        if (gears.rpm[b]! < 4500 || gears.rpm[b]! > 5500) continue;
        for (let i = b * 128; i < (b + 1) * 128; i++) sum += gears.l[i]! ** 2;
        n += 128;
      }
      expect(n, `gear ${gear} passes 4500–5500 rpm`).toBeGreaterThan(FS / 4);
      return 10 * Math.log10(sum / n);
    };
    expect(band(4) - band(5)).toBeGreaterThan(14);
  });

  it('4. a mesh is louder loaded than idle: the pair of second in second against the same pair in third', () => {
    const box = buildCarDrive(E30).box;
    const j = box.meshes.findIndex((m) => m.a === 'counter-2');
    // The transmission error, level over tooth frequency, at full throttle in each gear.
    const te = (gear: string): number => {
      const xs = heard.filter((h) => h.gear === gear && h.rpm > 4000).map((h) => h.level[j]! / h.hz[j]!);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(db(te('2') / te('3'))).toBeGreaterThan(12);
  });

  it('4. reverse, straight-cut and loaded, whines louder than first on the same pull-away', () => {
    const reverse = launchRun(E30, { part: 'gears' }, 'R');
    const first = launchRun(E30, { part: 'gears' }, '1');
    expect(reverse.speed).toBeLessThan(-1);
    expect(first.speed).toBeGreaterThan(1);
    expect(rmsDb(reverse.l, reverse.from) - rmsDb(first.l, first.from)).toBeGreaterThan(10);
  }, 60_000);

  it(`5. by the exhaust the gears stay at least 15 dBA under the engine in every gear (${GEAR_MARGIN_DB} dBA on the pull in second)`, () => {
    for (let gear = 1; gear <= 5; gear++) {
      const { from, to } = segment(gears, gear);
      expect(dbA(gears.l, from, to) - dbA(engine.l, from, to), `gear ${gear}`).toBeLessThan(-15);
    }
    const second = segment(gears, 2);
    expect(Math.abs(dbA(gears.l, second.from, second.to) - dbA(engine.l, second.from, second.to) + GEAR_MARGIN_DB)).toBeLessThan(0.5);
  });

  it.each(WHINING_CARS)('5. %s: under the hood and in the cabin the gears take a larger share than by the exhaust, the largest in the cabin', (id) => {
    const margin = (listen: 'bay' | 'cabin'): number =>
      pullDb(secondGearPull(id, { part: 'gears', listen })) - pullDb(secondGearPull(id, { part: 'engine', listen }));
    const bay = margin('bay');
    const cabin = margin('cabin');
    // A decibel more, to a tenth: the 992's boosted engine under the hood leaves it 0.99.
    expect(bay).toBeGreaterThan(-GEAR_MARGIN_DB + 0.95);
    expect(cabin).toBeGreaterThan(bay);
    // Still under the engine: SMT measured a mature electric car's gear orders at the driver's ear more than 20 dBA
    // under the total noise with only the road to mask them (research §18.1); an engine running masks them further.
    expect(Math.max(bay, cabin)).toBeLessThan(-20);
  }, 120_000);
});

describe('the whine leaves with the car', () => {
  it('taken off the crank while revving, the gears fall silent instead of holding their last tone', () => {
    const car = carById(E30)!;
    const cd = buildCarDrive(E30);
    const synth = new EngineSynth(synthConfig(buildEngine(engineById(car.engine)!)), Hertz(FS));
    synth.engineLevel = 0;
    synth.sim.attach(new LoadedCrank(cd.map, new VehicleLoad(vehicleLoadSpec(cd))));
    synth.sim.start();
    const l = new Float32Array(128);
    const r = new Float32Array(128);
    const level = (seconds: number): number => {
      let sum = 0;
      let n = 0;
      for (let b = 0; b < (seconds * FS) / 128; b++) {
        synth.process(l, r);
        for (const x of l) sum += x * x;
        n += 128;
      }
      return 10 * Math.log10(sum / n + 1e-30);
    };
    level(1.5);
    synth.sim.pedal = 0.6;
    const revving = level(1);
    expect(revving).toBeGreaterThan(-70);
    // The table and the engine pages run the engine free: no load, no gearSound(), so no gears to hear.
    synth.sim.attach(null);
    level(0.5);
    expect(level(1)).toBeLessThan(revving - 60);
  });
});

describe("the tyres' voice (stage V10a)", () => {
  /** The voice alone on wheels sliding steadily with these powers, W, and speeds, m/s, once it has settled. */
  const steady = (powerW: number[], speed: number[], seconds = 2): { l: Float32Array; r: Float32Array } => {
    const voice = new TyreVoice(Hertz(FS));
    const slip = newTyreSlip();
    slip.powerW.set(powerW);
    slip.speed.set(speed);
    const settle = FS / 4;
    const l = new Float32Array(seconds * FS);
    const r = new Float32Array(seconds * FS);
    for (let i = -settle; i < l.length; i++) {
      if ((i + settle) % 16 === 0) voice.set(slip, 16);
      if (!voice.idle) voice.next();
      if (i >= 0) {
        l[i] = voice.left;
        r[i] = voice.right;
      }
    }
    return { l, r };
  };
  const rms = (x: Float32Array): number => Math.sqrt(x.reduce((sum, y) => sum + y * y, 0) / x.length);

  it('rises with the slip power from ten watts to a burnout, whatever the slip speed, by its own law to 1 dB', () => {
    for (const speed of [0.1, 1, 10]) {
      let before = 0;
      for (const P of [10, 100, 300, 1000, 3000, 10_000, 30_000, 100_000]) {
        const { l, r } = steady([P, 0, 0, 0], [speed, 0, 0, 0]);
        const level = Math.hypot(rms(l), rms(r));
        expect(level, `${P} W at ${speed} m/s`).toBeGreaterThan(before * 1.05);
        expect(Math.abs(db(level / (TYRE_GAIN * tyreLevel(Watts(P))))), `${P} W at ${speed} m/s`).toBeLessThan(1);
        before = level;
      }
    }
  }, 60_000);

  it('is silent at zero slip, to the last bit, and falls silent when the sliding stops or the car leaves', () => {
    const { l, r } = steady([0, 0, 0, 0], [0, 0, 0, 0]);
    expect(peak(l)).toBe(0);
    expect(peak(r)).toBe(0);
    for (const after of [newTyreSlip(), null]) {
      const voice = new TyreVoice(Hertz(FS));
      const slip = newTyreSlip();
      slip.powerW.fill(20_000);
      slip.speed.fill(8);
      for (let i = 0; i < FS / 2; i++) {
        if (i % 16 === 0) voice.set(i < FS / 4 ? slip : after, 16);
        voice.next();
      }
      expect(voice.idle).toBe(true);
      expect(voice.left).toBe(0);
    }
  });

  it('brightens with the slip speed at the same power', () => {
    // The mean frequency by zero crossings: a sound's own measure, with no filter of the voice in it.
    const crossings = (x: Float32Array): number => {
      let n = 0;
      for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 !== x[i]! < 0) n++;
      return (n * FS) / (2 * x.length);
    };
    const heard = [1, 3, 10, 30].map((speed) => crossings(steady([10_000, 0, 0, 0], [speed, 0, 0, 0]).l));
    for (let k = 1; k < heard.length; k++) expect(heard[k]!).toBeGreaterThan(heard[k - 1]! * 1.05);
  });

  it('comes from the side of the wheel that slides', () => {
    [1, -1, 1, -1].forEach((left, wheel) => {
      const power = [0, 0, 0, 0];
      power[wheel] = 10_000;
      const { l, r } = steady(power, [3, 3, 3, 3]);
      expect(left * db(rms(l) / rms(r)), `wheel ${wheel}`).toBeGreaterThan(5);
    });
  });

  it('the slip power is the energy the car loses: coasting in a bend either way, and with its wheels locked', () => {
    const { chassis: road, launch } = driveOf(factoryBuild(E30)).spec;
    if (road.kind !== 'road' || !launch) throw new Error('the drive has no whole chassis');
    const chassis = chassisFromCore(road.core.chassis);
    const dt = 1 / 3000;
    const m = chassis.massKg;
    /** Energy lost over `seconds` besides the road load, J, and the slip energy of the left and the right wheels, J. */
    const coast = (steer: number, brakeNm: number, settle: number, seconds: number): { lost: number; left: number; right: number } => {
      const car = new FreeCar(chassis, { tyre: road.core.tyre, radius: road.core.radius });
      car.place(0, 0, 0, 16, 0);
      car.steer = steer;
      car.bus.brakeNm.fill(brakeNm);
      const energy = (): number => {
        let e = (m * (car.u ** 2 + car.v ** 2) + chassis.inertia.izz * car.r ** 2) / 2;
        for (let i = 0; i < 4; i++) e += (car.wheelInertia[i]! * car.bus.omega[i]! ** 2) / 2;
        return e;
      };
      const slip = newTyreSlip();
      let [left, right, load] = [0, 0, 0];
      for (let t = 0; t < settle; t += dt) car.step(dt);
      const before = energy();
      for (let t = 0; t < seconds; t += dt) {
        load += roadLoadN(chassis.spec.longitudinal.roadLoad, MetresPerS(car.u), Radians(0)) * car.u * dt;
        car.step(dt);
        const P = tyreSlip(car.bus, slip).powerW;
        left += (P[0]! + P[2]!) * dt;
        right += (P[1]! + P[3]!) * dt;
      }
      return { lost: before - energy() - load, left, right };
    };
    // A brisk bend to the left and to the right, where the aligning moments take the last few per cent; then 1 s with
    // every wheel standing still.
    for (const [steer, brake, settle] of [[0.07, 0, 1.5], [-0.07, 0, 1.5], [0, 20_000, 0.3]] as const) {
      const { lost, left, right } = coast(steer, brake, settle, 1);
      const what = `steer ${steer}, brake ${brake}`;
      expect(lost, what).toBeGreaterThan(3000);
      expect((left + right) / lost, what).toBeGreaterThan(0.95);
      expect((left + right) / lost, what).toBeLessThan(1.05);
      // The outer wheels carry the bend and lose the more.
      if (steer !== 0) expect(Math.sign(right - left), what).toBe(Math.sign(steer));
    }
  }, 60_000);

  /** What the tyres add to a car's sound with the pedal at `pedal` in first: the render with them minus the same without. */
  const added = (map: LoadedCrank['map'], spec: VehicleLoadSpec, pedal: number, seconds: number): { tyres: Float32Array; powerW: number[] } => {
    const config = synthConfig(buildEngine(engineById(carById(E30)!.engine)!));
    const powerW: number[] = [];
    const [withTyres, without] = [1, 0].map((level) => {
      const synth = new EngineSynth(config, Hertz(FS));
      synth.engineLevel = 0;
      synth.whineLevel = 0;
      synth.tyreLevel = level;
      const load = new VehicleLoad(spec);
      synth.sim.attach(new LoadedCrank(map, load));
      synth.sim.startImmediately();
      load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
      const l = new Float32Array(Math.floor((seconds * FS) / 128) * 128);
      const r = new Float32Array(l.length);
      for (let i = 0; i < l.length; i += 128) {
        synth.sim.pedal = i / FS > 0.5 ? pedal : 0;
        synth.process(l.subarray(i, i + 128), r.subarray(i, i + 128));
        if (level === 1) powerW.push(load.tyreSlip()?.powerW.reduce((a, b) => a + b, 0) ?? 0);
      }
      return l;
    });
    return { tyres: withTyres!.map((x, i) => x - without![i]!), powerW };
  };

  it('in «Їзда» the E30 waits in silence, creeps off unheard and spins its tyres loud: the sound follows the power', () => {
    const d = driveOf(factoryBuild(E30));
    const floored = added(d.map, d.spec, 1, 3);
    const gentle = added(d.map, d.spec, 0.15, 3);
    // Second 1.5–3 of each: the wheels spin, or they roll.
    const from = 1.5 * FS;
    const mean = (x: number[]): number => x.slice(from / 128).reduce((a, b) => a + b, 0) / (x.length - from / 128);
    expect(mean(floored.powerW)).toBeGreaterThan(20_000);
    expect(mean(gentle.powerW)).toBeLessThan(500);
    expect(rmsDb(floored.tyres, from)).toBeGreaterThan(-25);
    expect(rmsDb(gentle.tyres, from)).toBeLessThan(rmsDb(floored.tyres, from) - 25);
    expect(peak(floored.tyres.subarray(0, 0.4 * FS))).toBeLessThan(1e-3);
    expect(finite(floored.tyres)).toBe(true);
  }, 120_000);

  it('the gearbox pages\' car makes no tyre sound: their engine and gears are heard as before, to the last bit', () => {
    const cd = buildCarDrive(E30);
    const { tyres } = added(cd.map, vehicleLoadSpec(cd), 1, 2);
    expect(peak(tyres)).toBe(0);
  }, 60_000);
});

/** The scripted drive through every gear to the brakes, heard as asked by the exhaust, with `stop` seeing every block. */
function renderDriveHeard(stop: (story: DriveStory) => boolean, part: 'gears' | 'engine'): DriveRender {
  return renderDrive(E30, { topS: Seconds(3), endIdleS: Seconds(0) }, 16, {
    prepare: (synth) => (part === 'gears' ? (synth.engineLevel = 0) : (synth.whineLevel = 0)),
    stop: (story) => stop(story) || story.phase === 'brake',
  });
}

/** The samples of the pull in a gear: from the clutch's lock in it to the lever's next move (the brakes after the top). */
function segment(d: DriveRender, gear: number): { from: number; to: number } {
  const shifts = d.story.shifts;
  const into = gear === 1 ? null : shifts[gear - 2]!;
  const out = shifts[gear - 1];
  const from = into ? Math.round(into.tLocked! * FS) : Math.round((shifts[0]!.t - 3) * FS);
  return { from, to: out ? Math.round(out.t * FS) : d.l.length };
}
