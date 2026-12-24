// From the foot to the torque at each wheel: the booster's knee, the two circuits and what a broken one leaves, air in
// a line, the callipers, and the records of the cars. The figures it asks for are the physics of docs/brake-model.md
// and the calculation of docs/research/brakes.md, 1.
import { describe, expect, it } from 'vitest';
import { clampArea, COLD_MU, discCStar, discTorque, padForce, WheelFriction } from '../src/brakes/friction.ts';
import { boosterKnee, Hydraulics, limitRear, newHydraulicState, noFaults, pistonTravel, wheelVolume, type HydraulicFaults } from '../src/brakes/hydraulics.ts';
import { isUnverified, specFields } from '../src/brakes/record.ts';
import { circuitOf, specProblems, type BrakeSpec, type DiscBrake, type DrumBrake } from '../src/brakes/spec.ts';
import { M, M3, N, Nm, Pa, PA_PER_BAR } from '../src/brakes/units.ts';
import { ColdBrakes } from '../src/brakes/wheel-brakes.ts';
import { BRAKE_RECORDS, brakesOf } from '../src/data/brake-records.ts';
import { brakeChassis } from '../src/data/brake-stops.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { G } from '../src/vehicle/constants.ts';
import { drivingMassKg } from '../src/vehicle/mass.ts';
import { parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';
import { importsOf } from './import-graph.ts';

const E30 = brakesOf('bmw-m3-e30')!.spec;
const GT4 = brakesOf('porsche-718-cayman-gt4')!.spec;
const LUAZ = brakesOf('luaz-969m')!.spec;
const TESLA = brakesOf('tesla-model-3-lr-awd')!.spec;

/** Pressures of the four wheels in bar, and the rest of the state. */
function press(spec: BrakeSpec, foot: number, faults: Partial<HydraulicFaults> = {}) {
  const state = new Hydraulics(spec).solve(N(foot), newHydraulicState(), { ...noFaults(), ...faults });
  return { ...state, bar: [...state.pressure].map((p) => p / PA_PER_BAR) };
}

function wheelTorques(spec: BrakeSpec, foot: number, faults: Partial<HydraulicFaults> = {}): number[] {
  const out = new Float64Array(WHEELS);
  new ColdBrakes(spec).torques(press(spec, foot, faults).pressure, [50, 50, 50, 50], out);
  return [...out];
}

describe('the disc', () => {
  it('has C* = 2μ and answers friction and pressure in proportion', () => {
    const disc = E30.front as DiscBrake;
    const torque = discTorque(disc, Pa(50e5), 0.4);
    expect(discCStar(0.4)).toBe(0.8);
    expect(torque / (padForce(disc.calliper, Pa(50e5)) * disc.effectiveRadiusM)).toBeCloseTo(0.8, 12);
    expect(discTorque(disc, Pa(100e5), 0.4)).toBeCloseTo(2 * torque, 9);
    expect(discTorque(disc, Pa(50e5), 0.2)).toBeCloseTo(torque / 2, 9);
  });

  it('gives the same torque with a floating and a fixed calliper of the same clamping area', () => {
    const base = E30.front as DiscBrake;
    // One piston on one side against two smaller ones on each side: the pads are pressed alike.
    const fixed: DiscBrake = { ...base, calliper: { kind: 'fixed', pistonsM: [M(0.054 / Math.SQRT2), M(0.054 / Math.SQRT2)] } };
    expect(clampArea(fixed.calliper)).toBeCloseTo(clampArea(base.calliper), 12);
    expect(discTorque(fixed, Pa(70e5), 0.4)).toBeCloseTo(discTorque(base, Pa(70e5), 0.4), 9);
    // The stiffer bracket shows in the travel, not in the torque.
    expect(pistonTravel(new WheelFriction(fixed), Pa(70e5))).toBeLessThan(pistonTravel(new WheelFriction(base), Pa(70e5)));
  });

  it('needs 65 bar on the front wheels of the E30 at 1 g', () => {
    const car = carById('bmw-m3-e30')!;
    const { frontShare, cgHeightM, wheelbaseM } = car.body;
    const front = frontShare! + cgHeightM! / wheelbaseM;
    const torque = (drivingMassKg(car) * G * front * rollingRadiusM(parseTyreSize(car.tyre.size))) / 2;
    const bar = new WheelFriction(E30.front).pressureFor(Nm(torque), COLD_MU.street, true) / PA_PER_BAR;
    expect(bar).toBeGreaterThan(65 * 0.9);
    expect(bar).toBeLessThan(65 * 1.1);
    expect(new Hydraulics(E30).pedalFor(Pa(bar * PA_PER_BAR))).toBeLessThan(200);
  });

  // UN R13-H, Annex 3, 2.2, asks 2.44 m/s² of a car that has lost a part of its brakes, with 500 N on the pedal at most, and
  // FMVSS 135 the same 168 m from 100 km/h of one that has lost its booster.
  it.each(['bmw-m3-e30', 'porsche-718-cayman-gt4', 'luaz-969m'] as const)('%s: brakes at 2.44 m/s² with 500 N and no booster', (id) => {
    const car = carById(id)!;
    const torques = wheelTorques(brakesOf(id)!.spec, 500, { boosterFailed: true });
    const force = [FL, FR, RL, RR].reduce((sum, w) => sum + torques[w]!, 0) / rollingRadiusM(parseTyreSize(car.tyre.size));
    expect(force / drivingMassKg(car)).toBeGreaterThan(2.44);
  });

  it.each([['E30', E30, 'bmw-m3-e30'], ['GT4', GT4, 'porsche-718-cayman-gt4']] as const)('the %s stops as FMVSS 135 asks with a dead booster, and nowhere near a full stop', (_, spec, id) => {
    // S7.11: from 100 km/h within 168 m, with 500 N of the foot. A master cylinder of a class too small would let the leg
    // alone brake such a car as hard as the booster does; one too big fails the rule.
    const chassis = brakeChassis(id);
    const nm = new Float64Array(WHEELS);
    const foot = press(spec, 500, { boosterFailed: true });
    new ColdBrakes(spec).torques(foot.pressure, new Float64Array(WHEELS), nm);
    const decelG = nm.reduce((sum, x, w) => sum + x / chassis.corners[w]!.restWheelZM, 0) / (chassis.massKg * G);
    expect(decelG).toBeGreaterThan((100 / 3.6) ** 2 / (2 * 168 * G));
    expect(decelG).toBeLessThan(1);
  });

  it('shares the torque of the E30 by its pistons, 54² to 38²', () => {
    expect(new ColdBrakes(E30).frontShare()).toBeCloseTo(54 ** 2 / (54 ** 2 + 38 ** 2), 9);
  });
});

describe('the booster', () => {
  it.each([['E30, vacuum', E30], ['GT4, vacuum', GT4], ['Tesla, electromechanical', TESLA]] as const)('%s: past the knee the pressure grows by the foot alone', (_, spec) => {
    const master = (Math.PI * spec.master.boreM ** 2) / 4;
    const slope = (foot: number): number => (press(spec, foot + 1).pressure[FL]! - press(spec, foot).pressure[FL]!) / 1;
    const own = spec.pedalRatio / master;
    const knee = boosterKnee(spec.booster) / spec.pedalRatio;
    const gain = 'gain' in spec.booster ? spec.booster.gain : 1;
    expect(slope(knee * 0.5) / own).toBeCloseTo(gain, 6);
    expect(slope(knee * 1.1) / own).toBeCloseTo(1, 6);
    expect(press(spec, knee * 0.9).saturated).toBe(false);
    expect(press(spec, knee * 1.1).saturated).toBe(true);
    // The pressure itself has no step at the knee.
    expect(press(spec, knee * (1 + 1e-9)).pressure[FL]! / press(spec, knee * (1 - 1e-9)).pressure[FL]!).toBeCloseTo(1, 6);
  });

  it('gives Bosch\'s 6.2 kN at most on the Tesla', () => {
    const s = press(TESLA, 500);
    expect(s.masterN - s.pushrodN).toBeCloseTo(6200, 6);
  });

  it('leaves less pressure when it fails, at any foot', () => {
    for (const spec of [E30, GT4, TESLA, LUAZ] as const) {
      for (const foot of [20, 100, 300, 500]) expect(press(spec, foot, { boosterFailed: true }).pressure[FL]!).toBeLessThan(press(spec, foot).pressure[FL]!);
      const none = press({ ...spec, booster: { kind: 'none' } }, 100);
      expect(press(spec, 100, { boosterFailed: true }).bar).toEqual(none.bar);
    }
  });

  it('in the front line of the LuAZ alone moves the split forwards', () => {
    // The spring at the pedal holds the rear back as well, so the servo is seen alone without it.
    const servoOnly = { ...LUAZ, rearLimiter: null };
    const { bar } = press(servoOnly, 100);
    const gain = LUAZ.booster.kind === 'line-vacuum' ? LUAZ.booster.gain : 0;
    expect(bar[FL]! / bar[RL]!).toBeCloseTo(gain, 9);
    const share = (foot: number, faults = {}): number => {
      const t = wheelTorques(servoOnly, foot, faults);
      return t[FL]! / (t[FL]! + t[RL]!);
    };
    expect(share(100)).toBeGreaterThan(share(100, { boosterFailed: true }) + 0.1);
  });

  it('by wire holds the pressure asked for, and opens the straight way when it fails', () => {
    const wire: BrakeSpec = { ...TESLA, booster: { kind: 'by-wire', paPerN: 60_000, maxPa: Pa(180e5), simulatorNPerM: 5000 } };
    expect(specProblems(wire)).toEqual([]);
    expect(press(wire, 100).bar[FL]).toBeCloseTo(60, 9);
    expect(press(wire, 100).pedalTravelM).toBeCloseTo(0.02, 12);
    expect(press(wire, 500).bar[FL]).toBeCloseTo(180, 9);
    // The foot does not feel air in the lines: it stands on the simulator.
    expect(press(wire, 100, { airM3: [M3(5e-6), M3(0)] }).pedalTravelM).toBe(press(wire, 100).pedalTravelM);
    // Whatever moves the pedal, its travel is the two strokes times the lever.
    const { stroke, pedalTravelM } = press(wire, 100);
    expect((stroke[0]! + stroke[1]!) * wire.pedalRatio).toBeCloseTo(pedalTravelM, 12);
    const failed = press(wire, 100, { boosterFailed: true });
    expect(failed.bar).toEqual(press({ ...TESLA, booster: { kind: 'none' } }, 100).bar);
    expect(failed.bar[FL]).toBeGreaterThan(0);
  });

  it('has a way back from the pressure to the foot', () => {
    for (const spec of [E30, GT4, TESLA, LUAZ] as const) {
      const hydraulics = new Hydraulics(spec);
      for (const foot of [10, 60, 150, 400]) {
        const s = press(spec, foot);
        for (const c of [0, 1] as const) {
          if (s.stroke[c]! < spec.master.strokeM - 1e-9) expect(hydraulics.pedalFor(Pa(s.circuit[c]!), c)).toBeCloseTo(foot, 6);
        }
      }
    }
  });
});

describe('two circuits', () => {
  it('leave the LuAZ its rear brakes and no booster when the front one is lost', () => {
    const s = press(LUAZ, 300, { broken: [true, false] });
    expect(s.bar[FL]).toBe(0);
    expect(s.bar[FR]).toBe(0);
    // The rear has the foot's own pressure past the spring, as it always does: the servo stands in the line that broke.
    const foot = (300 * LUAZ.pedalRatio) / ((Math.PI * LUAZ.master.boreM ** 2) / 4);
    const { kneePa, slope } = LUAZ.rearLimiter!;
    const own = kneePa + slope * (foot - kneePa);
    expect(s.pressure[RL]).toBeCloseTo(own, 6);
    expect(s.pressure[RR]).toBeCloseTo(own, 6);
    expect(s.saturated).toBe(false);
    // What is left is a small part of what was there.
    const sum = (t: number[]): number => t.reduce((a, b) => a + b, 0);
    const left = sum(wheelTorques(LUAZ, 300, { broken: [true, false] })) / sum(wheelTorques(LUAZ, 300));
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(0.3);
  });

  it('split diagonally leave one front and one rear wheel on opposite sides', () => {
    const diagonal: BrakeSpec = { ...E30, circuits: 'diagonal' };
    const s = press(diagonal, 200, { broken: [true, false] });
    expect([...s.pressure].map((p) => p > 0)).toEqual([false, true, true, false]);
    expect(([FL, FR, RL, RR] as const).map((w) => circuitOf('diagonal', w))).toEqual([0, 1, 1, 0]);
    const whole = wheelTorques(diagonal, 200);
    const half = wheelTorques(diagonal, 200, { broken: [true, false] });
    expect(half.reduce((a, b) => a + b) / whole.reduce((a, b) => a + b)).toBeCloseTo(0.5, 9);
  });

  it('take a longer pedal with one broken, and give nothing with both', () => {
    const whole = press(E30, 100);
    const half = press(E30, 100, { broken: [false, true] });
    expect(half.bar[FL]).toBeCloseTo(whole.bar[FL]!, 9);
    expect(half.pedalTravelM).toBeGreaterThan(whole.pedalTravelM);
    expect(half.floored).toBe(false);
    const none = press(E30, 100, { broken: [true, true] });
    expect(none.bar).toEqual([0, 0, 0, 0]);
    expect(none.floored).toBe(true);
  });
});

describe('the volume of the fluid', () => {
  /** What a chamber of the E30's master cylinder moves in all, m³: air is much or little against it. */
  const stroke = ((Math.PI * E30.master.boreM ** 2) / 4) * E30.master.strokeM;

  it.each(BRAKE_RECORDS.map((r) => [r.car, r.spec] as const))('%s: a hard foot stays off the floor', (_, spec) => {
    const s = press(spec, 500);
    expect(s.floored).toBe(false);
    expect(Math.max(...s.stroke)).toBeLessThan(spec.master.strokeM);
    // A road car's pedal goes down by a few centimetres.
    expect(s.pedalTravelM).toBeGreaterThan(0.02);
    expect(s.pedalTravelM).toBeLessThan(0.13);
    expect(press(spec, 0).pedalTravelM).toBe(0);
  });

  it('grows with the pressure, and air takes most of the pedal for a little of it', () => {
    const air = { airM3: [M3(2e-6), M3(0)] as [M3, M3] };
    let last = 0;
    for (const foot of [10, 40, 80, 160, 320]) {
      const travel = press(E30, foot).pedalTravelM;
      expect(travel).toBeGreaterThan(last);
      last = travel;
    }
    // While the stroke lasts, air costs travel and no pressure.
    const sound = press(E30, 40);
    const spongy = press(E30, 40, air);
    expect(spongy.bar[FL]).toBeCloseTo(sound.bar[FL]!, 9);
    const extra = (spongy.pedalTravelM - sound.pedalTravelM) / E30.pedalRatio;
    const p = sound.pressure[FL]!;
    expect(extra * ((Math.PI * E30.master.boreM ** 2) / 4)).toBeCloseTo((2e-6 * p) / (101_325 + p), 12);
  });

  it('is less behind a rear limiter, and the stroke still ends where the volume does', () => {
    const limited: BrakeSpec = { ...E30, rearLimiter: { kneePa: Pa(30e5), slope: 0.3 } };
    const area = (Math.PI * E30.master.boreM ** 2) / 4;
    // Below the knee the valve is open: the same pedal. Above it the rear callipers stretch less.
    expect(press(limited, 40).pedalTravelM).toBe(press(E30, 40).pedalTravelM);
    const saved = press(E30, 200).pedalTravelM - press(limited, 200).pedalTravelM;
    const perPa = 2 * wheelVolume(E30.rear).perPa;
    const kept = press(E30, 200).pressure[RL]! - press(limited, 200).pressure[RL]!;
    expect((saved / E30.pedalRatio) * area).toBeCloseTo(perPa * kept, 12);
    // On the floor the circuit holds exactly the cylinder's volume, whichever side of the knee it ends on.
    const hydraulics = new Hydraulics(limited);
    const sides = new Set<boolean>();
    for (const share of [0, 0.4, 0.8, 1.2]) {
      const air = M3(share * stroke);
      const most = hydraulics.strokePressure(1, air);
      sides.add(most > 30e5);
      expect(hydraulics.volumeAt(1, most, air) / (area * E30.master.strokeM)).toBeCloseTo(1, 9);
    }
    expect(sides.size).toBe(2);
  });

  it('puts the foot on the floor when the air is more than the stroke', () => {
    const air = (share: number) => ({ airM3: [M3(share * stroke), M3(0)] as [M3, M3] });
    let last = Infinity;
    for (const share of [0, 0.4, 0.6, 0.8, 1.2]) {
      const { pressure } = press(E30, 300, air(share));
      expect(pressure[FL]!).toBeLessThanOrEqual(last);
      last = pressure[FL]!;
    }
    const boiled = press(E30, 300, air(1.2));
    expect(boiled.bar[FL]).toBeLessThan(5);
    // The circuit without it still works, over a piston that stands on the bottom.
    expect(boiled.bar[RL]).toBeCloseTo(press(E30, 300).bar[RL]!, 9);
    expect(boiled.stroke[0]).toBeCloseTo(E30.master.strokeM, 9);
    // A harder foot changes nothing in it: the pedal is on the floor for that circuit.
    expect(press(E30, 500, air(1.2)).bar[FL]).toBeCloseTo(boiled.bar[FL]!, 9);
    expect(press(E30, 500, { airM3: [M3(1.2 * stroke), M3(1.2 * stroke)] }).floored).toBe(true);
  });
});

describe('the pressure of each wheel', () => {
  it('passes a rear limiter by its knee and slope, whichever circuit feeds it', () => {
    const limiter = { kneePa: Pa(30e5), slope: 0.3 };
    expect(limitRear(Pa(20e5), limiter)).toBe(20e5);
    expect(limitRear(Pa(80e5), limiter)).toBeCloseTo(45e5, 6);
    expect(limitRear(Pa(80e5), null)).toBe(80e5);
    for (const circuits of ['front-rear', 'diagonal'] as const) {
      const { bar } = press({ ...E30, circuits, rearLimiter: limiter }, 200);
      expect(bar[FL]).toBe(bar[FR]);
      expect(bar[RL]).toBe(bar[RR]);
      expect(bar[RL]).toBeCloseTo(30 + 0.3 * (bar[FL]! - 30), 9);
    }
  });

  it('asks each wheel for its own torque and no other', () => {
    for (const spec of [E30, LUAZ] as const) {
      const brakes = new ColdBrakes(spec);
      for (let w = 0; w < WHEELS; w++) {
        const pressure = [0, 0, 0, 0];
        pressure[w] = 40e5;
        const out = new Float64Array(WHEELS);
        brakes.torques(pressure, [30, 30, 30, 30], out);
        expect([...out].map((t) => t > 0)).toEqual([FL, FR, RL, RR].map((x) => x === w));
      }
    }
  });

  it('takes the way each wheel turns: two leading shoes are weak backwards, one of each kind are not', () => {
    const brakes = new ColdBrakes({ ...LUAZ, front: { ...(LUAZ.front as DrumBrake), layout: 'duplex' } });
    const run = (omega: number): number[] => {
      const out = new Float64Array(WHEELS);
      brakes.torques([40e5, 40e5, 40e5, 40e5], [omega, omega, omega, omega], out);
      return [...out];
    };
    const [forward, back, still] = [run(30), run(-30), run(0)];
    expect(forward[FL]!).toBeGreaterThan(2 * back[FL]!);
    expect(forward[RL]).toBeCloseTo(back[RL]!, 9);
    expect(still).toEqual(forward);
  });
});

describe('the records of the cars', () => {
  const specs = BRAKE_RECORDS.flatMap((r) => [
    [r.car, r] as const,
    ...r.options.map((o) => [`${r.car} ${o.id}`, o] as const),
  ]);

  it('stand on cars of the site, one to a page', () => {
    for (const r of BRAKE_RECORDS) expect(carById(r.car) ?? electricCarById(r.car), r.car).toBeDefined();
    expect(new Set(BRAKE_RECORDS.map((r) => r.page)).size).toBe(BRAKE_RECORDS.length);
  });

  it.each(specs)('%s: can be built', (_, r) => {
    expect(specProblems(r.spec)).toEqual([]);
  });

  // That every field has an origin is tests/provenance.test.ts.
  it.each(specs)('%s: calls unverified only fields that are there', (_, r) => {
    const fields = specFields(r.spec);
    for (const path of r.unverified) expect(fields.some((f) => f === path || f.startsWith(`${path}.`)), path).toBe(true);
    expect(fields.some((f) => !isUnverified(r, f))).toBe(true);
  });

  it.each(BRAKE_RECORDS.map((r) => [r.car, r] as const))('%s: stops at 0.8 g with a foot FMVSS 135 allows', (id, r) => {
    const car = (carById(id) ?? electricCarById(id))!;
    const z = 0.8;
    const load = Math.min(1, car.body.frontShare! + (z * cgHeightOf(car).m) / car.body.wheelbaseM);
    const wheel = (drivingMassKg(car) * G * z * load * rollingRadiusM(parseTyreSize(car.tyre.size))) / 2;
    const friction = new WheelFriction(r.spec.front);
    const mu = COLD_MU[r.spec.front.kind === 'disc' ? r.spec.front.pad : r.spec.front.lining];
    const foot = new Hydraulics(r.spec).pedalFor(friction.pressureFor(Nm(wheel), mu, true));
    expect(foot).toBeGreaterThan(20);
    expect(foot).toBeLessThan(500);
  });

  it('name the option a stop was measured with, when it is one of theirs', () => {
    for (const r of BRAKE_RECORDS) {
      for (const stop of r.measured) {
        if (stop.option !== null) expect(r.options.map((o) => o.id)).toContain(stop.option);
        // Shown to the visitor as it is, so it may hold a name and a size and no words.
        if (stop.tyres !== null) expect(stop.tyres).toMatch(/\d/);
      }
    }
  });

  it('are refused when they cannot be built', () => {
    const fields = (spec: BrakeSpec): string[] => specProblems(spec).map((p) => p.field);
    const disc = GT4.front as DiscBrake;
    expect(fields({ ...GT4, front: { ...disc, innerM: M(0.4) } })).toContain('front.innerM');
    expect(fields({ ...GT4, front: { ...disc, cheekM: M(0.018) } })).toContain('front.cheekM');
    expect(fields({ ...GT4, front: { ...disc, calliper: { kind: 'fixed', pistonsM: [M(0.07), M(0.07), M(0.07)] } } })).toContain('front.calliper.pistonsM');
    expect(fields({ ...GT4, pedalRatio: Number.NaN })).toContain('pedalRatio');
    expect(fields({ ...GT4, parking: LUAZ.parking })).toContain('parking.kind');
  });
});

describe('the core', () => {
  const reached = (...files: string[]): string[] => {
    const seen = new Set<string>();
    const walk = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const edge of importsOf(file)) walk(edge.to);
    };
    files.forEach(walk);
    return [...seen];
  };

  it('reaches no page, scene, sound or text', () => {
    const core = reached(...['spec', 'friction', 'hydraulics', 'wheel-brakes', 'record'].map((file) => `src/brakes/${file}.ts`));
    expect(core.filter((f) => !/^src\/(brakes|vehicle|shared)\//.test(f))).toEqual([]);
  });

  it('gets its records without a word of the pages: the workers read them too', () => {
    const records = reached('src/data/brake-records.ts');
    expect(records.filter((f) => !/^src\/(brakes|vehicle|shared|data\/stated|data\/brakes)\//.test(f))).toEqual(['src/data/brake-records.ts']);
  });
});
