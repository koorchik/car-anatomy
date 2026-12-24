// The Porsche 911 Carrera 4 (992), stage V4c: the rear axle driven, the front one behind a clutch. The records are held
// to what Porsche publishes and to the Carrera T they share a body and a gearbox with, the clutch to what its gearing and
// capacity must do, and the run to 100 km/h, the site's figure for this car, to the maker's time.
import { describe, expect, it } from 'vitest';
import { fourWheelDrive } from '../src/data/driveline-drive.ts';
import { carById } from '../src/data/cars.ts';
import { LAYOUT_CARS } from '../src/data/drive-layouts.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { awdSteadyTopSpeed } from '../src/drivetrain/awd-figures.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { awdVehicle, CENTRE_FRONT, CENTRE_REAR, COUPLING, couplingLead, FRONT_SHAFT, REAR_SHAFT } from '../src/drivetrain/awd.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { CouplingControl } from '../src/drivetrain/control/coupling.ts';
import { CLUTCH, CRANK, DISC, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { finalRatio } from '../src/drivetrain/layouts/transaxle.ts';
import { SLIP } from '../src/drivetrain/solver.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { peakTorque } from '../src/engine/torque-map.ts';
import { siteZeroTo100 } from '../src/data/site-time.ts';
import { KW_PER_HP, NewtonMetres, RAD_S_PER_RPM, Seconds } from '../src/shared/units.ts';
import { transaxleDiffOutput } from '../src/vehicle/gearbox-place.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { linksIn } from './source-links-in.ts';

const ID = 'porsche-911-carrera-4-992';
const car = carById(ID)!;
const carreraT = carById('porsche-911-carrera-t-992')!;
const line = drivelineById(ID)!;
const drive = fourWheelDrive(ID)!;
const shaft = (veh: VehicleStep, id: string): number => veh.solver.springApplied[veh.solver.core.springs.ids.indexOf(id)]!;

describe('the records', () => {
  it('take the 283 kW engine at 450 N·m, not the 440 of one release', () => {
    expect(car.engine).toBe(carreraT.engine);
    const facts = engineFacts(car.engine)!;
    expect(facts.powerHp! * KW_PER_HP).toBeCloseTo(283, 0);
    // Porsche's US data sheets give this engine 331 lb-ft; 440 N·m would be 325.
    expect(facts.torqueNm! / 1.35581795).toBeGreaterThan(330.5);
    expect(facts.torqueNm! / 1.35581795).toBeLessThan(332);
    expect(peakTorque(drive.map).nm).toBeCloseTo(facts.torqueNm!, 0);
  });

  it("share the Carrera T's body, on the standard suspension and the narrower wheels", () => {
    expect(car.body.wheelbaseM).toBe(carreraT.body.wheelbaseM);
    expect(car.dimensions!.widthM).toBe(carreraT.dimensions!.widthM);
    // The sport suspension of the Carrera T: 7 mm lower, 11 mm longer.
    expect(car.dimensions!.heightM - carreraT.dimensions!.heightM).toBeCloseTo(0.007, 6);
    expect(carreraT.dimensions!.lengthM - car.dimensions!.lengthM).toBeCloseTo(0.011, 6);
    expect(car.massKg).toBeGreaterThan(carreraT.massKg);
    // Transport Canada prints 38/62 for the Carrera 4 in whole per cent, and NHTSA weighed 37.8 % on a rear-driven Carrera:
    // the front drive's 50 kg do not show at that rounding, but they cannot lighten the front axle.
    expect(car.body.frontShare).toBe(0.38);
    expect(car.body.frontShare).toBeGreaterThanOrEqual(carreraT.body.frontShare);
  });

  it('name a source for the driveline and only real fields of it as unverified', () => {
    for (const url of linksIn(line.sources)) expect(url).toMatch(/^https:\/\//);
    expect(new Set(line.unverified).size).toBe(line.unverified.length);
    for (const path of line.unverified) {
      const value = path.split('.').reduce<unknown>((v, key) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined), line);
      expect(value, path).not.toBeUndefined();
    }
    // What Porsche has never published of this clutch stays marked.
    expect(line.unverified).toEqual(expect.arrayContaining(['link.coupling.maxNm', 'link.coupling.lagS', 'link.overspeed', 'power.gearbox']));
  });

  it("puts the Carrera T's gearbox where that car has it, with its final drive, and says that it is not the car's own", () => {
    const gearbox = gearboxById((line.power as { gearbox: string }).gearbox)!;
    expect(gearbox.car).toBe(carreraT.id);
    const spec = gearboxSpec(gearbox);
    expect(finalRatio(spec)).toBeCloseTo(line.rear!.finalDrive.ratio, 1);
    const joint = transaxleDiffOutput(carreraT, buildEngine(engineById(car.engine)!), spec);
    for (let k = 0; k < 3; k++) expect(Math.abs(line.driveline.diffOutputs.rear![k]! - joint[k]!)).toBeLessThanOrEqual(0.001);
    expect(car.gearbox).toBeNull();
    expect(LAYOUT_CARS[ID]!.note!()).toMatch(/PDK/);
    // The shaft runs forward from the gearbox to the front axle and is as long as its points say.
    const [a, b] = line.driveline.propshaft!.points;
    expect(b![0]).toBeGreaterThan(a![0]);
    expect(Math.hypot(b![0] - a![0], b![1] - a![1], b![2] - a![2])).toBeCloseTo(line.front!.shaft!.lengthM, 2);
  });
});

describe('the clutch to the front axle', () => {
  it('is led by the gearing: the front final drive on the smaller front tyres runs the axle ahead of the road by under 1 %', () => {
    const lead = couplingLead(drive)!;
    // The published 3.33 against 3.56 undoes what the front tyres are smaller by and a little more; the estimate adds to it.
    const { front, rear, link } = line;
    const published = ((rear!.finalDrive.ratio / front!.finalDrive.ratio) * drive.radius[0]!) / drive.radius[2]! - 1;
    expect(published).toBeGreaterThan(0);
    expect(lead).toBeCloseTo((1 + published) * (1 + (link as { overspeed: number }).overspeed) - 1, 4);
    expect(drive.radius[0]! / drive.radius[2]!).toBeCloseTo(0.94, 2);
    expect(lead).toBeGreaterThan(0);
    expect(lead).toBeLessThan(0.01);
  });

  /**
   * Second gear on a dry road with 150 N·m from the engine, the clutch holding what its control asks at `throttle`, by
   * default the pedal that gives that torque; the mean torques of both shafts over the last half second, N·m, since the
   * drive still swings from the engine's torque coming on.
   */
  function pull(throttle = 1 / 3, capacity?: number): { front: number; rear: number; state: number } {
    const veh = awdVehicle(drive);
    const s = veh.solver;
    const crank = memberIndex(s.core, CRANK);
    const device = drive.centre.device;
    if (device.kind !== 'coupling') throw new Error('a coupling');
    const control = new CouplingControl(s, capacity === undefined ? device : { ...device, maxNm: NewtonMetres(capacity) }, { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR });
    s.drive[crank] = 1500 * RAD_S_PER_RPM;
    s.core.coords.forEach((id, k) => {
      if (id === CRANK || id === DISC) s.phiDot[k] = 1500 * RAD_S_PER_RPM;
    });
    s.command[elementIndex(s.core, drive.gears[1]!.element)] = 600;
    const h = 1 / 3000;
    const mean = { front: 0, rear: 0 };
    let n = 0;
    while (veh.time < 4) {
      s.command[elementIndex(s.core, CLUTCH)] = Math.min(1, veh.time / 1.5);
      if (veh.time > 3) {
        s.drive[crank] = Number.NaN;
        s.memberTorque[crank] = 150;
      }
      control.step(s, Seconds(h), throttle);
      veh.step(h);
      if (veh.time > 3.5) {
        mean.front += shaft(veh, FRONT_SHAFT);
        mean.rear += shaft(veh, REAR_SHAFT);
        n++;
      }
    }
    return { front: mean.front / n, rear: mean.rear / n, state: s.state[elementIndex(s.core, COUPLING)]! };
  }

  it('passes its capacity forward while it slips, and the rear axle keeps the rest', () => {
    const p = pull(1, 80);
    expect(p.state).toBe(SLIP);
    expect(Math.abs(p.front / 80 - 1)).toBeLessThan(0.03);
    expect(p.rear).toBeGreaterThan(2 * p.front);
  }, 60_000);

  it('sends more forward ahead of the slip, from the throttle, than the slip alone would call for', () => {
    const [slipOnly, ahead] = [pull(0), pull()];
    expect(slipOnly.front).toBeGreaterThan(0);
    expect(ahead.front).toBeGreaterThan(1.3 * slipOnly.front);
    // The rear stays the primary axle, and the front never gets more than the clutch can hold.
    expect(ahead.rear).toBeGreaterThan(ahead.front);
    expect(ahead.front).toBeLessThanOrEqual(450);
  }, 60_000);
});

describe('the run', () => {
  const PUBLISHED = car.published.zeroTo100S!;
  const run = awdDynamicRun(drive, { sampleS: Seconds(0.01) });

  it("is the site's figure for this car", () => {
    expect(siteZeroTo100(ID)).toBeCloseTo(run.zeroTo100S!, 6);
  }, 60_000);

  it('is slower than the 4.2 s of the PDK by the shift of the manual: without the break in the drive it is within +5/−15 %', () => {
    const t = run.zeroTo100S!;
    // The pull breaks once, between first and second: the time the car hardly gains speed, after the launch.
    const v = run.speeds;
    let broken = 0;
    for (let i = 101; i / 100 < t; i++) if ((v[i]! - v[i - 1]!) / 0.01 < 1) broken += 0.01;
    expect(broken).toBeGreaterThan(0.25);
    expect(broken).toBeLessThan(0.6);
    // The whole run is slower than the PDK's published time, so the page says why (the note in LAYOUT_CARS). Porsche's own
    // cars lose more: the Carrera S takes 4.2 s with this gearbox and 3.5 s with the PDK (releases of April 2020 and 2019).
    expect(t).toBeGreaterThan(PUBLISHED);
    expect(t).toBeLessThan((4.2 / 3.5) * PUBLISHED);
    // What a dual-clutch box saves, the break itself, brings it inside.
    expect(t - broken).toBeLessThan(1.05 * PUBLISHED);
    expect(t - broken).toBeGreaterThan(0.85 * PUBLISHED);
  });

  it('gains from the driven front axle: with the clutch open the same car is slower off the line', () => {
    const device = drive.centre.device;
    if (device.kind !== 'coupling') throw new Error('a coupling');
    const rear = awdDynamicRun({ ...drive, centre: { ...drive.centre, device: { ...device, maxNm: NewtonMetres(1) } } });
    expect(rear.zeroTo100S! - run.zeroTo100S!).toBeGreaterThan(0.3);
  }, 60_000);

  it('reaches the published top speed within 7 % on the EPA road load', () => {
    expect(Math.abs((awdSteadyTopSpeed(drive).v * 3.6) / car.published.vmaxKmh - 1)).toBeLessThan(0.07);
  });
});
