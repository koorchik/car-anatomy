// Ice under the left wheels, a dry road under the right ones: the moment that turns the car, the hands that hold it, and
// the two controllers that give braking away for them. What it asks for is in docs/brake-model.md («Керування») and
// docs/research/brakes.md, 6.

import { describe, expect, it } from 'vitest';
import { roadShare } from '../src/brakes/grip.ts';
import { electronicsOf } from '../src/brakes/abs.ts';
import { askAtLeast, askAtMost, BrakeUnit, newBrakeDemand, newSensorReadings, type BrakeController, type BrakeDemand, type BrakeSense } from '../src/brakes/control.ts';
import { Hydraulics } from '../src/brakes/hydraulics.ts';
import { readSensors, unitCarOf } from '../src/brakes/runs/free-car-unit.ts';
import { CounterSteer, DEFAULT_HANDS, splitMomentNm, TEST_STRIPS, yawMoments, type HandsParams, type YawMoments } from '../src/brakes/runs/mu-split.ts';
import { newStopMoment, sampleStop, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { StopRun, STOP_STEP_S, type StopSetup } from '../src/brakes/runs/stop.ts';
import { DELAY_DEFAULT, DELAY_SLOWEST, DELAY_START, DELAY_STEP, SelectLowControl, splitElectronicsOf, USUAL_SPLIT_CONTROL, YawDelayControl, type SplitChoice } from '../src/brakes/split.ts';
import { Kmh, M, Ms, N, Pa, PA_PER_BAR, RadS, S } from '../src/brakes/units.ts';
import { ColdBrakes } from '../src/brakes/wheel-brakes.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { brakeChassis, stopPartsOf, stopRunOf } from '../src/data/brake-stops.ts';
import { chassisCarById } from '../src/data/chassis.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { G, RAD_PER_DEG } from '../src/shared/units.ts';
import { chassisTyres } from '../src/suspension/chassis-tyres.ts';
import { freeCarOf } from '../src/suspension/own-tyres.ts';
import { BRAKING_OVER_CORNERING } from '../src/vehicle/tyre-data.ts';
import { longitudinalPeakN } from '../src/vehicle/tyre.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const E30 = 'bmw-m3-e30';
const GT4 = 'porsche-718-cayman-gt4';
const TESLA = 'tesla-model-3-lr-awd';
const NONE = S(0);
/** Sooner than any person. The E30 on its own thin bars (19 and 14.5 mm, the FIA form) needs such hands without the delay
 *  here, where the ice is 20 times as slippery as the dry side. On the strips anti-locks are tested on it does not (below). */
const READY: HandsParams = { ...DEFAULT_HANDS, delayS: S(0.15) };
const FAST: HandsParams = { rate: RadS(50 * RAD_PER_DEG), delayS: S(0) };

const made = new Map<string, StopRecord>();
/** From 100 km/h with ice under the left wheels, worked out once. */
function split(sides: Partial<SplitChoice>, hands?: HandsParams, car = E30): StopRecord {
  const key = JSON.stringify([sides, hands, car]);
  let record = made.get(key);
  if (!record) {
    const run = stopRunOf({ car: car as BodyCarId, tyre: car === GT4 ? 'semi' : 'street', fromKmh: Kmh(100), surface: ['ice', 'dry', 'ice', 'dry'], sides, hands });
    made.set(key, (record = run.finish()));
  }
  return record;
}
const yawOf = (r: StopRecord): number => r.result.maxYaw / RAD_PER_DEG;

function* moments(r: StopRecord) {
  const m = newStopMoment();
  for (let k = 0; k < r.samples; k++) yield sampleStop(r, k * r.sampleS, m);
}

/** What turns the car at a time of the record, N·m, by the forces along its wheels. */
function moment(r: StopRecord, t: number): YawMoments {
  const { corners } = brakeChassis(E30, 'street');
  return yawMoments(sampleStop(r, t, newStopMoment()), { x: corners.map((c) => c.x), y: corners.map((c) => c.y) }, {} as YawMoments);
}

describe('the moment of a split road', () => {
  it('gives the E30 about 4 kN·m times the μ its tyres hold, before anyone reacts', () => {
    const chassis = brakeChassis(E30, 'street');
    const track = M(chassis.corners[FL]!.y - chassis.corners[FR]!.y);
    // With μ = 1 half the car's weight brakes with 0.9 g more on one side.
    const byHand = splitMomentNm(N(chassis.massKg * G), roadShare('street', 'ice'), 1, track);
    expect(byHand).toBeGreaterThan(3600);
    expect(byHand).toBeLessThan(4400);
    // The street tyre holds more than that along the road (BRAKING_OVER_CORNERING, and its peak over the car's own μ).
    const tyres = chassisTyres(chassis);
    const weight = chassis.corners.reduce((sum, c) => sum + c.staticN, 0);
    const mu = chassis.corners.reduce((sum, c, w) => sum + longitudinalPeakN(tyres[w < RL ? 0 : 1].set, c.staticN), 0) / weight;
    expect(mu).toBeGreaterThan(BRAKING_OVER_CORNERING.street);
    const r = split({});
    let most = 0;
    for (let t = 0; t < 0.3; t += r.sampleS) most = Math.max(most, -moment(r, t).along);
    // To the right, where the road holds.
    expect(Math.abs(most / (mu * byHand) - 1)).toBeLessThan(0.1);
  });

  it('counts both kinds of force about the centre of mass', () => {
    const at = { x: [1, 1, -1, -1], y: [0.7, -0.7, 0.7, -0.7] };
    const out = {} as YawMoments;
    yawMoments({ fx: Float64Array.of(-100, -1000, -100, -1000), fy: new Float64Array(WHEELS), steer: 0 }, at, out);
    expect(out.along).toBeCloseTo(-2 * 0.7 * 900, 9);
    expect(out.aside).toBe(0);
    // At 90° of steer the front wheel's own force pushes across the car.
    yawMoments({ fx: Float64Array.of(10, 0, 0, 0), fy: Float64Array.of(0, 0, 0, 5), steer: Math.PI / 2 }, at, out);
    expect(out.along).toBeCloseTo(10, 9);
    expect(out.aside).toBeCloseTo(-5, 9);
  });
});

describe('the hands decide', () => {
  for (const yawDelayS of [NONE, DELAY_DEFAULT, DELAY_SLOWEST] as const) {
    for (const selectLow of [false, true]) {
      it(`steering held straight, delay ${yawDelayS} s, select-low ${selectLow}: the car turns more than 45°`, () => {
        expect(yawOf(split({ yawDelayS, selectLow }))).toBeGreaterThan(45);
      });
    }
    const hands = yawDelayS === NONE ? READY : DEFAULT_HANDS;
    it(`a countersteering driver, delay ${yawDelayS} s, hands after ${hands.delayS} s: under 15° with select-low`, () => {
      const r = split({ yawDelayS, selectLow: true }, hands);
      expect(r.result.end).toBe('stopped');
      expect(yawOf(r)).toBeLessThan(15);
    });
  }

  it('hands a tenth of a second later than the default ones lose the E30, unless the delay gives them that moment', () => {
    const later: HandsParams = { ...DEFAULT_HANDS, delayS: S(DEFAULT_HANDS.delayS + 0.1) };
    expect(yawOf(split({ selectLow: true }, later))).toBeGreaterThan(15);
    expect(yawOf(split({ selectLow: true, yawDelayS: DELAY_DEFAULT }, later))).toBeLessThan(15);
  });

  for (const car of [GT4, TESLA] as const) {
    it(`${car}: the same, with what a road car usually has`, () => {
      expect(yawOf(split(USUAL_SPLIT_CONTROL, undefined, car))).toBeGreaterThan(45);
      expect(yawOf(split(USUAL_SPLIT_CONTROL, DEFAULT_HANDS, car))).toBeLessThan(15);
    });
  }

  it('hands that come late lose the car, and the delay gives them a little more time', () => {
    // How late the hands may begin and still keep the car under 15°. The time follows from the moment the tyres make, so
    // it is looked for and not written down.
    const STEP_S = 0.05;
    const latest = (yawDelayS: S): number => {
      let delayS = READY.delayS as number;
      while (delayS < 1 && yawOf(split({ selectLow: true, yawDelayS }, { ...DEFAULT_HANDS, delayS: S(delayS + STEP_S) })) < 15) delayS += STEP_S;
      return delayS;
    };
    const none = latest(NONE);
    const delayed = latest(S(2));
    // Without the delay a person half a second late (a surprised driver's reaction [estimate]) is too late.
    expect(none).toBeLessThan(0.5);
    expect(delayed).toBeGreaterThan(none + STEP_S / 2);
    // A little: it wins tenths of a second and saves nobody who does nothing.
    expect(delayed).toBeLessThan(none + 0.5);
  });

  it('they begin after their delay and turn no faster than they can', () => {
    const r = split({ selectLow: true }, DEFAULT_HANDS);
    let was = 0;
    let first = Infinity;
    let t = 0;
    for (const m of moments(r)) {
      expect(Math.abs(m.steer - was)).toBeLessThanOrEqual(DEFAULT_HANDS.rate * r.sampleS * 1.001);
      if (m.steer !== 0) first = Math.min(first, t);
      was = m.steer;
      t += r.sampleS;
    }
    expect(first).toBeGreaterThan(DEFAULT_HANDS.delayS);
    expect(first).toBeLessThan(DEFAULT_HANDS.delayS + 0.1);
  });
});

// The ice of the site is far slipperier against its dry road than any strip a car has been tested on. These two are
// documented, and there a driver who takes the wheel late holds every car, the E30 without the delay too.
describe('on the strips anti-locks are tested on', () => {
  for (const car of [E30, GT4, TESLA] as const) {
    for (const [name, { kmh, high, low }] of Object.entries(TEST_STRIPS)) {
      it(`${name}: ${car} is held by hands 0.7 s late, with no delay of the pressure`, () => {
        const tyre = car === GT4 ? 'semi' : 'street';
        const request = { car, tyre, fromKmh: kmh, surface: ['ice', 'dry', 'ice', 'dry'], onRoad: true, sides: { yawDelayS: NONE, selectLow: true }, hands: { ...DEFAULT_HANDS, delayS: S(0.7) } } as const;
        const { spec, common } = stopPartsOf(request);
        const chassis = brakeChassis(car, tyre);
        const tyres = chassisTyres(chassis);
        const dry = chassis.corners.reduce((sum, c, w) => sum + longitudinalPeakN(tyres[w < RL ? 0 : 1].set, c.staticN), 0) / (chassis.massKg * G);
        const road = { ...common.road!, left: low / dry, right: high / dry };
        const r = new StopRun({ ...common, road, hydraulics: new Hydraulics(spec), brakes: new ColdBrakes(spec) }).finish();
        expect(yawOf(r)).toBeLessThan(7);
        // The rule bounds the steering wheel too, 120° in the first two seconds [Annex 6, 5.3.7]; NHTSA had no such bound,
        // and the Tesla has no published ratio here.
        const steering = chassisCarById(car)?.steering;
        if (name !== 'un' || !steering || !('ratioCentre' in steering)) return;
        let wheel = 0;
        for (const m of moments(r)) wheel = Math.max(wheel, (Math.abs(m.steer) / RAD_PER_DEG) * steering.ratioCentre);
        expect(wheel).toBeLessThan(120);
      });
    }
  }
});

describe('the yaw build-up delay', () => {
  it('at its slowest, with fast hands, costs metres', () => {
    const none = split({ selectLow: true }, FAST);
    const slow = split({ selectLow: true, yawDelayS: DELAY_SLOWEST }, FAST);
    expect(slow.result.brakingM).toBeGreaterThan(none.result.brakingM + 3);
  });

  it('keeps the front pressures within what it allows', () => {
    const r = split({ selectLow: true, yawDelayS: DELAY_SLOWEST }, FAST);
    let t = 0;
    let checked = 0;
    for (const m of moments(r)) {
      // Past the first dump, whose way down the valves need.
      if (t > 0.3 && m.u > 3) {
        checked++;
        expect(m.pressure[FR]! - m.pressure[FL]!).toBeLessThan(DELAY_START + (DELAY_STEP * t) / DELAY_SLOWEST + 6 * PA_PER_BAR);
      }
      t += r.sampleS;
    }
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('the side the ice is on', () => {
  it('turns the car the other way and changes nothing else', () => {
    const left = split(USUAL_SPLIT_CONTROL, DEFAULT_HANDS);
    const right = stopRunOf({ car: E30, tyre: 'street', fromKmh: Kmh(100), surface: ['dry', 'ice', 'dry', 'ice'], sides: USUAL_SPLIT_CONTROL, hands: DEFAULT_HANDS }).finish();
    expect(right.result.brakingM).toBeCloseTo(left.result.brakingM, 1);
    expect(yawOf(right)).toBeCloseTo(yawOf(left), 1);
    // Toward the road that holds, both times.
    expect(sampleStop(left, 0.4, newStopMoment()).yaw).toBeLessThan(-1 * RAD_PER_DEG);
    expect(sampleStop(right, 0.4, newStopMoment()).yaw).toBeGreaterThan(1 * RAD_PER_DEG);
  });
});

describe('select-low', () => {
  it('keeps both rear wheels under the pressure of the worse one, and the car straighter', () => {
    const own = split({}, READY);
    const low = split({ selectLow: true }, READY);
    let apart = 0;
    for (const m of moments(low)) if (m.u > 3 && m.valve[RL] !== 0) apart = Math.max(apart, Math.abs(m.pressure[RL]! - m.pressure[RR]!));
    expect(apart).toBeLessThan(1 * PA_PER_BAR);
    let good = 0;
    for (const m of moments(own)) if (m.u > 20) good = Math.max(good, m.pressure[RR]! - m.pressure[RL]!);
    expect(good).toBeGreaterThan(15 * PA_PER_BAR);
    expect(yawOf(low)).toBeLessThan(yawOf(own) / 3);
  });
});

/** The E30's stop on the split road put together by hand. */
const setup = (more: Partial<StopSetup>): StopSetup => {
  const { spec } = brakesOf(E30)!;
  const [ice, dry] = [roadShare('street', 'ice'), 1];
  return { chassis: brakeChassis(E30, 'street'), hydraulics: new Hydraulics(spec), brakes: new ColdBrakes(spec), fromMs: Ms(100 / 3.6), surfaceMu: [ice, dry, ice, dry], ...more };
};

describe('the frame', () => {
  const same = (a: StopRecord, b: StopRecord): void => {
    expect(a.samples).toBe(b.samples);
    expect(Buffer.from(a.data.buffer).equals(Buffer.from(b.data.buffer))).toBe(true);
    expect(a.result).toEqual(b.result);
  };
  const { spec } = brakesOf(E30)!;

  it('with both off is the straight stop bit for bit', () => {
    const plain = new StopRun(setup({ electronics: (car) => electronicsOf(spec, car) })).finish();
    same(split({ yawDelayS: NONE, selectLow: false }), plain);
  });

  it('on one road under both sides changes nothing, for the two sides of the model brake alike', () => {
    const stop = (sides?: SplitChoice): StopRecord => stopRunOf({ car: E30, tyre: 'street', fromKmh: Kmh(100), sides }).finish();
    same(stop(USUAL_SPLIT_CONTROL), stop());
  });

  it('gives a car without an anti-lock nothing', () => {
    const car = unitCarOf(freeCarOf(brakeChassis(E30, 'street')));
    expect(splitElectronicsOf(brakesOf('luaz-969m')!.spec, car, USUAL_SPLIT_CONTROL)).toEqual([]);
  });

  /** Caps and raises as other controllers leave them. */
  const step = (c: BrakeController, set: (d: BrakeDemand) => void, dt = S(1e-3)): number[] => {
    const demand = newBrakeDemand();
    set(demand);
    c.step({ driver: new Float64Array(WHEELS).fill(100 * PA_PER_BAR) } as unknown as BrakeSense, demand, dt);
    return [...demand.cap].map((p) => p / PA_PER_BAR);
  };

  it('only lowers caps, from 20 bar apart at 50 bar a second, and starts anew once no wheel is held', () => {
    const c = new YawDelayControl();
    const hold = (d: BrakeDemand): void => askAtMost(d, FL, Pa(5 * PA_PER_BAR));
    expect(step(c, () => {})).toEqual([Infinity, Infinity, Infinity, Infinity]);
    expect(step(c, hold)[FL]).toBe(5);
    for (let k = 0; k < 999; k++) step(c, hold);
    expect(step(c, hold)[FR]).toBeCloseTo(75, 6);
    step(c, () => {});
    expect(step(c, hold)[FR]).toBeCloseTo(25, 6);
    expect(step(new SelectLowControl(), (d) => askAtMost(d, RR, Pa(7 * PA_PER_BAR)))).toEqual([Infinity, Infinity, 7, 7]);
  });

  it('leaves a wheel what another controller asks of it, over the foot and under it', () => {
    // The foot gives 100 bar: 150 is stability control pressing beyond it, 60 the same under a full pedal.
    for (const bar of [60, 150]) {
      const press = (w: number) => (d: BrakeDemand): void => {
        askAtMost(d, w ^ 1, Pa(5 * PA_PER_BAR));
        askAtLeast(d, w, Pa(bar * PA_PER_BAR));
      };
      expect(step(new YawDelayControl(), press(FR))[FR]).toBeCloseTo(bar, 9);
      expect(step(new YawDelayControl(), press(FL))[FL]).toBeCloseTo(bar, 9);
      expect(step(new SelectLowControl(), press(RL))[RL]).toBeCloseTo(bar, 9);
    }
  });

  it('steps after the anti-lock, wherever it stands in the list', () => {
    const car = unitCarOf(freeCarOf(brakeChassis(E30, 'street')));
    const unit = new BrakeUnit(car, [new SelectLowControl(), new YawDelayControl(), ...electronicsOf(spec, car)]);
    expect(unit.controllers.map((c) => c.place)).toEqual(['limit', 'anti-lock', 'pair', 'pair']);
  });

  it('goes on bit for bit from a snapshot', () => {
    const chassis = brakeChassis(E30, 'street');
    const car = freeCarOf(chassis);
    const unitCar = unitCarOf(car);
    const make = (): BrakeUnit => new BrakeUnit(unitCar, splitElectronicsOf(spec, unitCar, USUAL_SPLIT_CONTROL));
    const [a, b] = [make(), make()];
    const brakes = new ColdBrakes(spec);
    const sensors = newSensorReadings();
    const hands = new CounterSteer(car, FAST);
    const foot = new Array<number>(WHEELS).fill(100 * PA_PER_BAR);
    const dt = S(STOP_STEP_S);
    car.sim.surfaceMu.set([roadShare('street', 'ice'), 1, roadShare('street', 'ice'), 1]);
    car.place(0, 0, 0, 25, 0);
    a.reset(readSensors(car, sensors));
    const go = (check: boolean): void => {
      car.steer = hands.steer(car, dt);
      const sensed = readSensors(car, sensors);
      const pressure = a.step(foot, sensed, dt);
      if (check) expect([...b.step(foot, sensed, dt)]).toEqual([...pressure]);
      brakes.torques(pressure, car.bus.omega, car.bus.brakeNm);
      car.step(dt);
    };
    for (let k = 0; k < 1500; k++) go(false);
    setState(b, stateOf(a));
    for (let k = 0; k < 900; k++) go(true);
  });
});
