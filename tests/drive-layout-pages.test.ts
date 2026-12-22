// The layout pages of the drivetrains section (stage V5b1): every open page builds its rig and its model, the scene
// «Потік потужності» shows the powers the solver has, and no control of the panel is dead.
import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, layoutPage, LAYOUT_PAGES, scenesOf, type DriveLayoutId } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import {
  AXLE_DEVICES, defOf, DEVICE_NUMBERS, editDriveline, groundAt, isStock, SETUP_RANGES, setupBias, setupCoastBias, type DrivelineSetup, type SetupNumber,
} from '../src/drive-layout/edit-driveline.ts';
import { OneAxleFlow } from '../src/drive-layout/flow-rig.ts';
import { DiffRig, RIG_STEP } from '../src/drivetrain/diff-rig.ts';
import { LSD } from '../src/drivetrain/final-drive.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { twistEnergyJ } from '../src/drive-layout/overlay-frame.ts';

/** The pages of one driven axle whose records are here, open or not: the next stage opens them on the same rig. */
const ONE_AXLE = LAYOUT_PAGES.filter((p) => p.group === 'one-axle').map((p) => p.id);
const OPEN = LAYOUT_PAGES.filter((p) => scenesOf(p.id).length > 0).map((p) => p.id);
const carOf = (id: DriveLayoutId): string => layoutPage(id)!.car;
const flowOf = (car: string): OneAxleFlow => new OneAxleFlow(drivelineRecords(car), { cgHeightM: cgHeightOf(carById(car)!).m });
const GT4 = 'porsche-718-cayman-gt4';

describe.each(ONE_AXLE)('the flow of power on the page %s', (id) => {
  it('equals the powers of the solver’s elements within 1 %', () => {
    const rig = flowOf(carOf(id));
    // One wheel on ice and the clutch slipping: every element that can turn power into heat does.
    const slot = rig.axle === 'front' ? 0 : 2;
    rig.apply(editDriveline(rig.setup, { grounds: groundAt(rig.setup, slot, 'ice'), input: 0.7 }, rig.stock));
    rig.go(true);
    rig.advance(0.1);
    const { veh } = rig.rig;
    const { solver, bus } = veh;
    const ids = solver.core.elements.ids;
    const k = rig.rig.cd.axle.halfshaftStiffness;
    const held = (): number => solver.kineticEnergy() + [slot, slot + 1].reduce((s, i) => s + twistEnergyJ(bus.driveNm[i]!, k), 0);
    let [clutch, device, gears, before] = [0, 0, 0, held()];
    const count = (sign: number): void => {
      ids.forEach((name, e) => {
        if (name === LSD) device += sign * solver.energy[e]!;
        else clutch += sign * solver.energy[e]!;
      });
      gears += sign * solver.lossEnergy;
    };
    count(-1);
    // Whole windows of the meter, so that its averages cover exactly the time between the two counts.
    const seconds = 0.5;
    const window = 0.1;
    const shown = { engine: 0, clutch: 0, device: 0, gears: 0, hubs: 0, stored: 0, tyres: 0, push: 0 };
    let hubs = 0;
    for (let n = 0; n < Math.round(seconds / window); n++) {
      rig.advance(window);
      const f = rig.flow;
      const sum = (a: Float64Array): number => a.reduce((s, v) => s + v, 0);
      shown.engine += f.engineW * window;
      shown.clutch += f.clutchW * window;
      shown.device += f.deviceW * window;
      shown.gears += (f.gearboxW + f.finalDriveW) * window;
      shown.hubs += sum(f.wheelW) * window;
      shown.stored += f.storedW * window;
      shown.tyres += sum(f.tyreW) * window;
      shown.push += sum(f.pushW) * window;
      hubs = sum(f.wheelW);
    }
    count(1);
    const near = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThan(0.01 * shown.engine);
    expect(shown.engine).toBeGreaterThan(1000);
    expect(shown.clutch).toBeCloseTo(clutch, 3);
    expect(shown.device).toBeCloseTo(device, 3);
    expect(shown.gears).toBeCloseTo(gears, 3);
    expect(shown.clutch).toBeGreaterThan(0);
    expect(shown.gears).toBeGreaterThan(0);
    if (ids.includes(LSD)) expect(shown.device).toBeGreaterThan(0);
    // What the meter calls stored is what the shafts gained in spin and twist, the damping's little heat with it.
    near(shown.stored, held() - before);
    // At the hubs the power goes to the wheels' spin, the sliding and the push.
    const wheels = 0.5 * veh.wheelInertia[slot]! * (bus.omega[slot]! ** 2 + bus.omega[slot + 1]! ** 2);
    expect(shown.hubs).toBeGreaterThan(shown.push + shown.tyres - 0.02 * shown.engine);
    expect(shown.hubs - shown.push - shown.tyres).toBeLessThan(wheels + 0.02 * shown.engine);
    expect(hubs).toBeGreaterThan(0);
  });

  it('glows with T·ω of each halfshaft', () => {
    const rig = flowOf(carOf(id));
    rig.go(true);
    rig.advance(0.6);
    const { bus } = rig.rig.veh;
    // One window of the meter, 1/60 s, against the average of the solver's own torque times the wheel's speed.
    const own = [0, 0, 0, 0];
    for (let n = 0; n < 50; n++) {
      rig.advance(RIG_STEP);
      for (let i = 0; i < 4; i++) own[i]! += (bus.driveNm[i]! * bus.omega[i]!) / 50;
    }
    const frame = newDrivelineFrame();
    rig.frame(frame);
    const driven = rig.axle === 'front' ? [0, 1] : [2, 3];
    frame.glowWheels.forEach((glow, i) => {
      if (!driven.includes(i)) return expect(glow).toBe(0);
      expect(glow).toBeCloseTo(own[i]! / (rig.fullW / 2), 6);
      expect(glow).toBeGreaterThan(0.05);
    });
    const prop = rig.axle === 'rear' ? frame.glowRear : frame.glowFront;
    if (rig.rig.veh.propshaft >= 0) expect(prop).toBeGreaterThan(frame.glowWheels[driven[0]!]! * 0.9);
    else expect(prop).toBe(0);
  });
});

describe('the rig of the layout pages', () => {
  it('is the differential page’s own rig, bit for bit, while the visitor asks for no input, mass or device', () => {
    const car = 'bmw-m3-e30';
    const a = new DiffRig({ build: (differential) => buildCarDrive(car, { differential }), factory: buildCarDrive(car).axle.differential });
    const b = new DiffRig({ build: (differential) => buildCarDrive(car, { differential }), factory: buildCarDrive(car).axle.differential });
    b.setFreeGround(0, 'dry');
    b.setMass({});
    b.setInput(null);
    for (const rig of [a, b]) {
      rig.setGround(0, 'ice');
      rig.setGrade(0.05);
      rig.go(true);
      rig.advance(4);
    }
    const [sa, sb] = [new Float64Array(a.veh.snapshotSize()), new Float64Array(b.veh.snapshotSize())];
    a.veh.snapshot(sa, 0);
    b.veh.snapshot(sb, 0);
    expect(sb).toEqual(sa);
  });

  it('lets the clutch pass the torque asked for while it slips, and drives the PDK car in first', () => {
    const rig = flowOf(GT4);
    for (const input of [0.3, 0.6]) {
      rig.apply(editDriveline(rig.setup, { input }, rig.stock));
      rig.restart();
      rig.go(true);
      rig.advance(0.7);
      rig.advance(0.05);
      const r = rig.readings();
      expect(r.clutchSlips).toBe(true);
      const engineNm = rig.flow.engineW / (rig.fullW / rig.fullNm);
      expect(engineNm / r.inputNm).toBeGreaterThan(0.97);
      expect(engineNm / r.inputNm).toBeLessThan(1.03);
    }
    rig.advance(6);
    // First of the PDK at 2000 rpm: 14.15 overall on the 295/30 R20's radius.
    const cd = rig.rig.cd;
    expect(rig.readings().v).toBeCloseTo(((2000 * Math.PI) / 30 / cd.gears[0]!.ratio) * cd.radius[2]!, 1);
  });

  it('loads the GT4’s rear axle most before it moves, and more of it as it pulls away', () => {
    const rig = flowOf(GT4);
    const rest = rig.readings();
    expect(rest.v).toBe(0);
    expect(rest.rearN).toBeGreaterThan(rest.frontN);
    expect(rest.rearN).toBeCloseTo(rest.restRearN, 6);
    rig.go(true);
    rig.advance(0.7);
    expect(rig.readings().rearN).toBeGreaterThan(rest.restRearN * 1.1);
  });

  it('holds the car on a grade until it pulls, whichever axle is driven', () => {
    for (const car of [GT4, 'civic-type-r-fk8']) {
      const rig = flowOf(car);
      rig.apply(editDriveline(rig.setup, { grade: 0.2, input: 0.6 }, rig.stock));
      rig.restart();
      rig.go(true);
      let back = 0;
      for (let n = 0; n < 200; n++) {
        rig.advance(0.01);
        back = Math.min(back, rig.readings().v);
      }
      expect(back).toBeGreaterThan(-0.15);
      expect(rig.readings().v).toBeGreaterThan(3);
    }
  });
});

describe('editDriveline', () => {
  const rig = flowOf(GT4);
  const { stock } = rig;

  it('starts from the car as made', () => {
    expect(defOf(stock)).toEqual({ kind: 'plate', lockDrive: 0.3, lockCoast: 0.37 });
    expect(stock.frontShare).toBe(carById(GT4)!.body.frontShare);
    expect(isStock(stock, stock)).toBe(true);
    // Porsche's 30 and 37 per cent as torque bias ratios.
    expect(setupBias(stock)).toBeCloseTo(1.857, 3);
    expect(setupCoastBias(stock)).toBeCloseTo(2.175, 3);
  });

  it('brings a device’s figures back to the stock ones when another device goes in', () => {
    const tuned = editDriveline(stock, { lockDrive: 0.6, preloadNm: 80 }, stock);
    expect(defOf(tuned)).toEqual({ kind: 'plate', lockDrive: 0.6, lockCoast: 0.37, preloadNm: 80 });
    const open = editDriveline(tuned, { device: 'open' }, stock);
    expect(defOf(open)).toEqual({ kind: 'open' });
    expect(editDriveline(open, { device: 'plate' }, stock)).toEqual(stock);
    // The grade and the grounds are not the device's.
    expect(editDriveline({ ...tuned, grade: 0.2 }, { device: 'locked' }, stock).grade).toBe(0.2);
  });

  it('keeps every figure inside its range and what is no figure as it was', () => {
    for (const key of Object.keys(SETUP_RANGES) as SetupNumber[]) {
      const { min, max } = SETUP_RANGES[key];
      expect(editDriveline(stock, { [key]: 1e9 }, stock)[key]).toBe(max);
      expect(editDriveline(stock, { [key]: -1e9 }, stock)[key]).toBe(min);
      expect(editDriveline(stock, { [key]: Number.NaN }, stock)[key]).toBe(stock[key]);
    }
    const odd = editDriveline(stock, { device: 'magic' as never, grounds: ['dry', 'mud' as never, 'ice', 'dry'] }, stock);
    expect(odd.device).toBe('plate');
    expect(odd.grounds).toEqual(['dry', 'dry', 'ice', 'dry']);
    expect(editDriveline(odd, {}, stock)).toEqual(odd);
  });
});

describe('no control is dead', () => {
  // Each control against the scene it is for: the figures of the page a second into the launch.
  const figures = (setup: DrivelineSetup, seconds: number): number[] => {
    const rig = flowOf(GT4);
    rig.apply(setup);
    rig.go(true);
    rig.advance(seconds);
    const r = rig.readings();
    return [r.v, r.frontN, r.rearN, r.deviceNm, ...rig.flow.wheelW, ...rig.flow.tyreW, rig.flow.clutchW];
  };
  const { stock } = flowOf(GT4);
  const split = editDriveline(stock, { grounds: ['dry', 'dry', 'ice', 'dry'] }, stock);
  const moved = (a: number[], b: number[]): boolean => a.some((v, i) => Math.abs(v - b[i]!) > 0.02 * Math.max(1, Math.abs(v)));

  it.each<[SetupNumber, number, 'open' | 'plate' | 'helical']>([
    ['input', 0.2, 'plate'],
    ['grade', 0.2, 'plate'],
    ['cgHeightM', 0.8, 'plate'],
    ['frontShare', 0.6, 'plate'],
    ['lockDrive', 0.6, 'plate'],
    ['preloadNm', 150, 'plate'],
    ['tbr', 4.5, 'helical'],
  ])('%s', (key, value, device) => {
    const base = editDriveline(split, { device }, stock);
    expect(moved(figures(base, 1), figures(editDriveline(base, { [key]: value }, stock), 1))).toBe(true);
  });

  it('the overrun’s locking value, by the bias the panel shows beside it', () => {
    // The scene never drives the engine from the wheels, and the panel says that the value works on overrun.
    expect(setupCoastBias(editDriveline(stock, { lockCoast: 0.6 }, stock))).not.toBeCloseTo(setupCoastBias(stock), 2);
  });

  it('every device and every ground', () => {
    const seen = AXLE_DEVICES.map((device) => figures(editDriveline(split, { device }, stock), 1));
    for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) expect(moved(seen[i]!, seen[j]!), `${AXLE_DEVICES[i]} ${AXLE_DEVICES[j]}`).toBe(true);
    const full = editDriveline(stock, { input: 1 }, stock);
    const grounds = (['dry', 'wet', 'snow', 'ice', 'air'] as const).map((g) => figures({ ...full, grounds: ['dry', 'dry', g, g] }, 1));
    for (let i = 1; i < grounds.length; i++) expect(moved(grounds[i]!, grounds[i - 1]!), String(i)).toBe(true);
    // The free wheels' ground shows only in what their tyres hold: the overlays' circles.
  });

  it('every figure of a device is one of the panel’s', () => {
    for (const keys of Object.values(DEVICE_NUMBERS)) for (const key of keys) expect(SETUP_RANGES[key]).toBeDefined();
    expect(OPEN).toContain('mr');
  });
});
