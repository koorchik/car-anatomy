// Regeneration beside the pads (src/brakes/blend.ts) and the braking from any speed to standstill that both share
// (src/brakes/runs/blend.ts). What it asks for is of docs/superpowers/plans/2026-12-23-brakes.md and docs/research/brakes.md, 7.

import { describe, expect, it, vi } from 'vitest';
import {
  acceptedW, ANSWER_LAG_S, ACCEPT_COLD, ACCEPT_WARM, HANDOVER_FROM, HANDOVER_TO, RegenBlend, REGEN_LEVEL_G, REGEN_LIMITS, type BlendInput, type RegenLimit,
} from '../src/brakes/blend.ts';
import { BLEND_STRIDE, blendDuration, newBlendMoment, sampleBlend, type BlendMoment, type BlendRecord } from '../src/brakes/runs/blend-record.ts';
import { ASK_RAMP_S } from '../src/brakes/runs/blend.ts';
import { ABS_MIN_MS } from '../src/brakes/abs.ts';
import { Celsius, Kmh, Ms, Ms2, N, S } from '../src/brakes/units.ts';
import { blendRunOf, type BlendRequest } from '../src/data/brake-blend.ts';
import { REGEN } from '../src/data/brake-regen.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { MOTOR_EFFICIENCY } from '../src/drivetrain/battery.ts';
import { REGEN_FADE_SPEED, REGEN_G } from '../src/drivetrain/control/motors.ts';
import { G } from '../src/vehicle/constants.ts';
import { WHEELS } from '../src/vehicle/wheel-bus.ts';

const TESLA = 'tesla-model-3-lr-awd';
const COLD = Celsius(-5);
const REGEN_CAR = blendRunOf({ car: TESLA, fromKmh: Kmh(50), askG: 0 }).blend.car;

// Some of these brakings last half a minute of the car's time at 3000 steps a second.
vi.setConfig({ testTimeout: 60_000 });

const made = new Map<string, BlendRecord>();
/** A braking of the Tesla from 100 km/h at 0.2 g unless told otherwise, worked out once. */
function run(more: Partial<BlendRequest> = {}): BlendRecord {
  const request: BlendRequest = { car: TESLA, fromKmh: Kmh(100), askG: 0.2, ...more };
  const key = JSON.stringify(request);
  let record = made.get(key);
  if (!record) made.set(key, (record = blendRunOf(request).finish()));
  return record;
}

function* moments(r: BlendRecord): Generator<BlendMoment & { t: number }> {
  const m = newBlendMoment();
  for (let k = 0; k < r.samples; k++) yield { ...sampleBlend(r, k * r.sampleS, m), t: k * r.sampleS };
}
const limitOf = (m: BlendMoment): RegenLimit => REGEN_LIMITS[m.limit]!;
const slipOf = (m: BlendMoment): number => -Math.min(...m.slip);

describe('the motors and the pads', () => {
  it('give together what is asked, within 1 % outside the transitions', () => {
    // The foot coming down, and the hand-over from the motors to the pads: a by-wire unit is through with it soon.
    const cases: Array<[Partial<BlendRequest>, Ms]> = [
      [{}, HANDOVER_FROM],
      [{ askG: 0.5 }, HANDOVER_FROM],
      [{ scheme: 'by-wire' }, HANDOVER_TO],
      [{ scheme: 'by-wire', askG: 0.5 }, HANDOVER_TO],
      [{ scheme: 'by-wire', batteryC: COLD }, HANDOVER_TO],
    ];
    for (const [request, to] of cases) {
      let seen = 0;
      let handed = Infinity;
      for (const m of moments(run(request))) {
        if (m.u < HANDOVER_TO) handed = Math.min(handed, m.t);
        const above = m.u > HANDOVER_FROM;
        const below = to === HANDOVER_TO && m.t > handed + 5 * ANSWER_LAG_S && m.u > 0.2;
        if (m.t < ASK_RAMP_S + 1.5 || !(above || below)) continue;
        seen++;
        expect(Math.abs((m.motor + m.friction) / m.asked - 1), `${JSON.stringify(request)} at ${m.t.toFixed(2)} s`).toBeLessThan(0.01);
      }
      expect(seen).toBeGreaterThan(200);
    }
  });

  it('leave all of it to the pads when the battery is full, and most of it when it is cold', () => {
    for (const scheme of ['accelerator', 'by-wire'] as const) {
      const full = run({ scheme, soc: 1 });
      expect(full.result.motorJ).toBe(0);
      expect(full.result.batteryJ).toBe(0);
      const friction = run({ scheme, mode: 'friction' }).result;
      expect(full.result.brakeJ / friction.brakeJ).toBeCloseTo(1, 1);
    }
    const cold = run({ scheme: 'by-wire', batteryC: COLD });
    expect(cold.result.motorJ).toBeLessThan(0.7 * run({ scheme: 'by-wire' }).result.motorJ);
    for (const m of moments(cold)) expect(m.batteryW).toBeLessThanOrEqual(m.acceptW * 1.01);
    expect([...moments(cold)].some((m) => limitOf(m) === 'battery')).toBe(true);
  });

  it('work under 2 m/s by the pads alone', () => {
    expect(HANDOVER_TO).toBe(REGEN_FADE_SPEED);
    for (const scheme of ['accelerator', 'by-wire'] as const) {
      const r = run({ scheme });
      expect(r.result.end).toBe('stopped');
      let motors = 0;
      let slow = 0;
      for (const m of moments(r)) {
        if (m.u > HANDOVER_FROM) motors = m.motor;
        // The motors' own lag, 10 ms, carries their last newtons a little under it.
        if (m.u >= HANDOVER_TO - 0.05) continue;
        slow++;
        expect(m.motor).toBeLessThan(0.002);
      }
      expect(motors).toBeGreaterThan(0.19);
      expect(slow).toBeGreaterThan(50);
    }
    // So the motors alone never bring the car to a stand: it rolls out.
    const alone = run({ mode: 'motor' });
    expect(alone.result.brakeJ).toBe(0);
    expect(alone.result.seconds).toBeGreaterThan(2 * run().result.seconds);
  });

  it('take about 104 kW from the Tesla at 0.2 g and 100 km/h, and put most of it into the battery', () => {
    const { result } = run();
    expect(result.motorW / 1000).toBeGreaterThan(0.95 * 104);
    expect(result.motorW / 1000).toBeLessThan(1.05 * 104);
    // z·m·g·v all the way down to the hand-over, but for the percent by which the braked wheels turn slower than the road.
    const weight = REGEN_CAR.massKg * G;
    for (const m of moments(run())) {
      if (m.t < ASK_RAMP_S + 0.1 || m.u < HANDOVER_FROM) continue;
      const ratio = m.motorW / (0.2 * weight * m.u);
      expect(ratio, `at ${m.t.toFixed(2)} s`).toBeGreaterThan(0.98);
      expect(ratio, `at ${m.t.toFixed(2)} s`).toBeLessThan(1);
    }
    // The reductions' and the motors' losses.
    const share = result.batteryJ / result.motorJ;
    expect(share).toBeGreaterThan(0.93 * MOTOR_EFFICIENCY);
    expect(share).toBeLessThan(MOTOR_EFFICIENCY);
  });

  it('never lock an axle on ice by the motors, whose tyres hold half of what is asked', () => {
    for (const askG of [0.2, 0.3]) {
      const r = run({ surface: 'ice', mode: 'motor', scheme: 'by-wire', askG, maxS: S(20) });
      let held = 0;
      for (const m of moments(r)) {
        expect(slipOf(m)).toBeLessThan(0.2);
        if (limitOf(m) === 'grip') held++;
      }
      expect(held * r.sampleS).toBeGreaterThan(5);
    }
    // Nor when it is asked for at once, fast or slow, where the loop has the least time.
    for (const fromKmh of [20, 100]) {
      const r = run({ surface: 'ice', mode: 'motor', scheme: 'by-wire', askG: 0.3, fromKmh: Kmh(fromKmh), rampS: S(0.01), maxS: S(8) });
      for (const m of moments(r)) expect(slipOf(m), `from ${fromKmh} km/h at ${m.t.toFixed(2)} s`).toBeLessThan(0.3);
    }
  });

  it('leave the wheels to the anti-lock once it works', () => {
    const r = run({ surface: 'ice' });
    expect(r.result.end).toBe('stopped');
    let at = -1;
    let deep = 0;
    for (const m of moments(r)) {
      if (at < 0 && limitOf(m) === 'anti-lock') at = m.t;
      if (at < 0) continue;
      expect(limitOf(m)).toBe('anti-lock');
      if (m.t > at + 0.1) expect(m.motor).toBeLessThan(1e-3);
      if (m.u > 2 * ABS_MIN_MS && slipOf(m) > 0.9) deep += r.sampleS;
    }
    expect(at).toBeGreaterThan(0);
    // On a tyre that ice leaves next to nothing, a wheel let go gains speed so slowly that the unit has to tell it from one that
    // rolls: a wheel may stand for a moment at the very end, and no more.
    const semi = run({ surface: 'ice', mode: 'friction', tyre: 'semi' });
    let stands = 0;
    for (const m of moments(semi)) if (m.u > 2 * ABS_MIN_MS && slipOf(m) > 0.9) stands += semi.sampleS;
    expect(stands).toBeLessThan(0.02 * semi.result.seconds);
    // It stops where the pads alone do, with no wheel standing for long.
    expect(r.result.metres / run({ surface: 'ice', mode: 'friction' }).result.metres).toBeCloseTo(1, 1);
    expect(deep).toBeLessThan(0.05 * r.result.seconds);
  });

  it('leave the discs of a gentle stop under 60 °C, where the pads alone do not', () => {
    for (const scheme of ['accelerator', 'by-wire'] as const) {
      const both = run({ scheme }).result;
      expect(Math.max(...both.surface, ...both.bulk)).toBeLessThan(60);
    }
    const pads = run({ mode: 'friction' }).result;
    expect(Math.min(...pads.bulk)).toBeGreaterThan(60);
  });
});

describe('the ways to stop', () => {
  const first = (r: BlendRecord, below: number): BlendMoment => [...moments(r)].find((m) => m.u < below)!;
  // The Tesla's owner's manual: in Hold it goes on recovering at lower speeds than in Roll, and once it has stopped the
  // brakes come on without the foot.
  it('hold: the car stops on the lifted accelerator alone, and nobody touches the brake pedal', () => {
    const r = run({ stopping: 'hold' });
    expect(r.result.end).toBe('stopped');
    for (const m of moments(r)) expect(m.pedalN).toBeLessThan(1);
    // As hard as asked down to the slow walk, and the pads have the last of it.
    for (const m of moments(r)) if (m.t > ASK_RAMP_S + 0.5 && m.u > 0.5) expect((m.motor + m.friction) / m.asked).toBeCloseTo(1, 1);
    expect(first(r, 1.8).motor).toBeGreaterThan(0.95 * first(r, 1.8).asked);
    expect(first(r, 0.2).motor).toBeLessThan(0.01);
    expect(first(r, 0.2).friction).toBeGreaterThan(0.9 * first(r, 0.2).asked);
  });

  it('roll: the foot has the last metres, and the battery gets a little less', () => {
    const roll = run();
    expect(roll).toEqual(run({ stopping: 'roll' }));
    expect(Math.max(...[...moments(roll)].filter((m) => m.u < HANDOVER_TO).map((m) => m.pedalN))).toBeGreaterThan(10);
    const more = run({ stopping: 'hold' }).result.batteryJ - roll.result.batteryJ;
    // At most what the car has at the speed where the motors of Roll begin to let go.
    expect(more).toBeGreaterThan(0);
    expect(more).toBeLessThan(0.5 * REGEN_CAR.massKg * HANDOVER_FROM ** 2 * 1.05);
  });

  it('leave what a full battery does not take to the foot in both', () => {
    for (const stopping of ['roll', 'hold'] as const) expect(first(run({ stopping, soc: 1 }), 15).pedalN).toBeGreaterThan(20);
  });
});

describe('the two pedals', () => {
  it('differ in what the foot feels: by wire a full battery changes nothing, on the hydraulic one the foot does the motors’ part', () => {
    const footAt = (r: BlendRecord, v: number): number => [...moments(r)].find((m) => m.u < v)!.pedalN;
    expect(footAt(run(), 15)).toBeLessThan(1);
    expect(footAt(run({ soc: 1 }), 15)).toBeGreaterThan(20);
    expect(footAt(run({ scheme: 'by-wire', soc: 1 }), 15) / footAt(run({ scheme: 'by-wire' }), 15)).toBeCloseTo(1, 2);
    // It rests on a spring: one ask is one force, however hot the pads get and however slowly they rub.
    const feet = [...moments(run({ scheme: 'by-wire', soc: 1 }))].filter((m) => m.t > ASK_RAMP_S + 0.02).map((m) => m.pedalN);
    expect(Math.max(...feet) / Math.min(...feet)).toBeLessThan(1.005);
    // And the driver notices late what the motors do not give, so his car goes further.
    const late = (scheme: 'accelerator' | 'by-wire'): number => run({ scheme, soc: 1 }).result.metres - run({ mode: 'friction' }).result.metres;
    expect(late('accelerator')).toBeGreaterThan(5);
    expect(Math.abs(late('by-wire'))).toBeLessThan(0.5);
  });

  it('let the motors brake up to the level of the scheme', () => {
    expect(REGEN_LEVEL_G.accelerator).toBe(REGEN_G);
    for (const scheme of ['accelerator', 'by-wire'] as const) {
      const most = Math.max(...[...moments(run({ scheme, askG: 0.5 }))].map((m) => m.motor));
      expect(most).toBeCloseTo(REGEN_LEVEL_G[scheme], 2);
    }
    // Switched off, they are off to the end of the run, whatever the anti-lock does.
    const off = [...moments(run({ surface: 'ice', mode: 'friction' }))].slice(1);
    expect(off.every((m) => limitOf(m) === 'off' && m.motor === 0)).toBe(true);
    const low = Math.max(...[...moments(run({ levelG: 0.1 }))].map((m) => m.motor));
    expect(low).toBeCloseTo(0.1, 2);
  });
});

describe('what a battery takes', () => {
  const { battery } = REGEN[TESLA]!;
  it('is nothing when full or very cold, and falls towards both', () => {
    const at = (soc: number, temp: number): number => acceptedW(battery, soc, Celsius(temp));
    expect(at(1, 25)).toBe(0);
    expect(at(0.5, ACCEPT_COLD)).toBe(0);
    expect(at(0.5, ACCEPT_WARM)).toBe(at(0.2, 40));
    expect(at(0.95, 25)).toBeCloseTo(at(0.5, 25) / 2, 3);
    expect(at(0.5, 5)).toBeCloseTo(at(0.5, 25) / 2, 3);
  });
});

describe('the run', () => {
  it('loses no joule', () => {
    for (const request of [{}, { scheme: 'by-wire', askG: 0.5 }, { mode: 'friction' }, { surface: 'ice' }] as const) {
      const { motorJ, brakeJ, tyreJ, roadLoadJ, kineticJ } = run(request).result;
      expect((motorJ + brakeJ + tyreJ + roadLoadJ) / kineticJ).toBeCloseTo(1, 2);
    }
  });

  it('gives the same bits in portions, and plays back what it recorded', () => {
    const request: BlendRequest = { car: TESLA, fromKmh: Kmh(30), askG: 0.3 };
    const whole = blendRunOf(request).finish();
    const parts = blendRunOf(request);
    while (!parts.advance(0));
    expect(parts.finish().data).toEqual(whole.data);
    const m = newBlendMoment();
    expect(sampleBlend(whole, 0, m).u).toBeCloseTo(30 / 3.6, 5);
    expect(sampleBlend(whole, blendDuration(whole) + 1, m).x).toBe(whole.data[(whole.samples - 1) * BLEND_STRIDE + 1]);
  });

  it('hands the blend over in the middle to the bit', () => {
    const { car } = blendRunOf({ car: TESLA, fromKmh: Kmh(60), askG: 0.3 }).blend;
    for (const scheme of ['accelerator', 'by-wire'] as const) {
      const options = { scheme, soc: 0.93, batteryC: Celsius(10) };
      const a = new RegenBlend(car, options);
      const b = new RegenBlend(car, options);
      // The rear wheels slip past the control's limit, so its loop is in the state as well.
      const omega = Float64Array.of(48, 48, 42, 42);
      const input: BlendInput = { v: Ms(16.5), ax: Ms2(-2), omega, wheelV: new Float64Array(WHEELS).fill(16.5), antiLock: false };
      const go = (x: RegenBlend): void => {
        for (let k = 0; k < 40; k++) x.step(N(5500), input, S(1 / 3000));
      };
      go(a);
      const kept = new Float64Array(a.snapshotSize() + 2);
      a.snapshot(kept, 1);
      b.restore(kept, 1);
      go(a);
      go(b);
      expect(b.frictionN).toBe(a.frictionN);
      expect(b.motorN).toBe(a.motorN);
      expect(b.soc).toBe(a.soc);
      expect([...b.wheelNm]).toEqual([...a.wheelNm]);
      expect(a.motorN).toBeGreaterThan(0);
    }
  });

  it('is there for every car whose brakes say that motors brake it', () => {
    for (const { car, spec } of BRAKE_RECORDS) expect(car in REGEN).toBe(spec.regen);
    expect(() => blendRunOf({ car: 'bmw-m3-e30', fromKmh: Kmh(50), askG: 0.2 })).toThrow();
  });
});
