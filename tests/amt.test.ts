// The automated manual (stage K17b): SMG II on the M3 E46's Getrag S6S420G, one record with two controls. The torque
// gap of a shift is the sum of the actuator's steps with the clutch open, the engine turns with the new gear once the
// clutch holds, and the same box shifted by the driver loses traction for several times longer. The runs step the
// engine and the car in Node for a few simulated seconds each.

import { describe, expect, it } from 'vitest';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById, GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { shiftComparison, type ShiftRun } from '../src/drivetrain/amt-lab.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { AMT_PHASES, AMT_STEPS, shiftTimeS, tractionGapS } from '../src/drivetrain/control/amt.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { DriveStory, defaultStory } from '../src/drivetrain/drive-story.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { CrankNm, CrankRadPerS, Seconds } from '../src/shared/units.ts';

const CAR = 'bmw-m3-e46';
const BOX = 'manual-rwd/bmw-m3-e46';

const records = () => {
  const car = carById(CAR)!;
  const drive = driveCarById(CAR)!;
  const engine = engineById(car.engine)!;
  return { records: { car, drive, gearbox: gearboxById(drive.gearbox)!, map: catalogueTorqueMap(engine) }, engine };
};

let runs: { manual: ShiftRun; amt: ShiftRun } | null = null;
const comparison = () => {
  if (!runs) {
    const { records: r, engine } = records();
    runs = shiftComparison(r, engine, { from: '2' });
  }
  return runs;
};

describe('the SMG II record', () => {
  it('is a variant of manual-rwd with two controls, on the M3 E46 with its S54', () => {
    const page = GEARBOX_PAGES.find((p) => p.id === 'manual-rwd')!;
    const box = page.variants.find((v) => v.id === BOX)!;
    expect(box.car).toBe(CAR);
    expect(box.amt?.name).toBe('SMG II');
    expect(carById(CAR)!.engine).toBe('i6/bmw-m3-e46-s54');
    expect(carById(CAR)!.gearbox).toBe(BOX);
    expect(driveCarById(CAR)!.gearbox).toBe(BOX);
  });

  it("gives BMW's ratios to the three places BMW prints them", () => {
    const cd = buildCarDrive(CAR);
    const published = gearboxById(BOX)!.published;
    expect(cd.gears.map((g) => Math.round(g.ratio * 1000) / 1000)).toEqual(published.ratios);
    const reverse = cd.box.states.find((s) => s.name === 'R')!;
    expect(Math.round(Math.abs(reverse.ratio!) * 1000) / 1000).toBe(published.reverse);
  });

  it("shares BMW's 80 ms among the steps with the clutch open, every step taking time", () => {
    const t = gearboxById(BOX)!.amt!.timing;
    for (const step of AMT_STEPS) expect(t[step.time], step.phase).toBeGreaterThan(0);
    // The fastest SMG II shift BMW gives: 80 ms, read as the traction gap; the whole shift is longer.
    expect(tractionGapS(t)).toBeCloseTo(0.08, 9);
    expect(shiftTimeS(t)).toBeGreaterThan(tractionGapS(t));
  });

  it('puts the actuator in the car: a spec with the AMT, a snapshot that carries it', () => {
    const spec = vehicleLoadSpec(buildCarDrive(CAR));
    expect(spec.control.amt?.timing).toEqual(gearboxById(BOX)!.amt!.timing);
    const load = new VehicleLoad(spec);
    load.command({ kind: 'vehicle', action: 'amt', on: true });
    const copy = new VehicleLoad(spec);
    copy.restore(load.snapshot());
    expect(copy.amt!.on).toBe(true);
    // The E30's box has no actuator, and its car no AMT.
    expect(new VehicleLoad(vehicleLoadSpec(buildCarDrive('bmw-m3-e30'))).amt).toBeNull();
  });
});

describe('the actuator across threads', () => {
  it('goes on bit for bit from a snapshot taken in the middle of a shift', () => {
    const cd = buildCarDrive(CAR);
    const spec = vehicleLoadSpec(cd);
    const load = new VehicleLoad(spec);
    const sim = new EngineSim(synthConfig(buildEngine(engineById(carById(CAR)!.engine)!)).sim);
    sim.attach(new LoadedCrank(cd.map, load));
    load.command({ kind: 'vehicle', action: 'amt', on: true });
    const story = new DriveStory(cd, load, sim, { ...defaultStory(cd), idleS: Seconds(0.3), keepFoot: true });
    const dt = 1 / 2000;
    while (!(load.amt!.phase === 'sync' && story.shifts.length === 1) && story.time < 30) {
      story.drive(Seconds(dt));
      sim.step(Seconds(dt));
    }
    expect(load.amt!.phase).toBe('sync');
    const mid = structuredClone(load.snapshot());
    const copy = new VehicleLoad(spec);
    copy.restore(mid);
    expect(copy.engineRequest()).toEqual(load.engineRequest());
    const input: CrankInput = { omega: CrankRadPerS(0), pedal: 1, engineNm: CrankNm(0), engineInertia: cd.map.inertia, state: 'running' };
    for (let i = 0; i < 600; i++) {
      input.omega = CrankRadPerS(load.crankSpeed - 0.3 * i * dt * 100);
      const a = load.step(input, Seconds(dt));
      const b = copy.step(input, Seconds(dt));
      expect(b.torqueNm).toBe(a.torqueNm);
      expect(copy.engineRequest()).toEqual(load.engineRequest());
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
    // The switch moved during a shift: the shift runs to its end with the actuator, then the driver has the box.
    const third = new VehicleLoad(spec);
    third.restore(mid);
    third.command({ kind: 'vehicle', action: 'amt', on: false });
    expect(third.amt!.on).toBe(true);
    for (let i = 0; i < 2000 && third.amt!.active; i++) third.step({ ...input, omega: third.crankSpeed }, Seconds(dt));
    expect(third.amt!.active).toBe(false);
    expect(third.amt!.on).toBe(false);
    expect(third.control.sleeve).toBe(third.amt!.to);
  }, 60_000);
});

describe('a downshift asked of the actuator', () => {
  it('is refused past the rev limit and runs, blipped, below it', () => {
    const cd = buildCarDrive(CAR);
    const spec = vehicleLoadSpec(cd);
    const load = new VehicleLoad(spec);
    const sim = new EngineSim(synthConfig(buildEngine(engineById(carById(CAR)!.engine)!)).sim);
    sim.attach(new LoadedCrank(cd.map, load));
    load.command({ kind: 'vehicle', action: 'amt', on: true });
    const story = new DriveStory(cd, load, sim, { ...defaultStory(cd), idleS: Seconds(0.3), keepFoot: true });
    const dt = 1 / 2000;
    const m = load.control;
    const third = m.gearIndex('3')!;
    while (!(m.sleeve === third && !load.amt!.active && sim.rpm > 6000) && story.time < 30) {
      story.drive(Seconds(dt));
      sim.step(Seconds(dt));
    }
    expect(sim.rpm).toBeGreaterThan(6000);
    // First or second from third at 6000 rpm would turn the engine far past its 8000 rpm limit.
    for (const gear of ['1', '2']) {
      load.command({ kind: 'vehicle', action: 'gear', gear });
      for (let i = 0; i < 20; i++) sim.step(Seconds(dt));
      expect(load.amt!.active, gear).toBe(false);
      expect(m.target, gear).toBe(third);
      expect(m.gearIn(load.vehicle.solver), gear).toBe('3');
    }
    // Off the gas and on the brake down to 4500 rpm, where second needs about 6800.
    sim.pedal = 0;
    load.command({ kind: 'vehicle', action: 'brake', value: 0.3 });
    for (let i = 0; i < 20_000 && sim.rpm > 4500; i++) sim.step(Seconds(dt));
    load.command({ kind: 'vehicle', action: 'brake', value: 0 });
    load.command({ kind: 'vehicle', action: 'gear', gear: '2' });
    sim.step(Seconds(dt));
    expect(load.amt!.active).toBe(true);
    let peak = 0;
    for (let i = 0; i < 4000 && load.amt!.active; i++) {
      sim.step(Seconds(dt));
      peak = Math.max(peak, sim.rpm);
    }
    expect(m.gearIn(load.vehicle.solver)).toBe('2');
    expect(peak).toBeLessThan(cd.map.limitRpm);
    // The blip brought the engine up toward second's speed: more than 6000 rpm by the end of the shift.
    expect(sim.rpm).toBeGreaterThan(6000);
  }, 60_000);
});

describe('a 2→3 at full throttle', () => {
  it('runs the seven steps in order, each for its time, the cone and the clutch as long as they need', () => {
    const { amt } = comparison();
    const t = gearboxById(BOX)!.amt!.timing;
    expect(amt.steps.map((s) => s.phase)).toEqual(AMT_STEPS.map((s) => s.phase));
    expect(AMT_STEPS.map((s) => s.phase)).toEqual(AMT_PHASES.slice(1));
    const dt = 1 / 2000;
    for (const [i, step] of AMT_STEPS.entries()) {
      const ran = amt.steps[i]!.s;
      if (step.phase === 'sync' || step.phase === 'clutch-close') expect(ran, step.phase).toBeGreaterThanOrEqual(t[step.time] - dt);
      else expect(Math.abs(ran - t[step.time]), step.phase).toBeLessThanOrEqual(dt * 1.01);
    }
  }, 60_000);

  it('loses traction for exactly the actuator steps with the clutch open, 80 ms when the cone is in time', () => {
    const { amt } = comparison();
    const t = gearboxById(BOX)!.amt!.timing;
    const open = amt.steps.filter((s) => s.phase === 'neutral' || s.phase === 'sync' || s.phase === 'engage').reduce((s, x) => s + x.s, 0);
    const gap = amt.gapEnd - amt.gapStart;
    // The clutch carries nothing from the end of clutch-open until clutch-close has raised its clamp a little.
    const before = amt.steps.slice(0, 2).reduce((s, x) => s + x.s, 0);
    expect(Math.abs(amt.gapStart - before)).toBeLessThanOrEqual(0.003);
    expect(Math.abs(gap - open)).toBeLessThanOrEqual(0.003);
    expect(Math.abs(gap - tractionGapS(t))).toBeLessThanOrEqual(0.003);
  }, 60_000);

  it('turns the engine with the new gear once the clutch holds', () => {
    const { amt, manual } = comparison();
    for (const run of [amt, manual]) {
      expect(Number.isFinite(run.rpmLocked), run.control).toBe(true);
      expect(Math.abs(run.rpmLocked - run.rpmGearLocked) / run.rpmGearLocked, run.control).toBeLessThan(0.01);
      // And with the road: the driven wheels through the final drive and third, give or take the driveline's swing. The
      // robot closes the clutch in 70 ms and it locks while the halfshafts still swing back: 4 % here is 3 rad/s across
      // them, what a swing of some 5° does at a few hertz.
      expect(Math.abs(run.rpmLocked - run.rpmWheelsLocked) / run.rpmWheelsLocked, run.control).toBeLessThan(run.control === 'amt' ? 0.05 : 0.03);
      // Down from the shift speed to about the classic drop: 2.528 → 1.669.
      expect(run.rpmLocked).toBeLessThan(run.rpmBefore * 0.75);
    }
  }, 60_000);

  it('beats the driver on the same box: a shorter gap, the clutch holding sooner, more speed a second later', () => {
    const { amt, manual } = comparison();
    expect(manual.gapEnd - manual.gapStart).toBeGreaterThan(3 * (amt.gapEnd - amt.gapStart));
    expect(amt.locked).toBeLessThan(manual.locked);
    expect(amt.speedAfter).toBeGreaterThan(manual.speedAfter);
    // The same stretch of time, give or take the one sample its start may fall on either side of.
    expect(Math.abs(amt.t.length - manual.t.length)).toBeLessThanOrEqual(1);
  }, 60_000);
});
