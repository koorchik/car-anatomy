// The page of a car with a motor on each axle (stage V8d): the scene 'Power flow' keeps the load law, brakes through both
// axles with the pedal up and shows the powers the solver has; nothing joins the axles; the panel's setup stays inside
// its ranges and no control of it is dead.
import { describe, expect, it, vi } from 'vitest';
import { acceptedW, DEFAULT_BATTERY_C, DEFAULT_SOC } from '../src/brakes/blend.ts';
import { REGEN } from '../src/data/brake-regen.ts';
import { cgHeightOf, layoutPage } from '../src/data/drive-layouts.ts';
import { electricRecords } from '../src/data/electric-records.ts';
import { ELECTRIC_RANGES, REGEN_KW, type ElectricNumber, type ElectricSetup } from '../src/drive-layout/edit-electric.ts';
import { editDriveline, isStock, type DrivelineChange, type DrivelineSetup, type FourGrounds } from '../src/drive-layout/edit-driveline.ts';
import { ElectricFlow } from '../src/drive-layout/electric-flow.ts';
import { CRUISE_MS, ELECTRIC_STEP } from '../src/drive-layout/electric-rig.ts';
import { twistEnergyJ } from '../src/drive-layout/overlay-frame.ts';
import { FRONT, REAR } from '../src/drivetrain/awd.ts';
import { dynamicFrontShare, SPLIT_MODES } from '../src/drivetrain/control/motors.ts';
import { MOTOR_EFFICIENCY } from '../src/drivetrain/battery.ts';
import { G, Kilowatts, Metres, NewtonMetres, Seconds } from '../src/shared/units.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const CAR = layoutPage('electric')!.car;
const RECORDS = electricRecords(CAR);
const flowOf = (): ElectricFlow => new ElectricFlow(RECORDS, { cgHeightM: Metres(cgHeightOf(RECORDS.car).m) });
const going = (change: DrivelineChange = {}, seconds = 0): ElectricFlow => {
  const rig = flowOf();
  rig.apply(editDriveline(rig.setup, change, rig.stock));
  rig.go(true);
  if (seconds > 0) rig.advance(Seconds(seconds));
  return rig;
};
const total = (a: ArrayLike<number>): number => Array.from(a).reduce((s, v) => s + v, 0);
const FRONT_ON_ICE: FourGrounds = ['ice', 'ice', 'dry', 'dry'];

describe('the load law in the scene', () => {
  it('gives the front motor the front axle’s share of the load, on the level and on a hill', () => {
    for (const grade of [0, 0.2]) {
      const rig = going({ grade, input: 0.4 }, 1.5);
      const r = rig.readings();
      // Worked out here from the weight: the loads at the present acceleration.
      const { massKg } = rig.rig.chassis.spec.roadLoad;
      const { frontShare, cgHeightM, wheelbaseM } = rig.rig.control.spec.layout;
      const theta = Math.atan(grade);
      const front = frontShare - ((cgHeightM / wheelbaseM) * (r.ax + G * Math.sin(theta))) / (G * Math.cos(theta));
      expect(r.ax).toBeGreaterThan(0.8);
      expect(r.share).toBeCloseTo(front, 2);
      expect(r.loadShare).toBeCloseTo(r.frontN / (r.frontN + r.rearN), 6);
      expect(r.frontN + r.rearN).toBeCloseTo(massKg * G * Math.cos(theta), 3);
      expect(r.share).toBeLessThan(frontShare);
    }
  });

  it('follows the load no faster than the motors’ lag', () => {
    // The torque a step after the pedal goes down is what a first-order lag gives of its target.
    const force = ({ front, rear }: ReturnType<typeof going>['rig']['control']): number => front!.nm * front!.gain + rear!.nm * rear!.gain;
    const share = (lagS: number, afterS: number): number => force(going({ electric: { lagS: Seconds(lagS) } }, afterS).rig.control) / force(going({ electric: { lagS: Seconds(lagS) } }, 0.8).rig.control);
    expect(share(0.01, 0.01)).toBeCloseTo(1 - Math.exp(-1), 2);
    expect(share(0.1, 0.01)).toBeLessThan(0.15);
    expect(share(0.01, 0.05)).toBeGreaterThan(0.97);
  });

  it('gives the axle on dry asphalt what the one on ice cannot take, and a fixed share loses it', () => {
    const law = going({ grounds: FRONT_ON_ICE }, 1).readings();
    const half = going({ grounds: FRONT_ON_ICE, electric: { mode: '50:50' } }, 1).readings();
    const dry = going({}, 1).readings();
    expect(law.front.limiting).toBe(true);
    expect(law.share).toBeLessThan(0.2);
    expect(law.ax).toBeCloseTo(dry.ax, 1);
    expect(half.ax).toBeLessThan(0.6 * dry.ax);
    expect(half.shareTarget).toBe(0.5);
  });

  it('drives one axle alone in the two modes of one motor', () => {
    const rear = going({ electric: { mode: 'rear' } }, 1);
    expect(rear.rig.control.front!.nm).toBeCloseTo(0, 6);
    expect(rear.readings().share).toBeCloseTo(0, 6);
    expect(going({ electric: { mode: 'front' } }, 1).readings().share).toBeCloseTo(1, 6);
  });
});

describe('the pedal up', () => {
  it('brakes the car by both motors in the shares of the load, and gives the power back', () => {
    const rig = going({}, 5);
    const before = rig.usedJ;
    // Next to nothing while the wound-up shafts of the start swing back.
    expect(rig.returnedJ).toBeLessThan(100);
    rig.go(false);
    rig.advance(Seconds(1.5));
    const r = rig.readings();
    expect(r.recovers).toBe(true);
    expect(r.front.nm).toBeLessThan(0);
    expect(r.rear.nm).toBeLessThan(0);
    // The braking moves the load forward, and the front motor's share with it.
    expect(r.share).toBeCloseTo(dynamicFrontShare(rig.rig.control.spec.layout, r.ax), 2);
    expect(r.share).toBeGreaterThan(rig.stock.frontShare + 0.02);
    // The motors' own part, the drag of the road apart.
    expect(-r.ax / G).toBeGreaterThan(0.19);
    expect(-r.ax / G).toBeLessThan(0.23);
    expect(total(rig.flow.batteryW)).toBeLessThan(-30e3);
    // Less comes back than the wheels bring, by the losses on the way.
    expect(-total(rig.flow.batteryW)).toBeLessThan(-total(rig.flow.wheelW));
    rig.advance(Seconds(12));
    expect(rig.readings().v).toBeCloseTo(0, 2);
    expect(rig.usedJ / before).toBeCloseTo(1, 2);
    expect(rig.returnedJ).toBeGreaterThan(0.5 * before);
    expect(rig.returnedJ).toBeLessThan(0.8 * before);
  });

  it('keeps to the visitor’s recovery, and with none the car only rolls', () => {
    const slowing = (regenG: number): number => {
      const rig = going({ electric: { regenG } }, 4);
      rig.go(false);
      rig.advance(Seconds(1));
      return -rig.readings().ax / G;
    };
    expect(slowing(0.1)).toBeLessThan(slowing(0.2) - 0.08);
    expect(slowing(0)).toBeLessThan(0.04);
  });

  it('is the pedal up, whether the button or the slider lets it go', { timeout: 60_000 }, () => {
    // The visitor's steps: up to 100 km/h, then the slider to 0 on one car and the button on the other.
    const [slider, button] = [going({ input: 1 }, 6), going({ input: 1 }, 6)];
    slider.apply(editDriveline(slider.setup, { input: 0 }, slider.stock));
    button.go(false);
    for (const seconds of [0.5, 4, 14]) {
      slider.advance(Seconds(seconds));
      button.advance(Seconds(seconds));
      const [a, b] = [slider.readings(), button.readings()];
      expect(a.v).toBe(b.v);
      expect(a.front.nm).toBe(b.front.nm);
      expect(a.recovers).toBe(seconds < 14);
    }
    expect(slider.readings().v).toBeCloseTo(0, 2);
    expect(slider.returnedJ).toBe(button.returnedJ);
  });

  it('keeps a car standing on any slope with the pedal at 0, and lets it go once it is put down', { timeout: 60_000 }, () => {
    for (const grade of [-0.1, 0.2]) {
      const rig = going({ input: 0, grade }, 10);
      expect(Math.abs(rig.readings().v), `${grade}`).toBeLessThan(0.05);
      // Put down on the hill, the pedal finds the brakes still holding: the car does not roll back first.
      rig.apply(editDriveline(rig.setup, { input: 1 }, rig.stock));
      let least = 0;
      for (let n = 0; n < 100; n++) {
        rig.advance(Seconds(0.01));
        least = Math.min(least, rig.readings().v);
      }
      expect(least, `${grade}`).toBeGreaterThan(-0.05);
      expect(rig.readings().v, `${grade}`).toBeGreaterThan(3);
    }
  });

  it('starts anew on a hill as it started first', { timeout: 60_000 }, () => {
    const [first, again] = [going({ input: 1, grade: 0.3 }), going({ input: 1, grade: 0.3 }, 3)];
    again.restart();
    first.advance(Seconds(1));
    again.advance(Seconds(1));
    expect(again.readings().v).toBeCloseTo(first.readings().v, 2);
  });

  it('brakes with no more power than the battery takes: weaker the faster the car, as asked when it is slow', { timeout: 60_000 }, () => {
    const regenKw = 75;
    const rig = going({ input: 1, electric: { regenKw: Kilowatts(regenKw) } }, 6);
    rig.go(false);
    rig.advance(Seconds(0.5));
    const { massKg } = rig.rig.control.spec.layout;
    const askN = rig.setup.electric!.regenG * massKg * G;
    // What the rotors may take is over the losses of the motors, and the power is the force times the speed.
    const meetsMs = (1000 * regenKw) / MOTOR_EFFICIENCY / askN;
    expect(meetsMs).toBeGreaterThan(15);
    expect(meetsMs).toBeLessThan(CRUISE_MS - 3);
    let slow = 0;
    while (rig.readings().v > 0.6 * meetsMs) {
      const r = rig.readings();
      const forceN = -(r.front.powerW + r.rear.powerW) / r.v;
      if (r.v > meetsMs + 0.5) {
        // A braking tyre turns a little slower than the road, and the power with it.
        expect(-total(rig.flow.batteryW) / 1000).toBeGreaterThan(0.95 * regenKw);
        expect(-total(rig.flow.batteryW) / 1000).toBeLessThan(1.02 * regenKw);
        expect(forceN).toBeLessThan(askN);
      } else if (r.v < meetsMs - 0.5) {
        expect(forceN / askN).toBeCloseTo(1, 1);
        slow++;
      }
      rig.advance(Seconds(0.2));
    }
    expect(slow).toBeGreaterThan(5);
  });

  it('opens with the battery of the brakes section, which nothing on the page reaches', { timeout: 60_000 }, () => {
    const { battery } = REGEN[CAR]!;
    expect(REGEN_KW / (acceptedW(battery, DEFAULT_SOC, DEFAULT_BATTERY_C) / 1000)).toBeCloseTo(1, 1);
    const rig = going({ input: 1, electric: { regenG: ELECTRIC_RANGES.regenG.max } }, 6);
    rig.go(false);
    let most = 0;
    for (let n = 0; n < 40; n++) {
      rig.advance(Seconds(0.05));
      most = Math.max(most, -total(rig.flow.batteryW) / 1000);
    }
    expect(most).toBeGreaterThan(100);
    expect(most).toBeLessThan(REGEN_KW);
  });

  it('holds a standing car, on a hill too, and lets it go when the motors pull more than the hill', () => {
    const rig = flowOf();
    rig.apply(editDriveline(rig.setup, { grade: 0.3, input: 1 }, rig.stock));
    rig.advance(Seconds(2));
    expect(Math.abs(rig.readings().v)).toBeLessThan(0.05);
    let least = 0;
    rig.go(true);
    for (let n = 0; n < 100; n++) {
      rig.advance(Seconds(0.01));
      least = Math.min(least, rig.readings().v);
    }
    expect(least).toBeGreaterThan(-0.05);
    expect(rig.readings().v).toBeGreaterThan(3);
  });

  it('holds 100 km/h once there, uphill and down', () => {
    for (const grade of [-0.2, 0.1]) {
      const { v } = going({ grade, input: 1 }, 8).readings();
      expect(v, `${grade}`).toBeGreaterThan(CRUISE_MS - 2);
      expect(v, `${grade}`).toBeLessThan(CRUISE_MS + 2);
    }
  });
});

describe('the drive of the scene', () => {
  it('has nothing that joins the axles', () => {
    const { core, draft } = flowOf().drive;
    const axleOf = (id: string): string => (id.startsWith(FRONT) ? FRONT : id.startsWith(REAR) ? REAR : 'neither');
    for (const id of core.members) expect(axleOf(id), id).not.toBe('neither');
    const joins = [
      ...draft.links.map((l) => l.map(([id]) => id)),
      ...draft.springs.map(({ a, b }) => [a, ...(b ? [b] : [])]),
      ...draft.elements.map(({ a, b }) => [a, ...(b ? [b] : [])]),
    ];
    expect(joins.length).toBeGreaterThan(8);
    for (const ids of joins) expect(new Set(ids.map(axleOf)).size, ids.join(' ')).toBe(1);
  });

  it('shows powers that add up to the energies of the solver within 1 %', () => {
    for (const stop of [false, true]) {
      const rig = going({ grounds: ['ice', 'dry', 'dry', 'snow'], input: 0.7 }, stop ? 3 : 0.1);
      if (stop) rig.go(false);
      const { veh } = rig.rig;
      const half = [rig.drive.front!.halfshaftStiffness, rig.drive.rear!.halfshaftStiffness];
      const held = (): number => veh.solver.kineticEnergy() + [0, 1, 2, 3].reduce((s, i) => s + twistEnergyJ(NewtonMetres(veh.bus.driveNm[i]!), half[i >> 1]!), 0);
      const [heldBefore, spinBefore, lossBefore] = [held(), wheelEnergy(veh.bus, veh.wheelInertia), veh.solver.lossEnergy];
      const [used, returned] = [rig.usedJ, rig.returnedJ];
      const window = 0.1;
      const sum = { battery: 0, motorLoss: 0, motor: 0, gear: 0, hubs: 0, push: 0, tyre: 0, brake: 0, stored: 0, spin: 0 };
      for (let n = 0; n < 8; n++) {
        rig.advance(Seconds(window));
        const f = rig.flow;
        sum.battery += total(f.batteryW) * window;
        sum.motorLoss += total(f.motorLossW) * window;
        sum.motor += total(f.motorW) * window;
        sum.gear += total(f.gearW) * window;
        sum.hubs += total(f.wheelW) * window;
        sum.push += total(f.pushW) * window;
        sum.tyre += total(f.tyreW) * window;
        sum.brake += total(f.brakeW) * window;
        sum.stored += total(f.storedW) * window;
        sum.spin += f.spinW * window;
      }
      const near = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThan(0.01 * Math.abs(sum.battery));
      expect(Math.abs(sum.battery)).toBeGreaterThan(3000);
      expect(Math.sign(sum.battery)).toBe(stop ? -1 : 1);
      near(sum.battery, rig.usedJ - used - (rig.returnedJ - returned));
      near(sum.battery, sum.motorLoss + sum.motor);
      expect(sum.gear).toBeCloseTo(veh.solver.lossEnergy - lossBefore, 3);
      near(sum.stored, held() - heldBefore);
      near(sum.spin, wheelEnergy(veh.bus, veh.wheelInertia) - spinBefore);
      near(sum.hubs, sum.push + sum.tyre + sum.spin + sum.brake);
      for (const a of [0, 1]) expect(rig.flow.motorLossW[a]).toBeGreaterThan(0);
    }
  });

  it('is the same however it is cut', () => {
    const [a, b] = [going({ grounds: FRONT_ON_ICE }), going({ grounds: FRONT_ON_ICE })];
    a.advance(Seconds(0.5));
    for (let n = 0; n < 1500; n++) b.advance(ELECTRIC_STEP);
    expect(b.readings()).toEqual(a.readings());
  });
});

describe('the setup of a car with motors', () => {
  const { stock } = flowOf();

  it('opens as made and stays inside its ranges', () => {
    expect(isStock(stock, stock)).toBe(true);
    expect(stock.electric).toMatchObject({ mode: 'load', frontNm: 219, rearNm: 326, lagS: 0.01, regenG: 0.2, regenKw: 200 });
    for (const key of Object.keys(ELECTRIC_RANGES) as ElectricNumber[]) {
      const { min, max } = ELECTRIC_RANGES[key];
      const set = (v: number): DrivelineSetup => editDriveline(stock, { electric: { [key]: v } }, stock);
      expect(set(1e6).electric![key]).toBe(max);
      expect(set(-1e6).electric![key]).toBe(min);
      expect(set(Number.NaN)).toEqual(stock);
      expect(stock.electric![key]).toBeGreaterThanOrEqual(min);
      expect(stock.electric![key]).toBeLessThanOrEqual(max);
      expect(isStock(set(stock.electric![key] === max ? min : max), stock)).toBe(false);
    }
    expect(editDriveline(stock, { electric: { mode: 'both' as ElectricSetup['mode'] } }, stock)).toEqual(stock);
    // The road and the pedal are the driver's.
    expect(isStock(editDriveline(stock, { grade: 0.2, input: 1, grounds: FRONT_ON_ICE }, stock), stock)).toBe(true);
  });

  it('has no dead control', () => {
    // Off the line on a snowy hill at full pedal, then the pedal up: every figure of the panel shows in one of the two.
    const drive = (electric: Partial<ElectricSetup>, more: DrivelineChange = {}): number[] => {
      const rig = going({ input: 1, grounds: ['dry', 'dry', 'snow', 'dry'], ...more, electric }, 0.6);
      const r = rig.readings();
      const out = [r.v, rig.flow.motorW[0]!, rig.flow.motorW[1]!];
      rig.go(false);
      rig.advance(Seconds(0.4));
      return [...out, rig.readings().ax, rig.flow.batteryW[0]!];
    };
    const base = drive({});
    const moved = (it: number[]): boolean => it.some((v, i) => Math.abs(v - base[i]!) > 0.02 * Math.max(1, Math.abs(base[i]!)));
    for (const mode of SPLIT_MODES.slice(1)) expect(moved(drive({ mode })), mode).toBe(true);
    const others: Omit<Record<ElectricNumber, number>, 'regenKw'> = { frontNm: 100, rearNm: 150, lagS: 0.15, regenG: 0.05 };
    for (const [key, v] of Object.entries(others)) expect(moved(drive({ [key]: v })), key).toBe(true);
    // The battery's power shows at speed only.
    const slowing = (regenKw: number): number => {
      const rig = going({ input: 1, electric: { regenKw: Kilowatts(regenKw) } }, 6);
      rig.go(false);
      rig.advance(Seconds(0.5));
      return -rig.readings().ax;
    };
    expect(slowing(60)).toBeLessThan(0.8 * slowing(stock.electric!.regenKw));
    expect(moved(drive({}, { cgHeightM: Metres(0.8) }))).toBe(true);
    expect(moved(drive({}, { frontShare: 0.35 }))).toBe(true);
  });
});
