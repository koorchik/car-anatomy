import { describe, expect, it } from 'vitest';
import { ENGINES, engineById } from '../src/data/engines.ts';
import { engineOrders, goertzel, measureOrders, type OrderRow } from '../scripts/analysis.ts';
import { peak, render, rmsDb } from '../scripts/render-audio.ts';
import { dbA } from '../scripts/gear-sound.ts';
import { EngineSynth, IMPELLER_ORDER, ROOTS_ORDER, runnerOffsets, synthConfig, turboWhistleHz, type SynthConfig } from '../src/audio/synth.ts';
import { AllPass, Biquad, Pipe, softUnclip } from '../src/audio/dsp.ts';
import { CLIP_LIMIT_DBA, clipDbA, HEADROOM_POINTS, headroomGain, loudnessFilter, measureTrim } from '../src/designer/loudness.ts';
import { evaluate } from '../src/designer/physics.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type Design, type DesignPatch } from '../src/designer/design.ts';
import { randomDesign, withLayout } from '../src/designer/presets.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { sizeAbsorber, sweepEndRpm, sweepStartRpm } from '../src/engine/dyno-load.ts';
import { ATM_BAR, holdCharge, manifoldBar, mapValue, turboShaft } from '../src/engine/torque-map.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { CrankRpm, Hertz, Metres, MetresPerS, MetricHp, Seconds } from '../src/shared/units.ts';

const energy = (rows: OrderRow[], test: (order: number) => boolean): number =>
  rows.filter((r) => test(r.order)).reduce((sum, r) => sum + r.amp * r.amp, 0);

/** Share of harmonic energy on multiples of `step` orders, up to maxOrder. */
const shareOn = (rows: OrderRow[], step: number): number => {
  const on = energy(rows, (o) => Math.abs(o / step - Math.round(o / step)) < 1e-6);
  return on / energy(rows, () => true);
};

describe('audio stays well behaved', () => {
  it.each(ENGINES.map((e) => [e.id, e] as const))('%s has no NaN or overload through a full start and rev', (id, spec) => {
    const out = render(id, [
      { seconds: 2, pedal: 0 },
      { seconds: Math.max(1, spec.revTimeS * 1.8), pedal: 1 },
      { seconds: 1, pedal: 0 },
    ]);
    let finite = true;
    for (let i = 0; i < out.l.length; i++) {
      if (!Number.isFinite(out.l[i]!) || !Number.isFinite(out.r[i]!)) finite = false;
    }
    expect(finite).toBe(true);
    expect(peak(out.l)).toBeLessThanOrEqual(1);
    expect(peak(out.l)).toBeGreaterThan(0.05);
  });
});

describe('the firing tone sits where physics puts it', () => {
  // Engine order of the firing frequency is cylinders / 2, for a four-stroke.
  const low = (id: string, pedal = 0.7) => engineOrders(id, 2000, pedal, 'l', 12).filter((r) => r.order <= 12);

  it.each([
    ['i4', 2],
    ['i6', 3],
    ['v12', 6],
  ])('%s concentrates its energy on multiples of order %d', (id, order) => {
    expect(shareOn(low(id), order)).toBeGreaterThan(0.7);
  });

  it('a three-cylinder has its tone on order 1.5', () => {
    expect(shareOn(low('i3'), 1.5)).toBeGreaterThan(0.7);
  });

  it('a five-cylinder has its tone on order 2.5', () => {
    expect(shareOn(low('i5'), 2.5)).toBeGreaterThan(0.7);
  });

  it('a Wankel with two rotors fires twice a shaft turn', () => {
    expect(shareOn(low('r2'), 2)).toBeGreaterThan(0.6);
  });
});

describe('what makes the famous sounds differ', () => {
  // Pulses in one crossplane bank fall at 0, 180, 450 and 630 degrees. Summing them as phasors gives
  // orders 1.5 and 2.5 about 4 dB under the firing order 4, and nothing on orders 1, 2 and 3.
  // A flat-plane bank is evenly spaced, so it only has orders 2, 4, 6...
  const level = (rows: OrderRow[], order: number): number => rows.find((r) => r.order === order)!.db - rows.find((r) => r.order === 4)!.db;

  it('crossplane bank has the off-beat orders 1.5 and 2.5 that make the burble', () => {
    const rows = engineOrders('v8-cross', 2400, 0.8, 'l', 12);
    expect(level(rows, 1.5)).toBeGreaterThan(-14);
    expect(level(rows, 2.5)).toBeGreaterThan(-14);
  });

  it('flat-plane bank has almost none of them', () => {
    const rows = engineOrders('v8-flat', 2400, 0.8, 'l', 12);
    expect(level(rows, 1.5)).toBeLessThan(-22);
    expect(level(rows, 2.5)).toBeLessThan(-22);
  });

  it('crossplane has several times more energy off the even orders than flat-plane', () => {
    // This is about the firing intervals alone, so every pipe has the same length here. The real pipes differ with
    // the cylinder's place in the bank and give a flat-plane bank some off-beat orders too (runnerOffsets).
    const equalPipes = (c: SynthConfig): SynthConfig => {
      const mean = Metres(c.cylinders.reduce((sum, x) => sum + x.headerM, 0) / c.cylinders.length);
      return { ...c, cylinders: c.cylinders.map((x) => ({ ...x, headerM: mean })) };
    };
    const offEven = (id: string): number => 1 - shareOn(measureOrders(id, 2400, 'locked', 0.8, 'l', 12, equalPipes).rows, 2);
    expect(offEven('v8-cross')).toBeGreaterThan(offEven('v8-flat') * 5);
  });

  it('unequal headers make the Subaru rumble: more energy off the firing orders than an inline four', () => {
    // Resonances of the pipes move with the revs, so one speed says little: the mean over the everyday range.
    const speeds = [1500, 2400, 3500, 5000];
    const offFiring = (id: string): number => speeds.reduce((sum, rpm) => sum + 1 - shareOn(engineOrders(id, rpm, 0.8, 'l', 12), 2), 0) / speeds.length;
    expect(offFiring('b4')).toBeGreaterThan(offFiring('i4') * 1.5);
  });

  it('a diesel knocks more at idle than a petrol engine, up in the 1-3 kHz band', () => {
    const knock = (id: string): number => {
      const spec = ENGINES.find((e) => e.id === id)!;
      const out = render(id, [{ seconds: 1, pedal: 0, rpm: spec.idleRpm }, { seconds: 2, pedal: 0, rpm: spec.idleRpm }]);
      // Crude band energy: difference of two heavily smoothed copies of the signal.
      const x = out.l.subarray(48000);
      let lp1 = 0;
      let lp2 = 0;
      let sum = 0;
      for (let i = 0; i < x.length; i++) {
        lp1 += 0.33 * (x[i]! - lp1); // about 3 kHz
        lp2 += 0.1 * (x[i]! - lp2); // about 800 Hz
        const band = lp1 - lp2;
        sum += band * band;
      }
      return sum / x.length;
    };
    expect(knock('i4d')).toBeGreaterThan(knock('i4'));
  });
});

describe('pipe lengths follow the cylinders along the crank', () => {
  it.each(ENGINES.map((e) => [e.id] as const))('%s: the offsets of each collector cancel, so the length in the data stays its mean', (id) => {
    const engine = buildEngine(engineById(id)!);
    const offsets = runnerOffsets(engine);
    for (const group of engine.spec.exhaust.groups) expect(group.reduce((sum, n) => sum + offsets.get(n)!, 0)).toBeCloseTo(0, 9);
  });

  it('the end cylinders of an inline four reach one pitch further than the middle ones', () => {
    const engine = buildEngine(engineById('i4')!);
    const at = runnerOffsets(engine);
    const pitchM = Math.abs(engine.cylinders[0]!.z - engine.cylinders[1]!.z) / 1000;
    expect(at.get(1)! - at.get(2)!).toBeCloseTo(pitchM, 9);
    expect(at.get(4)!).toBeCloseTo(at.get(1)!, 9);
  });

  it('two rotors on one collector do not reach it by equal paths, and the faces of a rotor do', () => {
    const at = runnerOffsets(buildEngine(engineById('r2/rx8-renesis')!));
    expect(at.get(1)).toBe(at.get(3));
    expect(Math.abs(at.get(1)! - at.get(4)!)).toBeGreaterThan(0.03);
  });

  it('pipes given one by one keep their lengths', () => {
    const spec = engineById('b4')!;
    expect(synthConfig(buildEngine(spec)).cylinders.map((c) => c.headerM)).toEqual(spec.exhaust.headerM);
  });

  it('a silencer chamber spreads a click in time and keeps its energy', () => {
    const section = new AllPass(Seconds(0.002), 0.5, Hertz(48000));
    let energy = 0;
    let first = 0;
    for (let i = 0; i < 48000; i++) {
      const y = section.process(i === 0 ? 1 : 0);
      if (i === 0) first = y * y;
      energy += y * y;
    }
    expect(energy).toBeCloseTo(1, 6);
    expect(first).toBeLessThan(0.3);
  });
});

describe('designed engines sound sane', () => {
  it('a weird engine is finite, bounded and audible, and its measured trim sets the level', () => {
    const random = (() => {
      let s = 1234;
      return () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
    })();
    const levels: number[] = [];
    for (let i = 0; i < 12; i++) {
      const d = randomDesign(random);
      const perf = evaluate(d);
      const spec = designToSpec(d, perf);
      const trim = measureTrim(spec);
      expect(Number.isFinite(trim)).toBe(true);
      expect(trim).toBeGreaterThan(0);
      const engine = buildEngine(spec);
      const synth = new EngineSynth(synthConfig(engine, trim), Hertz(48000));
      const rpm = spec.redlineRpm * 0.8;
      synth.sim.state = 'running';
      synth.sim.rpm = CrankRpm(rpm);
      synth.sim.load = 1;
      synth.sim.pedal = 1;
      synth.sim.lockedRpm = CrankRpm(rpm);
      const l = new Float32Array(48000);
      const r = new Float32Array(48000);
      synth.process(l, r);
      for (let k = 0; k < l.length; k++) expect(Number.isFinite(l[k]!)).toBe(true);
      levels.push(rmsDb(l, 12000));
    }
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(14);
    expect(Math.min(...levels)).toBeGreaterThan(-32);
    // Twelve evaluations and twelve seconds of sound: past the default 5 s on a busy machine.
  }, 300_000);
});

describe('a turbine softens the exhaust pulses', () => {
  const FS = 48000;
  const rendered = (config: SynthConfig): { l: Float32Array; r: Float32Array } => {
    const synth = new EngineSynth(config, Hertz(FS));
    synth.limitPeaks = false; // the pipes, before the output stage: the limiter turns both channels down together
    synth.sim.start();
    synth.sim.state = 'running';
    synth.sim.pedal = 1;
    synth.sim.lockedRpm = CrankRpm(4000);
    synth.sim.rpm = CrankRpm(4000);
    synth.sim.load = 1;
    const l = new Float32Array(FS * 2);
    const r = new Float32Array(FS * 2);
    for (let at = 0; at < l.length; at += 128) {
      // A locked speed lets the boost fall, and a turbine smooths most when it is working hard.
      synth.sim.boost = 0.8;
      synth.process(l.subarray(at, at + 128), r.subarray(at, at + 128));
    }
    return { l: l.subarray(FS), r: r.subarray(FS) };
  };
  /** The same engine with only the turbine in the exhaust path changed: no whistle, no dump valve. */
  const voiced = (id: string, turbos: number): SynthConfig => ({ ...synthConfig(buildEngine(engineById(id)!)), turbos, turboWhine: 0, blowoff: 0 });
  const bands = (x: Float32Array): { low: number; high: number } => {
    const a = 1 - Math.exp((-2 * Math.PI * 1500) / FS);
    let lp = 0;
    let high = 0;
    for (const v of x) {
      lp += a * (v - lp);
      high += (v - lp) ** 2;
    }
    // The note: the lines on half orders under 300 Hz, where the turbine smooths. A first-order smoother takes at most
    // 3 dB there. A gentle low-pass would let the lines above it in, which a turbine takes more from.
    let low = 0;
    for (let hz = 4000 / 120; hz < 300; hz += 4000 / 120) low += goertzel(x, hz) ** 2;
    return { low: 10 * Math.log10(low), high: 10 * Math.log10(high) };
  };

  it.each(['i4', 'i6', 'v8-cross'])('%s loses its sharp edge but keeps its note', (id) => {
    const plain = bands(rendered(voiced(id, 0)).l);
    const turbo = bands(rendered(voiced(id, 1)).l);
    const highLoss = plain.high - turbo.high;
    const lowLoss = plain.low - turbo.low;
    expect(highLoss - lowLoss).toBeGreaterThan(1);
    expect(lowLoss).toBeLessThan(3);
  });

  it('each exhaust collector goes through its own turbine', () => {
    // Every cylinder on the left collector: nothing from the exhaust may reach the hard-right one.
    const base = voiced('v8-cross', 0);
    const config = (turbos: number): SynthConfig => ({ ...base, turbos, groupPans: [-1, 1], cylinders: base.cylinders.map((c) => ({ ...c, group: 0 })) });
    const plain = rendered(config(0)).r;
    const turbo = rendered(config(1)).r;
    const leak = turbo.reduce((sum, v, i) => sum + (v - plain[i]!) ** 2, 0);
    expect(leak).toBeLessThan(1e-9);
  });
});

describe('loudness behaves like an engine', () => {
  it.each(ENGINES.map((e) => [e.id, e] as const))('%s is louder under full throttle than at idle', (id, spec) => {
    // To the ear, in dB(A), full load alone adds 5-6 dB to a petrol engine at one speed (SCOPE 24, Lamure), and the revs
    // add more. With the bass counted at its full power a twelve's idle hum at 65 Hz comes close, but never on top.
    const sound = (pedal: number, rpm: number): Float32Array => render(id, [{ seconds: 0.5, pedal, rpm }, { seconds: 1, pedal, rpm }]).l;
    const idle = sound(0, spec.idleRpm);
    const wot = sound(1, spec.redlineRpm * 0.85);
    expect(dbA(wot, 24000) - dbA(idle, 24000)).toBeGreaterThan(6);
    expect(rmsDb(wot, 24000)).toBeGreaterThan(rmsDb(idle, 24000));
  });

  it('bass does not turn an engine down: the measure lets the top through and little of what is under a phone speaker', () => {
    const through = (hz: number): number => {
      const filter = loudnessFilter(48000);
      const x = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * hz * i) / 48000));
      return rmsDb(x.map((v) => filter.process(v)), 24000) - rmsDb(x, 24000);
    };
    expect(through(60)).toBeLessThan(-12);
    expect(Math.abs(through(500))).toBeLessThan(0.5);
  });

  it('engines stay within a comfortable range of each other at full throttle', () => {
    const levels = ENGINES.map((spec) => rmsDb(render(spec.id, [{ seconds: 0.5, pedal: 1, rpm: spec.redlineRpm * 0.85 }, { seconds: 1, pedal: 1, rpm: spec.redlineRpm * 0.85 }], undefined, { boost: true }).l, 24000));
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(9);
  });

  // The page engines and the variants whose loudness the clip bounds: a trim may not buy loudness with a harsh edge.
  // The calibrator keeps the clip CLIP_LIMIT_DBA under the sound; the phases of a new run move the figure a little.
  it.each([...ENGINES.map((e) => e.id), 'i1/ktm-690-duke', 'b2/tatra-11', 'i6d/mercedes-actros-om471'])('%s: the soft clip stays under the engine at full throttle', (id) => {
    const { redlineRpm } = engineById(id)!;
    for (const [share, pedal] of HEADROOM_POINTS) {
      const { l } = render(id, [{ seconds: 1.2, pedal, rpm: redlineRpm * share }], undefined, { park: true, boost: true });
      expect(clipDbA(l.subarray(19200).map(softUnclip), 1, 48000), `${share} of the redline`).toBeLessThan(CLIP_LIMIT_DBA + 1);
    }
  }, 30_000);

  // A bass note narrower than a tenth of the revs peaks between the points the trim is found at: there the limiter holds it.
  const deep = ['i6d/mercedes-actros-om471', 'w16/chiron', 'w16/bolide-race'];
  it.each(deep)('%s: the limiter keeps the soft clip under the engine between the calibrated points too', (id) => {
    const { redlineRpm } = engineById(id)!;
    for (let share = 0.35; share < 1; share += 0.1) {
      const { l } = render(id, [{ seconds: 1.2, pedal: 1, rpm: redlineRpm * share }], undefined, { park: true, boost: true });
      expect(clipDbA(l.subarray(19200).map(softUnclip), 1, 48000), `${share.toFixed(2)} of the redline`).toBeLessThan(CLIP_LIMIT_DBA + 1);
    }
  }, 30_000);

  it('one deep note does not leave a truck the quietest engine: it is as loud above 150 Hz as the others', () => {
    const level = (id: string): number => {
      const { l } = render(id, [{ seconds: 1.5, pedal: 1, rpm: engineById(id)!.redlineRpm * 0.55 }], undefined, { park: true, boost: true });
      const filter = loudnessFilter(48000);
      return rmsDb(l.map((v) => filter.process(v)), 24000);
    };
    const others = ENGINES.map((e) => level(e.id)).sort((p, q) => p - q);
    expect(level('i6d/mercedes-actros-om471')).toBeGreaterThan(others[Math.floor(others.length / 2)]! - 3);
  }, 60_000);

  it('headroom turns down only a sound the clip would bend, and only to the limit', () => {
    const tone = (amp: number): Float32Array => Float32Array.from({ length: 24000 }, (_, i) => amp * Math.sin((2 * Math.PI * 140 * i) / 48000));
    expect(headroomGain([tone(0.4)], 48000)).toBe(1);
    const gain = headroomGain([tone(0.4), tone(2)], 48000);
    expect(gain).toBeLessThan(0.6);
    expect(Math.abs(clipDbA(tone(2), gain, 48000) - CLIP_LIMIT_DBA)).toBeLessThan(0.3);
  });

  it('individual firing pulses are clearly audible in slow motion', () => {
    const out = render('v8-cross', [{ seconds: 0.5, pedal: 0.2, rpm: 40 }, { seconds: 3, pedal: 0.2, rpm: 40 }]);
    expect(peak(out.l.subarray(24000))).toBeGreaterThan(0.04);
  });
});

describe('switching layout in the designer changes the sound', () => {
  const orderLevels = (d: Design): number[] => {
    const spec = designToSpec(d, evaluate(d));
    const rpm = 2400;
    const synth = new EngineSynth(synthConfig(buildEngine(spec), 0.4), Hertz(48000));
    Object.assign(synth.sim, { state: 'running', rpm, load: 0.8, pedal: 0.8, lockedRpm: rpm });
    const total = 96000;
    const l = new Float32Array(total);
    const r = new Float32Array(total);
    synth.process(l, r);
    const out: number[] = [];
    for (let k = 1; k <= 32; k++) {
      const hz = ((rpm / 60) * k) / 2;
      let re = 0;
      let im = 0;
      for (let i = 24000; i < total; i++) {
        const a = (2 * Math.PI * hz * i) / 48000;
        re += l[i]! * Math.cos(a);
        im += l[i]! * Math.sin(a);
      }
      out.push(Math.hypot(re, im));
    }
    const top = Math.max(...out);
    return out.map((v) => Math.max(-50, 20 * Math.log10(v / top + 1e-9)));
  };
  const distance = (a: number[], b: number[]): number => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]!), 0) / a.length;

  it('gives each layout of six cylinders its own voice', () => {
    const start = resolveDesign({ ...DEFAULT_DESIGN, throws: [], cylinders: 6 });
    const voices = (['inline', 'vee', 'boxer', 'vr'] as const).map((layout) => ({ layout, levels: orderLevels(withLayout(start, layout)) }));
    for (let i = 0; i < voices.length; i++) {
      for (let j = i + 1; j < voices.length; j++) {
        const gap = distance(voices[i]!.levels, voices[j]!.levels);
        expect(gap, `${voices[i]!.layout} vs ${voices[j]!.layout}`).toBeGreaterThan(3);
      }
    }
  });

  it('a V or a flat engine gets a collector per bank, a Subaru-style flat four its unequal pipes', () => {
    const start = resolveDesign({ ...DEFAULT_DESIGN, throws: [], cylinders: 4 });
    expect(withLayout(start, 'vee').collector).toBe('bybank');
    expect(withLayout(start, 'flatvee').collector).toBe('bybank');
    expect(withLayout(start, 'boxer').headerSpread).toBeGreaterThan(0);
    expect(withLayout(withLayout(start, 'vee'), 'inline').collector).toBe('single');
    expect(withLayout(withLayout(start, 'boxer'), 'inline').headerSpread).toBe(0);
  });

  it('keeps everything that has nothing to do with the exhaust', () => {
    const start = resolveDesign({ ...DEFAULT_DESIGN, throws: [], bore: 92, compression: 11.5, fuel: 'ai98' });
    const changed = withLayout(start, 'vee');
    expect(changed.bore).toBe(92);
    expect(changed.compression).toBe(11.5);
    expect(changed.fuel).toBe('ai98');
    expect(changed.muffler).toBe(start.muffler);
  });

  it('a custom crank gives way, because its table belongs to the old cylinder layout', () => {
    const start = resolveDesign({ ...DEFAULT_DESIGN, throws: [], crankPreset: 'custom' });
    expect(withLayout(start, 'vee').crankPreset).toBe('even');
  });
});

describe('idle hums, it does not tick', () => {
  // Swing of a band's envelope: 2 ms levels, the 98th percentile over the 30th. 36 tailpipe recordings of idling cars
  // with 3 to 12 cylinders and a rotary (docs/engine-sound-model.md) give at most 7.9 in 1.5-4 kHz and 12.8 in 4-9 kHz,
  // nine in ten of them under 3.1 and 3.3; the first three seconds after 29 starts at most 14.0 and 11.2. A recording's
  // own background only lowers the swing, so the bound for all is the highest one and the tight one is for the median.
  // Three recordings beside a running engine stay under the same bounds.
  const BANDS = [
    { lo: 1500, hi: 4000, idle: 7.9, common: 3.1, start: 14 },
    { lo: 4000, hi: 9000, idle: 12.8, common: 3.3, start: 11.2 },
  ];
  const FS = 48000;
  const BLOCK = 128;

  const swing = (x: Float32Array, lo: number, hi: number): number => {
    const filters = [new Biquad(), new Biquad(), new Biquad(), new Biquad()];
    filters.forEach((f, i) => (i < 2 ? f.highpass(Hertz(lo), 0.7, Hertz(FS)) : f.lowpass(Hertz(hi), 0.7, Hertz(FS))));
    const step = FS * 0.002;
    const levels: number[] = [];
    let sum = 0;
    for (let i = 0; i < x.length; i++) {
      let y = x[i]!;
      for (const f of filters) y = f.process(y);
      sum += y * y;
      if ((i + 1) % step === 0) {
        if (i > FS * 0.05) levels.push(Math.sqrt(sum / step));
        sum = 0;
      }
    }
    levels.sort((p, q) => p - q);
    return levels[Math.floor(levels.length * 0.98)]! / levels[Math.floor(levels.length * 0.3)]!;
  };

  /** A start and the idle after it, heard from one place. Sound from the moment the engine catches. */
  const startAndIdle = (spec: (typeof ENGINES)[number], place: 'exhaust' | 'bay'): Float32Array => {
    const synth = new EngineSynth(synthConfig(buildEngine(spec)), Hertz(FS));
    synth.setListen(place);
    const l = new Float32Array(BLOCK);
    const r = new Float32Array(BLOCK);
    const out: number[] = [];
    const run = (seconds: number, keep: boolean): void => {
      for (let i = 0; i < (seconds * FS) / BLOCK; i++) {
        synth.process(l, r);
        if (keep) for (let k = 0; k < BLOCK; k++) out.push((l[k]! + r[k]!) / 2);
      }
    };
    run(1, false); // the listening place fades over before the starter turns
    synth.sim.start();
    for (let i = 0; i < 2000 && synth.sim.state !== 'running'; i++) synth.process(l, r);
    run(0.1, false);
    run(6, true);
    return Float32Array.from(out);
  };

  // One and two cylinders fire so rarely that each pulse is heard apart on the real engine too: no recording bounds them.
  const engines = ENGINES.filter((e) => buildEngine(e).cylinders.length > 2);

  it.each(['exhaust', 'bay'] as const)('at the %s the bands above 1.5 kHz swing no more than on recordings, at idle and after the start', (place) => {
    const idle: number[][] = BANDS.map(() => []);
    for (const spec of engines) {
      const x = startAndIdle(spec, place);
      BANDS.forEach((b, i) => {
        const steady = swing(x.subarray(3 * FS), b.lo, b.hi);
        idle[i]!.push(steady);
        expect(steady, `${spec.id} idle, ${b.lo} Hz`).toBeLessThan(b.idle);
        expect(swing(x.subarray(0, 3 * FS), b.lo, b.hi), `${spec.id} after the start, ${b.lo} Hz`).toBeLessThan(b.start);
      });
    }
    BANDS.forEach((b, i) => {
      const sorted = idle[i]!.sort((p, q) => p - q);
      expect(sorted[Math.floor(sorted.length / 2)]!, `median, ${b.lo} Hz`).toBeLessThan(b.common);
    });
  });

  // How strongly the 300-1500 Hz band pulses at the firing rate: its envelope's line there against the envelope's mean.
  // That line is the regular tick. Recordings of 14 idling cars show it 11 to 21 dB under the mean, 16 at the median;
  // with a pulse that reached the tail in one piece the median page engine stood at 5 (docs/engine-sound-model.md).
  it('at idle the firings run into one another instead of ticking one by one', () => {
    const beats = engines.map((spec) => {
      const cfg = synthConfig(buildEngine(spec));
      const synth = new EngineSynth(cfg, Hertz(FS));
      synth.sim.startImmediately();
      synth.sim.lockedRpm = synth.sim.rpm = spec.idleRpm;
      const x = new Float32Array(FS * 5);
      synth.process(x, new Float32Array(x.length));
      const filters = [new Biquad(), new Biquad(), new Biquad(), new Biquad()];
      filters.forEach((f, i) => (i < 2 ? f.highpass(Hertz(300), 0.7, Hertz(FS)) : f.lowpass(Hertz(1500), 0.7, Hertz(FS))));
      const step = FS * 0.002;
      const turn = 2 * Math.PI * (spec.idleRpm / 60) * cfg.sim.firesPerRev * 0.002;
      let [re, im, mean, sum] = [0, 0, 0, 0];
      for (let i = 0; i < x.length; i++) {
        let y = x[i]!;
        for (const f of filters) y = f.process(y);
        sum += y * y;
        if ((i + 1) % step) continue;
        const level = Math.sqrt(sum / step);
        sum = 0;
        if (i < FS) continue;
        const k = (i + 1) / step;
        re += level * Math.cos(turn * k);
        im += level * Math.sin(turn * k);
        mean += level;
      }
      const beat = 20 * Math.log10((2 * Math.hypot(re, im)) / mean);
      expect(beat, spec.id).toBeLessThan(-5);
      return beat;
    });
    beats.sort((p, q) => p - q);
    expect(beats[Math.floor(beats.length / 2)]!).toBeLessThan(-9);
  }, 60_000);
});

describe('under the hood the engine still answers the throttle', () => {
  // Load moves a petrol engine's noise by 5-6 dB(A) at one speed (SCOPE 24, Lamure). The machine noise ignores load, so
  // too much of it would hide the throttle and make every engine alike: at least 3 dB(A) on each, 5 on the median one.
  const FS = 48000;
  const level = (spec: (typeof ENGINES)[number], pedal: number): number => {
    const synth = new EngineSynth(synthConfig(buildEngine(spec)), Hertz(FS));
    synth.setListen('bay');
    synth.sim.state = 'running';
    synth.sim.rpm = CrankRpm(2500);
    synth.sim.lockedRpm = CrankRpm(2500);
    synth.sim.pedal = pedal;
    const x = new Float32Array(FS * 2);
    const other = new Float32Array(128);
    for (let at = 0; at < x.length; at += 128) synth.process(x.subarray(at, at + 128), other);
    return dbA(x, FS, FS * 2);
  };

  it('full throttle is heard over the machine noise on every petrol engine', () => {
    const rises = ENGINES.filter((e) => e.fuel !== 'diesel').map((spec) => {
      const rise = level(spec, 1) - level(spec, 0);
      expect(rise, spec.id).toBeGreaterThan(3);
      return rise;
    });
    rises.sort((p, q) => p - q);
    expect(rises[Math.floor(rises.length / 2)]!).toBeGreaterThan(5);
  });
});

describe('what the engine does reaches the sound', () => {
  const FS = 48000;
  interface Hold {
    step?: number;
    fs?: number;
    seconds?: number;
    place?: 'exhaust' | 'bay';
    boost?: boolean;
    /** False measures the engine before the output's peak limiter. */
    limit?: boolean;
    config?: (c: SynthConfig) => void;
  }
  const held = (spec: (typeof ENGINES)[number], rpm: number, o: Hold = {}): Float32Array => {
    const fs = o.fs ?? FS;
    const cfg = synthConfig(buildEngine(spec));
    o.config?.(cfg);
    const synth = new EngineSynth(cfg, Hertz(fs));
    synth.stepSamples = o.step ?? 16;
    if (o.place) synth.setListen(o.place);
    synth.limitPeaks = o.limit ?? true;
    Object.assign(synth.sim, { state: 'running', rpm, load: 1, pedal: 1, throttle: 1, lockedRpm: rpm, lockedBoost: o.boost ?? false });
    const l = new Float32Array(Math.round(((o.seconds ?? 1) + 0.5) * fs / 128) * 128);
    const r = new Float32Array(l.length);
    synth.process(l, r);
    return l.subarray(l.length - Math.round((o.seconds ?? 1) * fs)).map((v, i) => (v + r[r.length - Math.round((o.seconds ?? 1) * fs) + i]!) / 2);
  };
  const level = (x: Float32Array): number => dbA(x, 0, x.length);

  // Pulses come from the crank angle. If they started only where a simulation step ends, the grid of 3 or 1.5 kHz would
  // beat with the firing and put tones between the orders, louder than the engine itself in a W16 on the long step.
  it.each([
    ['i4', 7980],
    ['v12', 7125],
    ['w16', 6500],
  ] as const)('%s at %i rpm: the power sits on the orders, whatever the simulation step', (id, rpm) => {
    const offOrders = (step: number): number => {
      const x = held(engineById(id)!, rpm, { step, seconds: 2 });
      let total = 0;
      for (const v of x) total += v * v;
      total /= x.length;
      // goertzel gives a quarter of a line's amplitude, whose power is half its square.
      let on = 0;
      for (let hz = rpm / 120; hz < 12000; hz += rpm / 120) on += 8 * goertzel(x, hz) ** 2;
      return 10 * Math.log10(Math.max(1e-6, 1 - on / total));
    };
    const fine = offOrders(1);
    for (const step of [16, 32]) {
      expect(offOrders(step), `step ${step}`).toBeLessThan(-8);
      expect(offOrders(step) - fine, `step ${step}`).toBeLessThan(1);
    }
  }, 60_000);

  it.each(['v8-flat', 'v10', 'v12', 'w16', 'i6'])('%s: revs make it louder', (id) => {
    const spec = engineById(id)!;
    const shares = Array.from({ length: 9 }, (_, i) => 0.2 + 0.1 * i);
    const levels = shares.map((s) => level(held(spec, spec.redlineRpm * s, { seconds: 0.5 })));
    const mean = levels.reduce((a, b) => a + b, 0) / levels.length;
    const slope = shares.reduce((a, s, i) => a + (s - 0.6) * (levels[i]! - mean), 0) / shares.reduce((a, s) => a + (s - 0.6) ** 2, 0);
    expect(slope * 0.8).toBeGreaterThan(3);
  }, 60_000);

  it.each(['i4', 'v8-cross', 'i6', 'v12'])('%s: rasp adds an edge at the top', (id) => {
    const spec = engineById(id)!;
    const share = (rasp: number): number => {
      const x = held(spec, spec.redlineRpm * 0.9, { config: (c) => void (c.rasp = rasp) });
      const top = [new Biquad().highpass(Hertz(1500), 0.54, Hertz(FS)), new Biquad().highpass(Hertz(1500), 1.31, Hertz(FS))];
      return rmsDb(x.map((v) => top[1]!.process(top[0]!.process(v))), 4800) - rmsDb(x, 4800);
    };
    expect(share(1) - share(0)).toBeGreaterThan(2);
  }, 60_000);

  it('in the designer an open pipe is louder than a road silencer, and rasp costs no loudness', () => {
    const base = resolveDesign({ ...DEFAULT_DESIGN, throws: [] });
    const heard = (change: DesignPatch): number => {
      const design = resolveDesign({ ...base, ...change });
      const spec = designToSpec(design, evaluate(design));
      const trim = measureTrim(spec);
      const levels = [0.55, 0.8, 0.95].map((s) => level(held(spec, spec.redlineRpm * s, { seconds: 0.6, config: (c) => void (c.trim = trim) })));
      return levels.reduce((a, b) => a + b, 0) / levels.length;
    };
    expect(heard({ muffler: 'open' }) - heard({ muffler: 'road' })).toBeGreaterThan(2.5);
    expect(heard({ rasp: 1 }) - heard({ rasp: 0 })).toBeGreaterThan(-1);
  }, 60_000);

  it.each(['i3', 'w16'])('%s: full boost is heard in the exhaust', (id) => {
    const spec = engineById(id)!;
    const at = (boost: boolean): number => level(held(spec, spec.redlineRpm * 0.7, { boost, limit: false, config: (c) => void (c.turboWhine = 0) }));
    expect(at(true) - at(false)).toBeGreaterThan(1.2);
  }, 60_000);

  it('an intake runner sounds at a quarter wave', () => {
    // Shut at the valve and open to the plenum: c/4L, 270 Hz for 0.32 m, where half a wave would be 540 Hz.
    const pipe = new Pipe(Metres(0.32), MetresPerS(345), -0.55, Hertz(3200), Hertz(FS));
    const response = Float32Array.from({ length: FS / 2 }, (_, i) => pipe.process(i === 0 ? 1 : 0));
    const at = (hz: number): number => goertzel(response, hz);
    expect(at(270)).toBeGreaterThan(2 * at(540));
    // And the synth's own runner answers an engine whose firing meets it there.
    const spec = engineById('i6')!;
    const intake = (rpm: number): number => goertzel(held(spec, rpm, { place: 'bay', config: (c) => void (c.trim = 1e-6) }), rpm / 20);
    expect(intake(5400)).toBeGreaterThan(1.3 * intake(3000));
  });

  it('a turbo whistles where recordings put it, and a small one higher', () => {
    for (const hp of [60, 100, 200, 300, 500, 1000]) {
      expect(turboWhistleHz(MetricHp(hp), 1)).toBeGreaterThan(1200);
      expect(turboWhistleHz(MetricHp(hp), 1)).toBeLessThanOrEqual(4500);
    }
    expect(turboWhistleHz(MetricHp(120), 1)).toBeGreaterThan(turboWhistleHz(MetricHp(300), 1));
    expect(turboWhistleHz(MetricHp(200), 0.5)).toBeLessThan(turboWhistleHz(MetricHp(200), 1));
  });

  it('a Roots blower and a centrifugal one sing their own orders', () => {
    const base = resolveDesign({ ...DEFAULT_DESIGN, throws: [], boostBar: 0.5 });
    for (const [charger, order, other] of [['roots', ROOTS_ORDER, IMPELLER_ORDER], ['centrifugal', IMPELLER_ORDER, ROOTS_ORDER]] as const) {
      const design = resolveDesign({ ...base, charger });
      const spec = designToSpec(design, evaluate(design));
      const rpm = 5000;
      const x = held(spec, rpm, { place: 'bay', config: (c) => void (c.trim = 1e-6) });
      expect(goertzel(x, (rpm / 60) * order), charger).toBeGreaterThan(3 * goertzel(x, (rpm / 60) * (other + 0.05)));
    }
  });

  it.each([
    [16, 48000],
    [32, 48000],
    [16, 96000],
  ])('lifting off half throttle opens the blow-off at a step of %i samples and %i Hz', (step, fs) => {
    const synth = new EngineSynth({ ...synthConfig(buildEngine(engineById('i3')!)), blowoff: 1 }, Hertz(fs));
    synth.stepSamples = step;
    Object.assign(synth.sim, { state: 'running', rpm: 5000, load: 0.5, pedal: 0.35, throttle: 0.35, boost: 0.6 });
    const l = new Float32Array(128);
    synth.process(l, new Float32Array(128));
    const valve = synth as unknown as { bov: number };
    expect(valve.bov).toBe(0);
    synth.sim.pedal = 0;
    for (let i = 0; i < (0.02 * fs) / 128; i++) synth.process(l, new Float32Array(128));
    expect(valve.bov).toBeGreaterThan(0.2);
  });

  it('the sample rate changes neither the level nor the time a pop lasts', () => {
    const spec = engineById('v8-cross')!;
    for (const place of ['exhaust', 'bay'] as const) {
      const at = (fs: number): number => {
        const x = held(spec, 3000, { fs, place });
        return rmsDb(x, 0);
      };
      expect(Math.abs(at(96000) - at(48000)), place).toBeLessThan(0.7);
    }
    const popped = (fs: number): number => {
      const synth = new EngineSynth(synthConfig(buildEngine(spec)), Hertz(fs));
      synth.bang();
      synth.process(new Float32Array(0.02 * fs), new Float32Array(0.02 * fs));
      return (synth as unknown as { popEnv: number }).popEnv;
    };
    expect(popped(96000)).toBeCloseTo(popped(48000), 2);
  }, 60_000);

  it('a trim measured while the engine fades in reaches the engine that comes, and none jumps', () => {
    const cfg = synthConfig(buildEngine(engineById('i4')!), 0.4);
    const synth = new EngineSynth(cfg, Hertz(FS));
    synth.setConfig({ ...cfg });
    synth.setTrim(0.2);
    synth.process(new Float32Array(FS / 10), new Float32Array(FS / 10));
    const now = synth as unknown as { cfg: SynthConfig; level: number };
    expect(now.cfg.trim).toBe(0.2);
    const before = now.level;
    synth.setTrim(0.4);
    synth.process(new Float32Array(32), new Float32Array(32));
    expect(now.level / before).toBeLessThan(1.1);
    synth.process(new Float32Array(FS / 5), new Float32Array(FS / 5));
    expect(now.level / before).toBeCloseTo(2, 2);
  });
});

describe('starting', () => {
  it('is silent while the engine turns over, and audible once it catches', () => {
    const synth = new EngineSynth(synthConfig(buildEngine(engineById('i4')!)), Hertz(48000));
    synth.sim.start();
    const block = (seconds: number): number => {
      const l = new Float32Array(Math.floor(seconds * 48000));
      const r = new Float32Array(l.length);
      synth.process(l, r);
      return Math.max(...l.map(Math.abs));
    };
    expect(block(0.25)).toBeLessThan(0.002);
    block(0.3);
    expect(block(0.5)).toBeGreaterThan(0.02);
  });

  it('an engine that will not catch keeps its pumping sound, so the failed start is heard', () => {
    const spec = engineById('i4')!;
    const config = synthConfig(buildEngine(spec));
    const synth = new EngineSynth({ ...config, sim: { ...config.sim, catches: false } }, Hertz(48000));
    synth.sim.start();
    const l = new Float32Array(48000);
    const r = new Float32Array(48000);
    synth.process(l, r);
    expect(Math.max(...l.map(Math.abs))).toBeGreaterThan(0.002);
  });
});

describe('on the dyno', () => {
  it('full load on the dyno is louder on the firing order than the same speed held free, by the cylinder pressure', () => {
    // The pressure at exhaust valve opening goes with the trapped charge, that is with the manifold pressure. A free
    // engine held at 4000 rpm needs only the charge that covers friction and pumping; on the dyno at full load the
    // manifold is at atmospheric pressure. At least 2.5 times the pressure is 8 dB; the synth must give 6 or more.
    const map = catalogueTorqueMap(engineById('i4')!);
    const freeManifold = manifoldBar(map, CrankRpm(4000), holdCharge(map, CrankRpm(4000)), 1) + ATM_BAR;
    expect(freeManifold).toBeLessThan(0.4);
    const free = measureOrders('i4', 4000, 'free', 0, 'l', 6);
    const dyno = measureOrders('i4', 4000, 'dyno', 1, 'l', 6);
    expect(free.out.synth.sim.load).toBeLessThan(0.4);
    expect(dyno.out.crank!.lastCharge).toBeGreaterThan(0.99);
    expect(dyno.out.synth.sim.fuelCut).toBe(false);
    const level = (rows: OrderRow[], order: number): number => rows.find((r) => r.order === order)!.level;
    expect(level(dyno.rows, 2) - level(free.rows, 2)).toBeGreaterThan(6);
  });

  it('holds boost, and the turbo whistle stands out as a tone', () => {
    // The whine is a tone at a frequency set by the shaft speed. Measured as its prominence over the noise floor
    // around it, so the louder broadband exhaust under load cannot pass for it.
    const spec = engineById('i3')!;
    const map = catalogueTorqueMap(spec);
    const rpm = Math.round((0.5 * map.limitRpm) / 50) * 50;
    const prominence = (whine: number): { db: number; boost: number } => {
      const out = render('i3', [{ seconds: 1, pedal: 0, dyno: 'off' }, { seconds: 8, pedal: 1, dyno: { hold: rpm } }], undefined, { config: (c) => ({ ...c, turboWhine: whine }) });
      const boost = out.synth.sim.boost;
      const hz = turboWhistleHz(spec.turboHp, boost);
      const x = out.l.subarray(out.l.length - 24000);
      let top = 0;
      for (let f = hz - 40; f <= hz + 40; f += 2) top = Math.max(top, goertzel(x, f));
      const around: number[] = [];
      for (let f = hz - 300; f <= hz + 300; f += 10) if (Math.abs(f - hz) > 40) around.push(goertzel(x, f));
      around.sort((a, b) => a - b);
      return { db: 20 * Math.log10(top / around[Math.floor(around.length / 2)]!), boost };
    };
    const on = prominence(spec.turboWhine);
    expect(on.boost).toBeGreaterThan(0.9 * turboShaft(map, mapValue(map, map.pressureRatio, CrankRpm(rpm))));
    expect(on.db).toBeGreaterThan(10);
    // Without the whine the window holds only noise, and the loudest of its 41 bins over the median of the bins
    // around is about 7 dB for Rayleigh-distributed magnitudes (√(2 ln 41) / √(2 ln 2)). It stays under 12 dB with
    // a chance of about 0.1 %, so 12 dB says "no tone"; the whine itself must stand well clear of that. The shaft turns
    // at some 2.6 kHz, where the exhaust still has power of its own, so the tone cannot rise as far over it as higher up.
    const off = prominence(0);
    expect(off.db).toBeLessThan(12);
    expect(on.db - off.db).toBeGreaterThan(10);
  });

  it.each([
    ['i3', true],
    ['i3/fiesta-10-ecoboost', false],
  ] as const)('%s: when the cell shuts the throttle after a sweep, a blow-off valve vents (%s)', (id, vents) => {
    // The valve opens on a throttle that shuts fast with boost behind it: a burst of noise around 2.8 kHz in the first
    // 0.3 s of the ramp down. At its own level it is about a decibel over the exhaust in that band, less than two takes
    // of the noise differ by, so its place in time is read from the first sample that differs from the run without the
    // valve, and its pitch from a run with the valve thirty times as loud. The Fiesta 1.0 recirculates: nothing is heard.
    const map = catalogueTorqueMap(engineById(id)!);
    const dyno = sizeAbsorber(map, 'eddy');
    const from = sweepStartRpm(map, dyno);
    const to = sweepEndRpm(dyno);
    const steps = [
      { seconds: 1, pedal: 0, dyno: 'off' as const },
      { seconds: 5 + (to - from) / 1200 + (to - from) / 1000, pedal: 0, dyno: { sweep: { from, to, rate: 1200 } } },
    ];
    const valve = render(id, steps);
    const none = render(id, steps, undefined, { config: (c) => ({ ...c, blowoff: 0 }) });
    const loud = render(id, steps, undefined, { config: (c) => ({ ...c, blowoff: c.blowoff * 30 }) });
    let top = 0;
    valve.rpm.forEach((v, i) => {
      if (v > valve.rpm[top]!) top = i;
    });
    const band = (x: Float32Array): number => {
      const window = x.subarray(top * 128, top * 128 + 0.3 * 48000);
      let sum = 0;
      for (let f = 2200; f <= 3400; f += 1 / 0.3) sum += goertzel(window, f) ** 2;
      return sum;
    };
    const opened = valve.l.findIndex((v, i) => v !== none.l[i]);
    const db = 10 * Math.log10(band(loud.l) / band(none.l));
    if (vents) {
      expect(opened).toBeGreaterThan(top * 128);
      expect(opened).toBeLessThan(top * 128 + 0.3 * 48000);
      expect(db).toBeGreaterThan(5);
    } else {
      expect(opened).toBe(-1);
      expect(db).toBe(0);
    }
  });

  it.each(['i1', 'v8-cross', 'i3', 'i4d', 'r2', 'w16'])('%s has no NaN or overload through a held point, a fast sweep and the ramp down', (id) => {
    const map = catalogueTorqueMap(engineById(id)!);
    const dyno = sizeAbsorber(map, 'eddy');
    const from = sweepStartRpm(map, dyno);
    const to = sweepEndRpm(dyno);
    const out = render(id, [
      { seconds: 1, pedal: 0, dyno: 'off' },
      { seconds: 3, pedal: 1, dyno: { hold: Math.round(0.5 * map.limitRpm) } },
      { seconds: 4 + (to - from) / 1200 + (to - from) / 1000, pedal: 0, dyno: { sweep: { from, to, rate: 1200 } } },
    ]);
    let finite = true;
    for (let i = 0; i < out.l.length; i++) if (!Number.isFinite(out.l[i]!) || !Number.isFinite(out.r[i]!)) finite = false;
    expect(finite).toBe(true);
    expect(Math.max(peak(out.l), peak(out.r))).toBeLessThanOrEqual(1);
  });
});
