// LuAZ-969M (drivetrains plan, stage V4b): the figures its records hold against the published ones, and its driveline by
// the core: the front axle always driven, the rear one by a dog, a rear differential the driver locks, gear hubs, and a
// creeper gear below first that no run shifts into.
import { describe, expect, it } from 'vitest';
import { buildTwoAxleDrive } from '../src/data/driveline-drive.ts';
import { carById } from '../src/data/cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { awdDynamicRun, awdStep } from '../src/drivetrain/awd-runs.ts';
import { awdBestWheelForce } from '../src/drivetrain/awd-figures.ts';
import { awdVehicle, FRONT_HALFSHAFTS, FRONT_SHAFT, overallRatio, REAR, REAR_HALFSHAFTS, REAR_SHAFT, setDiffLock, setPartTime, type AwdDrive } from '../src/drivetrain/awd.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { CLUTCH, CRANK, DISC, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { DIFF_LOCK, SIDE_LEFT, SIDE_RIGHT } from '../src/drivetrain/final-drive.ts';
import { finalRatio, speedRatio } from '../src/drivetrain/layouts/transaxle.ts';
import type { DrivetrainSolver } from '../src/drivetrain/solver.ts';
import { buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import { MetresPerS, Seconds } from '../src/shared/units.ts';
import { drivenTyreRadiusM } from '../src/vehicle/car.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { SURFACE_MU } from '../src/vehicle/surface.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, RL } from '../src/vehicle/wheel-bus.ts';
import { linksIn } from './source-links-in.ts';

const ID = 'luaz-969m';
const car = carById(ID)!;
const line = drivelineById(ID)!;
const record = gearboxById(car.gearbox!)!;
const box = buildGearbox(gearboxSpec(record));
const ad = buildTwoAxleDrive(ID);
const HUBS = 1.294;

const shaft = (s: DrivetrainSolver, id: string): number => s.springApplied[s.core.springs.ids.indexOf(id)]!;
const speed = (s: DrivetrainSolver, id: string): number => s.memberSpeed(memberIndex(s.core, id));

/** A start in a gear at 2500 rpm held by hand, with some wheels on ice, the dog and the lock as told. */
function start(o: { gear: string; dog: boolean; lock: boolean; ice: readonly number[]; seconds?: number }, drive: AwdDrive = ad): VehicleStep {
  const veh = awdVehicle(drive);
  const s = veh.solver;
  const w = (2500 * Math.PI) / 30;
  s.drive[memberIndex(s.core, CRANK)] = w;
  s.core.coords.forEach((id, k) => {
    if (id === CRANK || id === DISC) s.phiDot[k] = w;
  });
  const gear = [...drive.gears, drive.crawler!].find((g) => g.name === o.gear)!;
  s.command[elementIndex(s.core, gear.element)] = 600;
  setPartTime(s, o.dog);
  setDiffLock(s, 'rear', o.lock);
  for (const i of o.ice) (veh.chassis as LongitudinalChassis).surfaceMu[i] = SURFACE_MU.ice;
  const h = awdStep(drive);
  while (veh.time < (o.seconds ?? 1)) {
    s.command[elementIndex(s.core, CLUTCH)] = Math.min(1, veh.time / 1.2);
    veh.step(h);
  }
  return veh;
}
const speedOf = (veh: VehicleStep): number => (veh.chassis as LongitudinalChassis).v;

describe('the records', () => {
  it('hold the published body: 960 kg on a 1.8 m wheelbase, 280 mm over the road, 85 km/h', () => {
    expect(car.massKg).toBe(960);
    expect(car.body).toMatchObject({ wheelbaseM: 1.8, trackFrontM: 1.335, trackRearM: 1.33, frontShare: 0.635 });
    expect(car.dimensions).toMatchObject({ lengthM: 3.39, widthM: 1.61, heightM: 1.77, groundClearanceM: 0.28 });
    expect(car.published).toMatchObject({ vmaxKmh: 85, zeroTo100S: null });
    // The plant weighs the axles, 610 and 350 kg, and the overhangs with the wheelbase make up the length.
    expect(car.body.frontShare! * car.massKg).toBeCloseTo(610, 0);
    expect(car.dimensions!.frontOverhangM + car.body.wheelbaseM + car.dimensions!.rearOverhangM).toBeCloseTo(car.dimensions!.lengthM, 9);
    // 5.90-13 on a full cross-ply sidewall stands about 0.61 m tall.
    expect(drivenTyreRadiusM(car)).toBeGreaterThan(0.29);
    expect(drivenTyreRadiusM(car)).toBeLessThan(0.31);
  });

  it('give the gearbox the plant\'s ratios to its last place, the creeper below first', () => {
    const own = (name: string) => Math.abs(speedRatio(box, stateByName(box, name))!);
    const { ratios, reverse, crawler, finalDrive } = record.published;
    ratios.forEach((r, k) => expect(Math.abs(own(String(k + 1)) - r), `gear ${k + 1}`).toBeLessThanOrEqual(0.0015));
    expect(Math.abs(own('R') - reverse!)).toBeLessThanOrEqual(0.0015);
    expect(Math.abs(own('L') - crawler!)).toBeLessThanOrEqual(0.005);
    expect(finalRatio(box.spec)).toBeCloseTo(finalDrive!, 12);
    expect(box.spec.crawler).toBe('L');
    // Like first, the creeper turns the wheels ahead; its sleeve has no synchronizer.
    expect(Math.sign(stateByName(box, 'L').ratio!)).toBe(Math.sign(stateByName(box, '1').ratio!));
    expect(box.spec.elements.find((e) => e.id === 'sync-L')?.kind).toBe('dog');
    expect(line.front!.finalDrive.ratio).toBe(finalDrive);
    expect(line.rear!.finalDrive.ratio).toBe(finalDrive);
  });

  it('say what the plant left out, and rest on its manuals', () => {
    // The teeth are picked for the plant's ratios; the gears' size and width are the site's.
    expect(record.unverified).toEqual(expect.arrayContaining(['layout.desc.speeds[0].module', 'layout.desc.crawler.faceWidth']));
    expect(line.unverified).toEqual(expect.arrayContaining(['front.shaft', 'rear.shaft.tubeOuterMm']));
    // The manual shows the dog and forbids moving it on the go.
    expect(line.unverified.filter((f) => f.startsWith('link'))).toEqual([]);
    expect(car.unverified).toContain('engine');
    const note = record.verifyNote!;
    expect(note).toContain('із заводських посібників ЛуАЗ-969М');
    for (const url of linksIn([...car.sources, ...record.sources, ...line.sources])) expect(new URL(url).hostname).toBe('ride-classic.com');
  });
});

describe('the driveline', () => {
  it('drives the front axle, ties the rear one by a dog that starts open, and reduces in the hubs', () => {
    expect(line.link).toEqual({ kind: 'dog', primary: 'front', engaged: false, freewheelHubs: false });
    expect(line.rear!.device).toEqual({ kind: 'open', lock: true });
    expect(line.front!.device).toEqual({ kind: 'open' });
    expect([line.front!.hubRatio, line.rear!.hubRatio]).toEqual([HUBS, HUBS]);
    expect(ad.centre.partTime).toEqual({ engaged: false });
  });

  it('comes to 20.3 overall in first and to 38.4 in the creeper', () => {
    expect(overallRatio(ad, '1')).toBeCloseTo(3.8 * 4.125 * HUBS, 1);
    expect(overallRatio(ad, 'L')).toBeCloseTo(7.2 * 4.125 * HUBS, 9);
    expect(overallRatio(ad, 'L')).toBeCloseTo(38.4, 1);
    // The creeper stands apart from the gears a run shifts through.
    expect(ad.gears.map((g) => g.name)).toEqual(['1', '2', '3', '4']);
    expect(ad.crawler?.name).toBe('L');
  });

  it('reaches its top speed in fourth just under the engine\'s peak', () => {
    const best = awdBestWheelForce(ad, MetresPerS(85 / 3.6))!;
    expect(best.gear.name).toBe('4');
    const rpm = ((85 / 3.6 / ad.radius[FL]!) * overallRatio(ad, '4') * 30) / Math.PI;
    expect(rpm).toBeGreaterThan(3700);
    expect(rpm).toBeLessThan(4200);
  });

  it('runs through its four gears on the front axle alone', () => {
    const run = awdDynamicRun(ad, { maxS: Seconds(40) });
    expect(run.zeroTo100S).toBeNull();
    expect(run.gear).toBe('4');
    expect(run.endKmh).toBeGreaterThan(75);
    expect(run.endKmh).toBeLessThanOrEqual(85.5);
  }, 60_000);

  it('with the front on ice: the rear axle pulls only when its dog is in', () => {
    const [alone, both] = [false, true].map((dog) => start({ gear: '1', dog, lock: false, ice: [FL, FR] }));
    expect(Math.abs(shaft(alone!.solver, REAR_SHAFT))).toBeLessThan(5);
    expect(shaft(both!.solver, REAR_SHAFT)).toBeGreaterThan(3 * shaft(both!.solver, FRONT_SHAFT));
    expect(speedOf(both!)).toBeGreaterThan(2 * speedOf(alone!));
  });

  it('with one rear wheel on ice too: the open differential spins it, the lock takes the torque to the dry one', () => {
    const ice = [FL, FR, RL];
    const [open, locked] = [false, true].map((lock) => start({ gear: '1', dog: true, lock, ice }));
    const sides = (v: VehicleStep) => [speed(v.solver, REAR + SIDE_LEFT), speed(v.solver, REAR + SIDE_RIGHT)] as const;
    const [ol, or] = sides(open!);
    expect(ol).toBeGreaterThan(2 * or);
    const [ll, lr] = sides(locked!);
    expect(Math.abs(ll - lr)).toBeLessThan(1e-6);
    const torque = (v: VehicleStep) => REAR_HALFSHAFTS.map((id) => shaft(v.solver, id));
    expect(torque(locked!)[1]!).toBeGreaterThan(3 * torque(locked!)[0]!);
    expect(speedOf(locked!)).toBeGreaterThan(1.5 * speedOf(open!));
  });

  it('a creeper start crawls at the engine speed over 38.4', () => {
    const veh = start({ gear: 'L', dog: true, lock: false, ice: [], seconds: 4 });
    const v = (((2500 * Math.PI) / 30) * ad.radius[FL]!) / overallRatio(ad, 'L');
    expect(Math.abs(speedOf(veh) / v - 1)).toBeLessThan(0.03);
  });

  it('the hubs leave the halfshafts the torque of a wheel over 1.294', () => {
    const plain = twoAxleDrive({ car, driveline: { ...line, front: { ...line.front!, hubRatio: null }, rear: { ...line.rear!, hubRatio: null } }, gearbox: record, map: ad.map });
    // The same engine torque and gears without the hubs: the wheel's share of the ratio is gone, the halfshaft's is not.
    expect(overallRatio(ad, '1') / overallRatio(plain, '1')).toBeCloseTo(HUBS, 12);
    const veh = start({ gear: '1', dog: false, lock: false, ice: [], seconds: 0.6 });
    const caseNm = shaft(veh.solver, FRONT_SHAFT) * 4.125 * ad.front.efficiency;
    const wheels = FRONT_HALFSHAFTS.reduce((sum, id) => sum + shaft(veh.solver, id), 0);
    // The springs at the wheels carry the wheels' torque (final-drive.ts), the case that over the hub ratio.
    expect(Math.abs(wheels / caseNm / HUBS - 1)).toBeLessThan(0.05);
  });

  it('the lock is an element only of an axle that has one', () => {
    const ids = ad.core.elements.ids.filter((id) => id.endsWith(DIFF_LOCK));
    expect(ids).toEqual([REAR + DIFF_LOCK]);
    const plain = twoAxleDrive({ car, driveline: { ...line, rear: { ...line.rear!, device: { kind: 'open' } } }, gearbox: record, map: ad.map });
    expect(plain.core.elements.ids.filter((id) => id.endsWith(DIFF_LOCK))).toEqual([]);
    // Asking an axle without one changes nothing.
    const veh = awdVehicle(ad);
    const before = Array.from(veh.solver.command);
    setDiffLock(veh.solver, 'front', true);
    expect(Array.from(veh.solver.command)).toEqual(before);
  });
});
