// Stability control (src/brakes/esp.ts) and its manoeuvres: the sine with dwell of FMVSS 126 and the moose test. What the
// rule asks is asked on a dry road; on wet and snow the claim is our own, that the car does not spin where it would.

import { describe, expect, it } from 'vitest';
import { electronicsOf } from '../src/brakes/abs.ts';
import { BrakeUnit, newBrakeDemand, newSensorReadings, type BrakeController } from '../src/brakes/control.ts';
import { ESP_MIN_MS, espElectronicsOf, LATE_S, MOST_PRESSURE, NO_WHEEL, OVERSTEER_BAND, StabilityControl } from '../src/brakes/esp.ts';
import { Hydraulics } from '../src/brakes/hydraulics.ts';
import { readSensors, unitCarOf } from '../src/brakes/runs/free-car-unit.ts';
import { DWELL_LIMITS, dwellAmplitudes, dwellSteer, goesAside, settles, SINE_HZ, STEER_ENDS_S, type SineDwellResult } from '../src/brakes/runs/sine-dwell.ts';
import { RULE_SPEED, SlowSteerRun } from '../src/brakes/runs/slow-steer.ts';
import { StopRun, type StopSetup } from '../src/brakes/runs/stop.ts';
import { fitUnit } from '../src/brakes/runs/unit-on-car.ts';
import { M, Ms, Nm, Pa, RadS, S, type Rad } from '../src/brakes/units.ts';
import { ColdBrakes } from '../src/brakes/wheel-brakes.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { espFit, espMooseOf, sineDwellOf, sineDwellSeriesOf, steadyCornering, steeringRatio, type StabilityRequest } from '../src/data/brake-stability.ts';
import { brakeChassis } from '../src/data/brake-stops.ts';
import { freeCarOf } from '../src/suspension/own-tyres.ts';
import { MooseSearch } from '../src/suspension/moose.ts';
import { newSkidpadTrace, SKIDPAD_RADIUS_M, SkidpadRun } from '../src/suspension/skidpad.ts';
import { G } from '../src/vehicle/constants.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';

const E30 = 'bmw-m3-e30';
const GT4 = 'porsche-718-cayman-gt4';
const TESLA = 'tesla-model-3-lr-awd';
const DEG = Math.PI / 180;
const CARS = [
  { car: E30, tyre: 'street' },
  { car: GT4, tyre: 'semi' },
  { car: TESLA, tyre: 'street' },
] as const satisfies readonly Partial<StabilityRequest>[];
/** On snow the cars are shod for it; what a summer tyre has left there has a test of its own. */
const shod = <T extends string>(tyre: T, surface: string): T | 'winter' => (surface === 'snow' ? 'winter' : tyre);
const EIGHT = (8 * DEG) as Rad;

const dwell = (r: StabilityRequest, amplitude = EIGHT): SineDwellResult => sineDwellOf({ ...r, amplitude }).finish();

describe('the test of FMVSS 126', () => {
  it('steers one period of 0.7 Hz with half a second at its second peak', () => {
    const at = (t: number): number => dwellSteer(EIGHT, S(t));
    expect(at(0.25 / SINE_HZ)).toBeCloseTo(EIGHT, 12);
    expect(at(0.5 / SINE_HZ)).toBeCloseTo(0, 12);
    for (const t of [0, 0.2, 0.49]) expect(at(0.75 / SINE_HZ + t)).toBeCloseTo(-EIGHT, 12);
    expect(at(STEER_ENDS_S)).toBe(0);
    expect(STEER_ENDS_S).toBeCloseTo(1.9286, 4);
    // No jumps anywhere: the wheel is turned, not thrown over.
    for (let t = 0; t < 2.1; t += 0.001) expect(Math.abs(at(t + 0.001) - at(t))).toBeLessThan(EIGHT * 2 * Math.PI * SINE_HZ * 0.001 * 1.01);
  });

  it('raises the amplitude from 1.5 A by 0.5 A to 6.5 A or 270° of the steering wheel, never past 300°', () => {
    // A of 30° at the steering wheel: 6.5 A is 195°, so the last run is at 270°.
    const wheel = dwellAmplitudes((2 * DEG) as Rad, 15).map((a) => (a * 15) / DEG);
    expect(wheel[0]).toBeCloseTo(45, 9);
    expect(wheel[1]).toBeCloseTo(60, 9);
    expect(wheel.at(-1)).toBeCloseTo(270, 9);
    expect(wheel).toHaveLength(16);
    // Of 42°, 6.5 A is 273°; of 60° it is 390°, and the last run is at 300°.
    expect((dwellAmplitudes((2.8 * DEG) as Rad, 15).at(-1)! * 15) / DEG).toBeCloseTo(273, 9);
    expect((dwellAmplitudes((4 * DEG) as Rad, 15).at(-1)! * 15) / DEG).toBeCloseTo(300, 9);
  });

  it('knows the car by its slow steer: a car that understeers, with the gradient the skidpad gives', () => {
    for (const { car, tyre } of CARS) {
      const chassis = brakeChassis(car, tyre);
      const { steerAt03g, gradient, characteristicMs } = steadyCornering(chassis);
      expect(characteristicMs).toBeCloseTo(Math.sqrt(chassis.wheelbaseM / gradient), 9);
      expect(characteristicMs * 3.6, car).toBeGreaterThan(60);
      expect(characteristicMs * 3.6, car).toBeLessThan(120);
      const onSkidpad = new SkidpadRun(chassis, { untilG: 0.45 }).finish().gradient;
      expect(Math.abs((gradient * G) / onSkidpad - 1), car).toBeLessThan(0.25);
      // What steers it to 0.3 g is the bend's own angle and the understeer.
      expect(Math.abs(steerAt03g / ((0.3 * G * chassis.wheelbaseM) / RULE_SPEED ** 2 + gradient * 0.3 * G) - 1), car).toBeLessThan(0.1);
    }
  });
});

// The runs are many seconds of a car's time, and the machine is shared.
describe('stability control on a dry road', { timeout: 60_000 }, () => {
  const lost: Array<{ car: string; m: number }> = [];
  // The GT4 on road tyres too: its own semi-slicks forgive it the most.
  for (const { car, tyre } of [...CARS, { car: GT4, tyre: 'street' } as const])
    it(`${car}, ${tyre}: every amplitude of the rule stays within 35 and 20 %, and goes 1.83 m aside where it is asked to`, () => {
      const on = sineDwellSeriesOf({ car, tyre, esp: true });
      const off = sineDwellSeriesOf({ car, tyre, esp: false });
      const without = off.finish();
      const results = on.finish();
      expect(results.length).toBeGreaterThan(8);
      results.forEach((r, k) => {
        const at = `${car}, ${(r.amplitude / DEG).toFixed(1)}°`;
        expect(settles(r), at).toBe(true);
        if (on.asksAside(r)) expect(r.aside, at).toBeGreaterThan(DWELL_LIMITS.aside);
        expect(goesAside(r) || !on.asksAside(r)).toBe(true);
        lost.push({ car, m: without[k]!.aside - r.aside });
      });
      expect(on.passes).toBe(true);
    });

  // The control was chosen by 0.3 m on every car. Since then the GT4 stands on the springs of a car made for semi-slicks
  // and gives up a little more (docs/brake-model.md).
  it('takes no more than 0.3 m of the way aside, and 0.4 m from the GT4', () => {
    expect(lost.length).toBeGreaterThan(36);
    for (const { car, m } of lost) expect(m, car).toBeLessThan(car === GT4 ? 0.4 : 0.3);
  });
});

describe('stability control on wet and snow', { timeout: 60_000 }, () => {
  for (const surface of ['wet', 'snow'] as const)
    for (const { car, tyre } of CARS)
      it(`${car}, ${surface}: at 8° it turns at under 35 % after a second, its body at under 10°`, () => {
        const own = shod(tyre, surface);
        const on = dwell({ car, tyre: own, surface, esp: true });
        expect(Math.abs(on.first)).toBeLessThan(DWELL_LIMITS.first);
        expect(Math.abs(on.second)).toBeLessThan(DWELL_LIMITS.second);
        expect(on.slip / DEG).toBeLessThan(10);
        expect(on.slip).toBeLessThan(dwell({ car, tyre: own, surface, esp: false }).slip);
      });

  it('without it the same steering spins the car: the GT4 and the Tesla on wet and on snow at 8°', () => {
    const off = (car: string, tyre: 'semi' | 'street' | 'winter', surface: 'wet' | 'snow', deg = 8): number => Math.abs(dwell({ car, tyre, surface, esp: false }, (deg * DEG) as Rad).first);
    expect(off(GT4, 'winter', 'snow')).toBeGreaterThan(0.8);
    expect(off(GT4, 'semi', 'wet', 3)).toBeLessThan(0.35);
    expect(off(GT4, 'semi', 'wet')).toBeGreaterThan(0.8);
    expect(off(GT4, 'semi', 'wet', 14)).toBeGreaterThan(0.5);
    expect(off(GT4, 'street', 'wet')).toBeGreaterThan(0.8);
    expect(off(TESLA, 'street', 'wet')).toBeGreaterThan(0.8);
    expect(off(TESLA, 'winter', 'snow')).toBeGreaterThan(0.8);
    expect(Math.abs(dwell({ car: GT4, tyre: 'semi', surface: 'wet', esp: true }, (14 * DEG) as Rad).first)).toBeLessThan(0.35);
  });

  it('finds the grip of the road from what the car shows, without being told', () => {
    for (const surface of ['wet', 'snow'] as const) {
      const run = sineDwellOf({ car: GT4, tyre: shod('semi', surface), surface, esp: true, amplitude: EIGHT });
      const esp = run.unit!.unit.controllers.find((c) => c instanceof StabilityControl)!;
      const dry = esp.roadGrip;
      const { car } = run;
      const step = car.step.bind(car);
      let shown = 0;
      let believed = Infinity;
      car.step = (dt) => {
        step(dt);
        shown = Math.max(shown, Math.abs(car.ay));
        // While the steering waits at its peak.
        if (car.t > 1.3 && car.t < 1.5) believed = Math.min(believed, esp.roadGrip);
      };
      run.finish();
      expect(shown).toBeLessThan(0.9 * dry);
      expect(believed, surface).toBeLessThan(1.1 * shown);
      expect(believed, surface).toBeGreaterThan(0.5 * shown);
    }
  });
});

describe('the wheel it brakes', () => {
  for (const { car, tyre } of CARS)
    it(`${car}: one at a time, the front outer against oversteer or the rear inner against understeer, and no engine`, () => {
      const run = sineDwellOf({ car, tyre, surface: 'wet', esp: true, amplitude: (12 * DEG) as Rad });
      const { unit } = run.unit!;
      const esp = unit.controllers.find((c) => c instanceof StabilityControl)!;
      const step = run.car.step.bind(run.car);
      const seen = new Set<number>();
      run.car.step = (dt) => {
        const { r } = run.car;
        step(dt);
        const raised = [FL, FR, RL, RR].filter((w) => unit.demand.raise[w]! > 0);
        expect(raised.length).toBeLessThanOrEqual(1);
        expect(raised[0] ?? NO_WHEEL).toBe(esp.wheel);
        expect(unit.demand.engineNm).toBe(raised.length ? 0 : Infinity);
        if (!raised.length) return;
        const wheel = raised[0]!;
        seen.add(wheel);
        // Turning more to the left than asked, or less to the right: a wheel on the right.
        expect(wheel === FR || wheel === RR).toBe(r > esp.wanted);
        // At a front wheel the car turns past what is asked, at a rear one it falls short.
        expect(wheel === FL || wheel === FR).toBe((r - esp.wanted) * r > 0);
      };
      run.finish();
      expect(seen.has(FL)).toBe(true);
      expect(seen.has(FR)).toBe(true);
      const { log, unit: fitted } = run.unit!;
      expect(fitted).toBe(unit);
      expect(log.n).toBe(run.trace.n);
      expect(Math.max(...log.pressure)).toBeGreaterThan(5e5);
      expect(new Set(log.wheel).has(FL)).toBe(true);
    });

  it('is the other one of the axle for the same bend the other way', () => {
    const chassis = brakeChassis(E30, 'street');
    const { handling } = steadyCornering(chassis);
    const [left, right] = [1, -1].map((side) => {
      const esp = new StabilityControl(unitCarOf(freeCarOf(chassis)), handling);
      const seen: number[][] = [];
      for (let k = 0; k < 6000; k++) {
        const t = k / 3000;
        const demand = newBrakeDemand();
        const sense = { ...newSensorReadings(), driver: new Float64Array(4), speed: Ms(20), steer: (side * 0.1 * Math.sin(3 * t)) as Rad, yawRate: RadS(side * 0.7 * Math.sin(3 * t - 0.6)), ay: side * 6 * Math.sin(3 * t - 0.4) };
        esp.step(sense as never, demand, S(1 / 3000));
        const [fl, fr, rl, rr] = demand.raise as unknown as [number, number, number, number];
        seen.push(side > 0 ? [fl, fr, rl, rr] : [fr, fl, rr, rl]);
      }
      return seen;
    });
    expect(right).toEqual(left);
    expect([0, 1, 2, 3].filter((w) => left!.some((raise) => raise[w]! > 0)).length).toBeGreaterThan(2);
  });

  it('is braked on top of the foot, and the anti-lock still has the last word', () => {
    const chassis = brakeChassis(GT4, 'semi');
    const unitCar = unitCarOf(freeCarOf(chassis));
    const { handling } = steadyCornering(chassis);
    const esp = new StabilityControl(unitCar, handling);
    const demand = newBrakeDemand();
    // Straight ahead by the steering, and turning left all the same.
    const sense = { ...newSensorReadings(), wheel: new Float64Array(4), accel: new Float64Array(4), driver: Float64Array.of(3e6, 3e6, 1e6, 1e6), pressure: new Float64Array(4), speed: Ms(20), steer: 0 as Rad, yawRate: RadS(0.22) };
    esp.step(sense as never, demand, S(1 / 3000));
    expect(demand.raise[FR]!).toBeCloseTo(3e6 + MOST_PRESSURE, 3);
    const own = electronicsOf(brakesOf(GT4)!.spec, unitCar);
    const all = espElectronicsOf(brakesOf(GT4)!.spec, unitCar, handling);
    expect(all).toHaveLength(own.length + 1);
    expect(new BrakeUnit(unitCar, all).controllers.map((c) => c.place).at(-1)).toBe('anti-lock');
  });

  it('a sportier mode widens the band it lets the car off its turn by', () => {
    const chassis = brakeChassis(GT4, 'semi');
    const make = (bands: number): StabilityControl => Object.assign(new StabilityControl(unitCarOf(freeCarOf(chassis)), steadyCornering(chassis).handling), { bands });
    const wheelAt = (bands: number, over: number): number => {
      const esp = make(bands);
      esp.step({ ...newSensorReadings(), driver: new Float64Array(4), speed: Ms(20), steer: 0 as Rad, yawRate: RadS(over) } as never, newBrakeDemand(), S(1 / 3000));
      return esp.wheel;
    };
    expect([1.05, 1.2, 1.3].map((x) => wheelAt(1.25, x * OVERSTEER_BAND))).toEqual([NO_WHEEL, NO_WHEEL, FR]);
    expect(wheelAt(1, 1.05 * OVERSTEER_BAND)).toBe(FR);
  });

  it('asks for the turn of a car as late as this one is', () => {
    // The steering is stepped at 20 m/s: the unit's turn is half way within 0.01 s of the car's, and ends where the car ends.
    const STEPPED = 300;
    for (const { car, tyre } of CARS) {
      const chassis = brakeChassis(car, tyre);
      const free = freeCarOf(chassis);
      free.place(0, 0, 0, 20, 0);
      const esp = new StabilityControl(unitCarOf(free), steadyCornering(chassis).handling);
      const readings = newSensorReadings();
      const [asked, turned]: [number[], number[]] = [[], []];
      for (let k = 0; k < 4500; k++) {
        free.steer = k < STEPPED ? 0 : 0.01;
        free.setDrive(0);
        free.step(1 / 3000);
        esp.step({ ...readSensors(free, readings), driver: new Float64Array(4), speed: Ms(free.u), wheel: new Float64Array(4) } as never, newBrakeDemand(), S(1 / 3000));
        asked.push(esp.wanted);
        turned.push(free.r);
      }
      const half = (x: number[]): number => (x.findIndex((v) => Math.abs(v) > Math.abs(x.at(-1)!) / 2) - STEPPED) / 3000;
      expect(Math.abs(half(asked) - half(turned)), car).toBeLessThan(0.01);
      expect(half(turned), car).toBeGreaterThan(0.05);
      expect(asked.at(-1)! / turned.at(-1)!, car).toBeCloseTo(1, 1);
    }
  });

  it('is not for a car without an anti-lock', () => {
    expect(brakesOf('luaz-969m')!.spec.abs).toBeFalsy();
    expect(() => sineDwellOf({ car: 'luaz-969m', esp: true, amplitude: EIGHT })).toThrow(/anti-lock/);
  });
});

describe('the moose test', { timeout: 60_000 }, () => {
  for (const { car, tyre } of CARS)
    it(`${car}: the same driver is no slower with it, to a step of the search`, () => {
      for (const surface of ['dry', 'wet', 'snow'] as const) {
        const [without, withIt] = [false, true].map((esp) => espMooseOf({ car, tyre: shod(tyre, surface), surface, esp }).finish().passKmh) as [number, number];
        expect(without, `${car}, ${surface}`).toBeGreaterThanOrEqual(30);
        expect(withIt, `${car}, ${surface}`).toBeGreaterThanOrEqual(car === GT4 && surface === 'dry' ? without - 2 : without);
      }
    });

  it('begins at 30 km/h on snow, where 40 is too fast for a road car, and at the 40 of the suspension section on dry', () => {
    const at = (surface: 'dry' | 'wet' | 'snow'): number => espMooseOf({ car: TESLA, tyre: 'street', surface, esp: true }).search.current.entryKmh;
    expect([at('dry'), at('wet'), at('snow')]).toEqual([40, 30, 30]);
    expect(espMooseOf({ car: TESLA, tyre: 'winter', surface: 'snow', esp: true }).finish().passKmh).toBeLessThan(40);
  });

  it('has a figure where the search used to give up at its first speed: winter tyres on wet, and slicks the driver weaves on at 30 km/h', () => {
    expect(espMooseOf({ car: TESLA, tyre: 'winter', surface: 'wet', esp: false }).finish().passKmh).toBeGreaterThanOrEqual(30);
    const slick = espMooseOf({ car: GT4, tyre: 'slick', surface: 'gravel', esp: true });
    expect(slick.finish().passKmh).toBeGreaterThan(40);
    expect(slick.unitOf(slick.search.lastPass!)).not.toBeNull();
  });

  // A summer tyre holds 0.08 to 0.16 of a dry road on snow: no driver and no control takes it round the cones at 30 km/h.
  it('is failed on snow by summer tyres at the first speed, with the unit too', () => {
    for (const { car, tyre } of CARS) expect(espMooseOf({ car, tyre, surface: 'snow', esp: true }).finish().passKmh, car).toBeNaN();
  });

  it('still says that nobody passes on ice, not even at the first speed, after one more', () => {
    const moose = espMooseOf({ car: GT4, tyre: 'semi', surface: 'ice', esp: true });
    const { passKmh, failKmh } = moose.finish();
    expect(moose.search.firstFail!.entryKmh).toBe(32);
    expect([passKmh, failKmh]).toEqual([Number.NaN, 30]);
  });

  it('gains where the car spins: the GT4 on wet by two steps of the search', () => {
    const [off, on] = [false, true].map((esp) => espMooseOf({ car: GT4, tyre: 'semi', surface: 'wet', esp }).finish().passKmh);
    expect(on! - off!).toBeGreaterThanOrEqual(4);
  });

  it('without a unit is the search of the suspension section, and in portions gives the same', () => {
    const own = new MooseSearch(brakeChassis(E30, 'street')).finish();
    const here = espMooseOf({ car: E30, tyre: 'street', esp: false });
    expect(here.finish()).toEqual(own);
    expect(here.unitOf(here.search.lastPass!)).toBeNull();
    const whole = espMooseOf({ car: E30, tyre: 'street', surface: 'wet', esp: true });
    const parts = espMooseOf({ car: E30, tyre: 'street', surface: 'wet', esp: true });
    let portions = 0;
    whole.finish();
    while (!parts.advance(0)) portions++;
    expect(portions).toBeGreaterThan(20);
    expect(parts.search.result()).toEqual(whole.search.result());
    const { lastPass, firstFail } = parts.search;
    expect(Buffer.from(lastPass!.trace.x.buffer).equals(Buffer.from(whole.search.lastPass!.trace.x.buffer))).toBe(true);
    // Both runs a scene plays keep what the unit did, sample for sample.
    for (const run of [lastPass!, firstFail!]) expect(parts.unitOf(run)!.log.n).toBe(run.trace.n);
  });
});

describe('where there is nothing to correct', { timeout: 60_000 }, () => {
  /** Every sample a run recorded, in one array. */
  const bytes = (trace: ReturnType<typeof newSkidpadTrace>): number[] => Object.values(trace).flatMap((x) => (typeof x === 'number' ? [x] : [...(x as Float32Array)]));

  it.each([12, 20, SKIDPAD_RADIUS_M, 80])('a steady circle at 0.5 g is the one without a unit, bit for bit: %d m of radius', (radiusM) => {
    for (const { car, tyre } of CARS) {
      const chassis = brakeChassis(car, tyre);
      const plain = new SkidpadRun(chassis, { untilG: 0.5, radiusM });
      const fitted = new SkidpadRun(chassis, { untilG: 0.5, radiusM });
      const { log } = fitUnit(fitted.car, espFit(car, chassis), fitted.trace);
      plain.finish();
      fitted.finish();
      expect(log.n).toBeGreaterThan(50);
      expect(bytes(fitted.trace), car).toEqual(bytes(plain.trace));
      expect([fitted.car.x, fitted.car.r, ...fitted.car.bus.omega]).toEqual([plain.car.x, plain.car.r, ...plain.car.bus.omega]);
    }
  });

  // A driven wheel does not bound the speed from below, and the Tesla has no other. Its accelerometer reads a part of
  // what holds it in the bend as slowing down, and a unit that believed that would brake it for a spin it is not in.
  it('knows how fast the Tesla goes round a tight bend with every wheel driven', () => {
    const chassis = brakeChassis(TESLA, 'street');
    const run = new SkidpadRun(chassis, { untilG: 0.8, radiusM: 15 });
    const { unit } = fitUnit(run.car, espFit(TESLA, chassis), run.trace);
    const step = run.car.step.bind(run.car);
    let off = 0;
    run.car.step = (dt) => {
      step(dt);
      off = Math.max(off, Math.abs(unit.estimator.speed - run.car.u));
    };
    run.finish();
    expect(run.car.u).toBeGreaterThan(10);
    expect(off).toBeLessThan(0.3);
  });

  it('so are a straight and the slow steer of the rule up to 0.5 g', () => {
    for (const { car, tyre } of CARS) {
      const chassis = brakeChassis(car, tyre);
      const straight = [false, true].map((esp) => {
        const free = freeCarOf(chassis);
        free.place(0, 0, 0, 30, 0);
        if (esp) fitUnit(free, espFit(car, chassis), newSkidpadTrace(1));
        for (let k = 0; k < 6000; k++) {
          free.setDrive(k < 3000 ? 2 : -1);
          free.step(1 / 3000);
        }
        return [free.x, free.y, free.u, free.r, ...free.bus.omega];
      });
      expect(straight[1], car).toEqual(straight[0]);
      const slow = [false, true].map((esp) => {
        const run = new SlowSteerRun(chassis, steeringRatio(chassis));
        if (esp) fitUnit(run.car, espFit(car, chassis), newSkidpadTrace(1));
        return run.finish();
      });
      expect(slow[1], car).toEqual(slow[0]);
    }
  });

  it('a straight stop on the anti-lock too', () => {
    for (const { car, tyre } of CARS) {
      const { spec } = brakesOf(car)!;
      const chassis = brakeChassis(car, tyre);
      const setup: StopSetup = { chassis, hydraulics: new Hydraulics(spec), brakes: new ColdBrakes(spec), fromMs: Ms(100 / 3.6), electronics: (unit) => electronicsOf(spec, unit) };
      const plain = new StopRun(setup).finish();
      const fitted = new StopRun({ ...setup, electronics: (unit) => espElectronicsOf(spec, unit, steadyCornering(chassis).handling) }).finish();
      expect(plain.result.releasedAtS).not.toBeNull();
      expect(fitted.result, car).toEqual(plain.result);
      expect(Buffer.from(fitted.data.buffer).equals(Buffer.from(plain.data.buffer)), car).toBe(true);
    }
  });
});

describe('a unit on somebody else’s car', () => {
  it('takes the push of the engine away while it asks for nothing, and leaves its drag', () => {
    const free = freeCarOf(brakeChassis(E30, 'street'));
    free.place(0, 0, 0, 30, 0);
    const cut: BrakeController = {
      place: 'raise', reset() {}, snapshotSize: () => 0, snapshot() {}, restore() {},
      step: (_, demand) => void (demand.engineNm = Nm(0)),
    };
    const seen: number[] = [];
    const step = free.step.bind(free);
    free.step = (dt) => {
      seen.push(free.bus.driveNm[RL]!);
      step(dt);
    };
    fitUnit(free, { brakes: new ColdBrakes(brakesOf(E30)!.spec), electronics: () => [cut] }, newSkidpadTrace(1));
    for (const push of [500, 500, 500, -80]) {
      free.setDrive(0);
      free.bus.driveNm.fill(push);
      free.step(1 / 3000);
    }
    // The engine hears of it a step late.
    expect(seen).toEqual([500, 0, 0, -80]);
  });
});

describe('the frame', { timeout: 60_000 }, () => {
  it('goes on bit for bit from a snapshot taken in the middle of the dwell', () => {
    const chassis = brakeChassis(GT4, 'semi');
    const fit = espFit(GT4, chassis);
    const run = sineDwellOf({ car: GT4, tyre: 'semi', surface: 'wet', esp: true, amplitude: EIGHT });
    const { unit } = run.unit!;
    const other = new BrakeUnit(unitCarOf(run.car), fit.electronics(unitCarOf(run.car)));
    const senses = newSensorReadings();
    const foot = new Float64Array(WHEELS);
    const { car } = run;
    const step = car.step.bind(car);
    let compared = 0;
    let copied = false;
    car.step = (dt) => {
      const taken = car.t > 1.35 && !copied;
      if (taken) {
        copied = true;
        const state = new Float64Array(unit.snapshotSize());
        unit.snapshot(state, 0);
        other.restore(state, 0);
        const again = new Float64Array(state.length);
        other.snapshot(again, 0);
        expect([...again]).toEqual([...state]);
      }
      const pressure = copied ? [...other.step(foot, readSensors(car, senses), S(dt))] : null;
      step(dt);
      if (pressure) {
        compared++;
        expect(pressure).toEqual([...unit.modulator.pressure]);
      }
    };
    run.finish();
    expect(compared).toBeGreaterThan(5000);
    expect(Pa(Math.max(...run.unit!.log.pressure.slice(-1)))).toBeLessThan(1e5);
  });

  it('keeps every figure of its state in the snapshot', () => {
    const chassis = brakeChassis(E30, 'street');
    const make = () => new StabilityControl(unitCarOf(freeCarOf(chassis)), steadyCornering(chassis).handling);
    const sense = { ...newSensorReadings(), driver: new Float64Array(4), speed: Ms(20), steer: 0.1 as Rad, yawRate: RadS(0.9) };
    const [a, b] = [make(), make()];
    for (let k = 0; k < 200; k++) a.step(sense as never, newBrakeDemand(), S(1 / 3000));
    expect(a.wheel).toBe(FR);
    const state = new Float64Array(a.snapshotSize());
    a.snapshot(state, 0);
    b.restore(state, 0);
    expect(b).toEqual(a);
    a.reset();
    expect(a).toEqual(make());
  });

  it('a unit made late waits off its turn, brakes the same wheel then, and carries the wait in its snapshot', () => {
    const chassis = brakeChassis(E30, 'street');
    const make = () => new StabilityControl(unitCarOf(freeCarOf(chassis)), steadyCornering(chassis).handling, LATE_S);
    const sense = { ...newSensorReadings(), driver: new Float64Array(4), speed: Ms(20), steer: 0.1 as Rad, yawRate: RadS(0.9) };
    const step = (unit: StabilityControl): number => {
      unit.step(sense as never, newBrakeDemand(), S(1 / 3000));
      return unit.wheel;
    };
    const [a, b] = [make(), make()];
    for (let k = 0; k < 500; k++) expect(step(a)).toBe(NO_WHEEL);
    const state = new Float64Array(a.snapshotSize());
    a.snapshot(state, 0);
    b.restore(state, 0);
    expect(b).toEqual(a);
    let steps = 500;
    for (; steps < 3000 && step(a) === NO_WHEEL; steps++) expect(step(b)).toBe(NO_WHEEL);
    expect(step(b)).toBe(FR);
    expect(a.wheel).toBe(FR);
    expect(steps / 3000).toBeCloseTo(LATE_S, 2);
    // Back on its turn it lets go, and starts to wait anew.
    sense.yawRate = a.wanted;
    expect(step(a)).toBe(NO_WHEEL);
    sense.yawRate = RadS(0.9);
    expect(step(a)).toBe(NO_WHEEL);
  });

  it('works in portions bit for bit, one run and the whole series', () => {
    const request = { car: E30, tyre: 'street', surface: 'wet', esp: true, amplitude: EIGHT } as const;
    const whole = sineDwellOf(request);
    const parts = sineDwellOf(request);
    const result = whole.finish();
    let portions = 0;
    while (!parts.advance(0)) portions++;
    expect(portions).toBeGreaterThan(50);
    expect(parts.result()).toEqual(result);
    expect([...parts.unit!.log.pressure]).toEqual([...whole.unit!.log.pressure]);
    const series = sineDwellSeriesOf({ car: E30, tyre: 'street', esp: true });
    while (series.results.length < 2) series.advance(0);
    const amplitude = series.results[1]!.amplitude;
    expect(series.results[1]).toEqual(dwell({ car: E30, tyre: 'street', esp: true }, amplitude));
  });

  it('sleeps at walking pace and wakes in a bend without a jolt', () => {
    const chassis = brakeChassis(E30, 'street');
    const { characteristicMs, handling } = steadyCornering(chassis);
    const esp = new StabilityControl(unitCarOf(freeCarOf(chassis)), handling);
    const steer = 0.25 as Rad;
    const bend = (speed: number): number => (speed * steer) / (M(chassis.wheelbaseM) * (1 + (speed / characteristicMs) ** 2));
    const demand = newBrakeDemand();
    const at = (speed: number, yawRate: number) => ({ ...newSensorReadings(), driver: new Float64Array(4), speed: Ms(speed), steer, yawRate: RadS(yawRate), ay: speed * yawRate });
    // Slower than it works at, it lets even a spin be.
    esp.step(at(ESP_MIN_MS * 0.99, 2) as never, demand, S(1 / 3000));
    expect([esp.wheel, ...demand.raise]).toEqual([NO_WHEEL, 0, 0, 0, 0]);
    esp.step(at(ESP_MIN_MS * 1.01, bend(ESP_MIN_MS * 1.01)) as never, demand, S(1 / 3000));
    expect(esp.wheel).toBe(NO_WHEEL);
  });
});
