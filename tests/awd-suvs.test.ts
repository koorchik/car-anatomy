// The Audi Q5 of both generations and the Porsche Macan 2.0 (stage W3): three SUVs with the engine lengthwise ahead of a
// seven-speed dual-clutch box and three ways to join the axles behind it. Their records are held to what the makers
// publish, their boxes to the published ratios, each drive to what its layout must do, and the runs to the makers' times.
import { describe, expect, it } from 'vitest';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, LAYOUT_CARS } from '../src/data/drive-layouts.ts';
import { fourWheelDrive } from '../src/data/driveline-drive.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { hasK2Car, k2RunOf } from '../src/data/k2-car.ts';
import { isStandIn, k2ChassisDesign } from '../src/data/k2-chassis.ts';
import { newK2Moment, sampleK2 } from '../src/drive-layout/k2-record.ts';
import { laneDriveline } from '../src/drive-layout/k2-lanes.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { awdVehicle, CENTRE_CASE, CENTRE_FRONT, CENTRE_REAR, COUPLING, couplingIds, FRONT_SHAFT, REAR, REAR_SHAFT, setDecoupler, type AwdDrive } from '../src/drivetrain/awd.ts';
import { gearboxSpec, type GearboxRecord } from '../src/drivetrain/catalogue.ts';
import { CouplingControl, DECOUPLE_ESTIMATE, LET_GO_ESTIMATE } from '../src/drivetrain/control/coupling.ts';
import { CRANK, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { DIFF_CASE, PINION, PROP_FRONT } from '../src/drivetrain/final-drive.ts';
import { drivelineDrive } from '../src/drivetrain/driveline.ts';
import { dctFinalRatio, dctRatios, dctReverseRatio, type DctDesc } from '../src/drivetrain/layouts/dct.ts';
import { DrivetrainSolver } from '../src/drivetrain/solver.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { dctFrame } from '../src/drivetrain/layouts/dct.ts';
import { createLoad } from '../src/engine/loads.ts';
import { siteZeroTo100 } from '../src/data/site-time.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { drivingMassKg, tyreRadiiM } from '../src/vehicle/car.ts';
import type { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';
import { linksIn } from './source-links-in.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const Q5_8R = 'audi-q5-8r';
const Q5_FY = 'audi-q5-fy';
const MACAN = 'porsche-macan-95b';
const IDS = [Q5_8R, Q5_FY, MACAN] as const;

const lineOf = (id: BodyCarId) => drivelineById(id)!;
const boxOf = (id: BodyCarId): GearboxRecord => gearboxById((lineOf(id).power as { gearbox: string }).gearbox)!;
const descOf = (id: BodyCarId): DctDesc => {
  const { layout } = boxOf(id);
  if (layout.kind !== 'dct') throw new Error('a dual-clutch box');
  return layout.desc;
};

describe('the gearboxes', () => {
  it.each(IDS)('%s: seven speeds and reverse on one output shaft, within 1 % of the published ratios', (id) => {
    const desc = descOf(id);
    const { published, verifyNote, unverified } = boxOf(id);
    expect(desc.outputs).toHaveLength(1);
    const ratios = dctRatios(desc);
    expect(ratios).toHaveLength(7);
    published.ratios.forEach((r, i) => expect(Math.abs(ratios[i]! / r! - 1), `gear ${i + 1}`).toBeLessThan(0.004));
    expect(Math.abs(dctReverseRatio(desc) / published.reverse! - 1)).toBeLessThan(0.002);
    // Porsche prints two decimals, and its box rounds to every one of theirs. The 0B5 has Audi's own teeth, which must
    // give the three decimals Audi prints beside them.
    if (id === MACAN) expect(ratios.map((r) => r.toFixed(2)), id).toEqual(published.ratios.map((r) => r!.toFixed(2)));
    if (id === Q5_8R) published.ratios.forEach((r, i) => expect(Math.abs(ratios[i]! - r!), `gear ${i + 1}`).toBeLessThan(0.000501));
    // No module of theirs is read from a document.
    expect(unverified).toContain('layout.desc.speeds[0].module');
    expect(verifyNote).toMatch(/реконструкц/i);
  });

  it.each(IDS)('%s: the drive leaves behind the box, ahead of a bevel pair as good as the front axle’s final drive', (id) => {
    const spec = gearboxSpec(boxOf(id));
    expect(spec.finalDrive).toMatchObject({ kind: 'bevel', shaft: 'output-1', side: -1 });
    const { front, driveline } = lineOf(id);
    const off = (ratio: number) => Math.abs(ratio / front!.finalDrive.ratio - 1);
    if (id === Q5_8R) {
      // A spur pair at the unit behind the box, 35:31, drives the side shaft, and the box has the bevel pair, 33:8.
      const [unit, side] = (driveline.frontShaft as { teeth: [number, number] }).teeth;
      expect([unit, side]).toEqual([31, 35]);
      expect(front!.finalDrive.ratio).toBeCloseTo((side / unit) * dctFinalRatio(descOf(id), 0), 3);
    } else expect(off(dctFinalRatio(descOf(id), 0))).toBeLessThan(0.002);
    expect(driveline.frontShaft).toBeDefined();
    const first = buildGearbox(spec).states.find((s) => s.name === '1')!;
    expect(first.ratio).toBeGreaterThan(0);
  });
});

describe('the records', () => {
  it('weigh as the makers do, without a driver', () => {
    expect(IDS.map((id) => drivingMassKg(carById(id)!))).toEqual([1815, 1835, 1920]);
    // The first Q5's is its owner's manual's 1815 kg, which holds the driver's 75.
    expect(IDS.map((id) => carById(id)!.unverified.includes('massKg'))).toEqual([false, false, false]);
  });

  it('have the engines’ published figures: one size and power for the newer Q5 and the Macan, and different torque', () => {
    expect(IDS.map((id) => engineFacts(carById(id)!.engine)!.torqueNm)).toEqual([350, 370, 400]);
    expect(engineFacts(carById(Q5_FY)!.engine)!.powerHp).toBe(engineFacts(carById(MACAN)!.engine)!.powerHp);
  });

  it.each(IDS)('%s names only real fields as unverified, in both records', (id) => {
    for (const record of [carById(id)!, lineOf(id)]) {
      expect(new Set(record.unverified).size).toBe(record.unverified.length);
      for (const path of record.unverified) {
        const value = path.split('.').reduce<unknown>((v, key) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined), record);
        expect(value, path).not.toBeUndefined();
      }
      for (const url of linksIn(record.sources)) expect(url).toMatch(/^https:\/\//);
    }
  });

  it('what no maker publishes stays marked', () => {
    for (const id of [Q5_FY, MACAN] as const) expect(lineOf(id).unverified).toEqual(expect.arrayContaining(['link.coupling.lagS', 'driveline.frontShaft']));
    expect(lineOf(MACAN).unverified).toEqual(expect.arrayContaining(['front.finalDrive', 'link.coupling.maxNm']));
    // Audi's service programme gives the Q5's: "VTK080 = Coupling with 800 Nm coupling torque".
    expect(lineOf(Q5_FY).link).toMatchObject({ coupling: { maxNm: 800 } });
    expect(lineOf(Q5_FY).unverified).not.toContain('link.coupling.maxNm');
    // The EPA's row is there, but it is the American car's with another gearbox.
    expect(carById(Q5_8R)!.unverified).toEqual(expect.arrayContaining(['roadLoad.a', 'roadLoad.b', 'roadLoad.c', 'body.frontShare', 'dimensions.profile']));
  });

  it('the Macan stands on its 20-inch set, was measured on the 19-inch one, and has both of Porsche’s times', () => {
    const { tyre, published } = carById(MACAN)!;
    expect(tyre).toMatchObject({ size: '265/45 R20', sizeRear: '295/40 R20', measuredOn: { size: '235/55 R19', sizeRear: '255/50 R19' } });
    expect(published).toMatchObject({ zeroTo100S: 6.4, quicker: { mode: 'Sport Plus', zeroTo100S: 6.2 } });
    const r = (size: string) => rollingRadiusM(parseTyreSize(size));
    expect(Math.abs(r(tyre.size) / r(tyre.measuredOn!.size) - 1)).toBeLessThan(0.01);
    expect(Math.abs(r(tyre.sizeRear!) / r(tyre.measuredOn!.sizeRear!) - 1)).toBeLessThan(0.01);
  });

  it('the Macan’s two axles turn their shafts alike on its tyres, on either set', () => {
    const { front, rear } = lineOf(MACAN);
    const { front: f, rear: r } = tyreRadiiM(carById(MACAN)!);
    const geared = front!.finalDrive.ratio / rear!.finalDrive.ratio;
    expect(Math.abs((geared * r) / f - 1)).toBeLessThan(0.0005);
    const { measuredOn } = carById(MACAN)!.tyre;
    const on19 = rollingRadiusM(parseTyreSize(measuredOn!.size)) / rollingRadiusM(parseTyreSize(measuredOn!.sizeRear!));
    expect(Math.abs(geared / on19 - 1)).toBeLessThan(0.002);
  });

  it('the side shafts beside the box run at 7.2° to it', () => {
    for (const id of [Q5_8R, MACAN] as const) {
      const way = lineOf(id).driveline.frontShaft;
      if (!way || way === 'inside') throw new Error('a shaft beside the box');
      const [a, b] = way.points;
      expect((Math.atan(Math.hypot(b![1] - a![1], b![2] - a![2]) / (b![0] - a![0])) * 180) / Math.PI, id).toBeCloseTo(7.2, 1);
    }
    expect(lineOf(Q5_FY).driveline.frontShaft).toBe('inside');
  });

  it('the unit between the axles stands behind the back wall of the drawn gearbox, and the shafts are as long as their ways', () => {
    for (const id of IDS) {
      const { front, rear, driveline } = lineOf(id);
      const box = dctFrame(gearboxSpec(boxOf(id)));
      const points = driveline.propshaft!.points;
      // From the front axle, whose crown wheel is in the case, back to its wall; the unit's housing starts 0.13 m ahead of its middle.
      const wall = driveline.diffOutputs.front![0] - (box.back - box.diff.centre[2]) / 1000;
      expect(points[0]![0], id).toBeLessThan(wall - 0.13);
      const way = (p: ReadonlyArray<readonly number[]>): number => p.slice(1).reduce((sum, q, k) => sum + Math.hypot(...q.map((v, i) => v - p[k]![i]!)), 0);
      expect(rear!.shaft!.lengthM, id).toBeCloseTo(way(points), 2);
      const forward = driveline.frontShaft;
      if (forward && forward !== 'inside') expect(front!.shaft!.lengthM, id).toBeCloseTo(way(forward.points), 2);
    }
  });

  it('the centre of mass: from NHTSA’s factor for the Q5s, the class’s for the Macan', () => {
    expect(IDS.map((id) => cgHeightOf(carById(id)!).method)).toEqual(['ssf', 'ssf', 'class']);
    expect(IDS.map((id) => LAYOUT_CARS[id]!.compared)).toEqual([false, false, false]);
    for (const id of IDS) {
      const design = k2ChassisDesign(id)!;
      expect(isStandIn(id)).toBe(true);
      expect(design.layoutF).toBe('multilink');
      expect(design.layoutR).toBe(id === Q5_FY ? 'multilink' : 'double-wishbone');
    }
  });
});

const H = 1 / 3000;
const at = (s: DrivetrainSolver, id: string): number => s.memberSpeed(memberIndex(s.core, id));

/** The drivetrain in third gear with the wheels turned at set speeds, rad/s, and the crank's torque: each shaft's mean torque over the last second, N·m. */
function bench(id: BodyCarId, crankNm: number, front: number, rear: number) {
  const ad = fourWheelDrive(id)!;
  const s = new DrivetrainSolver(ad.core);
  s.command[elementIndex(s.core, ad.gears[2]!.element)] = 600;
  s.command[elementIndex(s.core, ad.gears[2]!.clutch)] = 1;
  const mean = { front: 0, rear: 0 };
  let n = 0;
  while (s.time < 6) {
    const up = Math.min(1, s.time / 0.3);
    s.anchorSpeed[FL] = s.anchorSpeed[FR] = front * up;
    s.anchorSpeed[RL] = s.anchorSpeed[RR] = rear * up;
    s.memberTorque[memberIndex(s.core, CRANK)] = crankNm * Math.min(1, Math.max(0, s.time / 0.3 - 1));
    s.step(Seconds(H));
    for (let k = 0; k < 4; k++) s.anchorAngle[k]! += H * s.anchorSpeed[k]!;
    if (s.time < 5) continue;
    n++;
    mean.front += s.springApplied[s.core.springs.ids.indexOf(FRONT_SHAFT)]!;
    mean.rear += s.springApplied[s.core.springs.ids.indexOf(REAR_SHAFT)]!;
  }
  return { s, front: mean.front / n, rear: mean.rear / n };
}

/**
 * The whole car in fifth gear, held at 70 km/h with the pedal barely down, or from there under `crankNm` of torque: each
 * shaft's mean torque over the last second, N·m.
 */
function cruise(ad: AwdDrive, pedal: number, crankNm: number | null = null) {
  const veh = awdVehicle(ad);
  const s = veh.solver;
  const ch = veh.chassis as LongitudinalChassis;
  const gear = ad.gears[4]!;
  const { device } = ad.centre;
  const control = device.kind === 'coupling' ? new CouplingControl(s, device, couplingIds(ad)) : null;
  s.command[elementIndex(s.core, gear.element)] = 600;
  s.command[elementIndex(s.core, gear.clutch)] = 1;
  setDecoupler(s, ad, true);
  const mean = { front: 0, rear: 0 };
  let n = 0;
  // The coupling lets go a second after the car has gathered speed, and the propshaft takes some four more to come to rest.
  const crank = memberIndex(s.core, CRANK);
  const target = (70 / 3.6 / ad.radius[0]!) * gear.ratio * ad.front.ratio;
  while (veh.time < 13) {
    if (veh.time < 5 || crankNm === null) s.drive[crank] = target * Math.min(1, veh.time / 4);
    else {
      s.drive[crank] = Number.NaN;
      s.memberTorque[crank] = crankNm;
    }
    control?.step(s, Seconds(H), veh.time < 5 ? 0 : pedal, 0, ch.v);
    veh.step(H);
    if (veh.time < 12) continue;
    n++;
    mean.front += s.springApplied[s.core.springs.ids.indexOf(FRONT_SHAFT)]!;
    mean.rear += s.springApplied[s.core.springs.ids.indexOf(REAR_SHAFT)]!;
  }
  return { s, control, front: mean.front / n, rear: mean.rear / n, v: ch.v };
}

describe('at a low steady load', () => {
  it('the first Q5’s gears split 40 : 60, and its lock moves that to 15 or 65 % in front, whichever axle runs away', () => {
    // The front share of the torque with an axle running ahead of the other; at one speed the lock holds the shafts together,
    // as in the car, and the tyres share the torque between these two.
    const share = (front: number, rear: number): number => {
      const b = bench(Q5_8R, 60, front, rear);
      expect(at(b.s, CENTRE_CASE)).toBeCloseTo(0.4 * at(b.s, CENTRE_FRONT) + 0.6 * at(b.s, CENTRE_REAR), 6);
      return b.front / (b.front + b.rear);
    };
    const [frontSlips, rearSlips] = [share(50, 45), share(45, 50)];
    expect(frontSlips).toBeCloseTo(0.15, 2);
    expect(rearSlips).toBeCloseTo(0.65, 2);
    expect((frontSlips + rearSlips) / 2).toBeCloseTo(0.4, 2);
    const own = lineOf(Q5_8R);
    const free = drivelineDrive({
      car: carById(Q5_8R)!, gearbox: boxOf(Q5_8R), map: fourWheelDrive(Q5_8R)!.map,
      driveline: { ...own, link: { kind: 'centre', centre: { device: { kind: 'open' }, frontShare: (own.link as { centre: { frontShare: number } }).centre.frontShare, lock: false } } },
    });
    // The lock aside, the car at a steady speed on the road shares its torque as the gears have it.
    const c = cruise(free as AwdDrive, 0.1);
    expect(c.front).toBeGreaterThan(5);
    expect(c.front / (c.front + c.rear)).toBeCloseTo(0.4, 2);
  }, 60_000);

  it('the newer Q5 sends nothing to the rear, and its propshaft and crown wheel stand', () => {
    const c = cruise(fourWheelDrive(Q5_FY)!, 0.1);
    expect(c.v * 3.6).toBeCloseTo(70, -1);
    expect(c.control!.phase).toBe('apart');
    expect(Math.abs(c.rear)).toBeLessThan(0.01);
    expect(c.front).toBeGreaterThan(20);
    for (const id of [PINION, DIFF_CASE, PROP_FRONT] as const) expect(Math.abs(at(c.s, REAR + id)), id).toBeLessThan(1e-6);
    // The halfshaft that is cut is the right one.
    expect(lineOf(Q5_FY).link).toMatchObject({ primary: 'front', place: 'gearbox', decoupler: 'right' });
  }, 60_000);

  it('the Macan sends nothing to the front, whose shafts turn all the same', () => {
    const c = cruise(fourWheelDrive(MACAN)!, 0.1);
    expect(c.v * 3.6).toBeCloseTo(70, -1);
    expect(c.control!.lettingGo).toBe(true);
    expect(c.s.command[elementIndex(c.s.core, COUPLING)]).toBe(0);
    expect(Math.abs(c.front)).toBeLessThan(0.5);
    expect(c.rear).toBeGreaterThan(20);
    expect(Math.abs(at(c.s, CENTRE_FRONT) / at(c.s, CENTRE_REAR) - 1)).toBeLessThan(0.01);
  }, 60_000);

  it('more of the pedal brings the other axle in, on both alike', () => {
    for (const id of [Q5_FY, MACAN] as const) {
      const c = cruise(fourWheelDrive(id)!, 0.6, 200);
      const [own, other] = id === MACAN ? [c.rear, c.front] : [c.front, c.rear];
      expect(other, id).toBeGreaterThan(0.25 * own);
      expect(c.control!.capacity, id).toBeGreaterThan(200);
    }
    // One estimate of when, so the axle that is always driven is the difference and not our guess.
    const { syncNm: _, ...thresholds } = DECOUPLE_ESTIMATE;
    expect(LET_GO_ESTIMATE).toEqual(thresholds);
  }, 60_000);
});

describe('the coupling that lets go without a dog', () => {
  const ad = fourWheelDrive(MACAN)!;
  const { device } = ad.centre;
  if (device.kind !== 'coupling') throw new Error('a coupling');

  it('comes back through a snapshot in the middle of its wait', () => {
    const s = new DrivetrainSolver(ad.core);
    const [a, b] = [0, 1].map(() => new CouplingControl(s, device, couplingIds(ad)));
    for (let k = 0; k < 0.9 / H; k++) a!.step(s, Seconds(H), 0.1);
    expect(a!.lettingGo).toBe(false);
    setState(b!, stateOf(a!));
    for (let k = 0; k < 0.2 / H; k++) for (const c of [a!, b!]) c.step(s, Seconds(H), 0.1);
    expect(b!.lettingGo).toBe(true);
    expect(b!.capacity).toBe(a!.capacity);
    b!.step(s, Seconds(H), 0.5);
    expect(b!.lettingGo).toBe(false);
    expect(b!.capacity).toBeGreaterThan(0);
  });

  it('is not told as an axle that can be cut off: only the newer Q5 reports that', () => {
    const says = IDS.map((id) => 'apart' in (createLoad(vehicleLoadSpec(fourWheelDrive(id)!)) as VehicleLoad).frame().driveline!);
    expect(says).toEqual([false, true, false]);
  });

  it('refuses a rule beside a cut halfshaft and thresholds that say nothing', () => {
    const s = new DrivetrainSolver(ad.core);
    const make = (more: object) => () => new CouplingControl(s, { ...device, ...more }, couplingIds(ad));
    for (const bad of [{ throttle: 1 }, { slip: 0 }, { holdS: 0 }]) expect(make({ letGo: { ...LET_GO_ESTIMATE, ...bad } })).toThrow(/rule to let go/);
    const q5 = fourWheelDrive(Q5_FY)!;
    const cut = q5.centre.device;
    if (cut.kind !== 'coupling') throw new Error('a coupling');
    expect(() => new CouplingControl(new DrivetrainSolver(q5.core), { ...cut, letGo: LET_GO_ESTIMATE }, couplingIds(q5))).toThrow(/whole halfshafts/);
  });
});

describe('the runs', () => {
  it.each(IDS)('%s reaches 100 km/h within +5 and −15 % of the maker’s time, and that is the site’s figure', (id) => {
    const { zeroTo100S } = carById(id)!.published;
    const t = awdDynamicRun(fourWheelDrive(id)!).zeroTo100S!;
    // All three come 6-10 % early. The protocol starts at the revs of the peak torque and gives all the tyres take within 0.3 s;
    // the makers do not say how they start these cars, and auto motor und sport timed the Macan at 6.0 s. The first
    // Q5's mass is a guess on the light side besides: the heavier figure for it, 1865 kg, makes 7.0 s of its 6.6.
    expect(t / zeroTo100S!).toBeGreaterThan(0.85);
    expect(t / zeroTo100S!).toBeLessThan(1.05);
    expect(siteZeroTo100(id)).toBeCloseTo(t, 6);
  }, 60_000);

  it.each(IDS)('%s settles within ±7 % of the published top speed', (id) => {
    const { vmaxKmh, vmaxLimited } = carById(id)!.published;
    const run = awdDynamicRun(fourWheelDrive(id)!, { maxS: Seconds(120), sampleS: Seconds(1), ...(vmaxLimited ? { limitKmh: vmaxKmh } : {}) });
    expect(Math.abs(run.driftKmh)).toBeLessThan(0.5);
    expect(Math.abs(run.endKmh / vmaxKmh - 1)).toBeLessThan(0.07);
    // The swaps keep the torque on: past the launch the car never stops gaining before 100 km/h.
    const upTo100 = run.speeds.filter((v) => v < 100 / 3.6);
    for (let i = 2; i < upTo100.length; i++) expect(upTo100[i]!).toBeGreaterThan(upTo100[i - 1]! + 0.5);
  }, 180_000);

  it.each(IDS)('%s runs the launch and the circle on its whole chassis, and starts there as in its own run', (id) => {
    expect(hasK2Car(id)).toBe(true);
    const figures = { cgHeightM: cgHeightOf(carById(id)!).m };
    const launch = k2RunOf({ car: id, lane: 'own', surfaceMu: [1, 1, 1, 1], figures }).finish();
    expect(launch.overturned).toBe(false);
    // One protocol on two chassis (the drivetrains section's K2 against awd-runs.ts), as the WRX STI holds it.
    expect(Math.abs(launch.to100KmhS! / siteZeroTo100(id)! - 1)).toBeLessThan(0.03);
    const circle = k2RunOf({ car: id, lane: 'own', surfaceMu: [1, 1, 1, 1], figures, run: { kind: 'circle' } }).finish();
    expect([circle.steady, circle.spun, circle.overturned]).toEqual([true, false, false]);
    const m = sampleK2(circle, Seconds(0.5), newK2Moment());
    expect(m.v * 3.6).toBeCloseTo(50, 0);
    // On the steady circle each coupling car drives one axle, the first Q5 both.
    if (id === Q5_FY) expect(Math.abs(m.shaftRearNm)).toBeLessThan(0.5);
    else if (id === MACAN) expect(Math.abs(m.shaftFrontNm)).toBeLessThan(0.5);
    else expect(Math.min(m.shaftFrontNm, m.shaftRearNm)).toBeGreaterThan(10);
  }, 120_000);

  it('any lane can be put under them', () => {
    for (const id of IDS) {
      const car = carById(id)!;
      const gearbox = boxOf(id);
      const map = catalogueTorqueMap(engineById(car.engine)!);
      const own = lineOf(id);
      const before = JSON.stringify(own);
      for (const lane of ['fwd', 'rwd', 'split', 'ideal'] as const) {
        const driveline = laneDriveline(own, lane, { car, box: gearboxSpec(gearbox) });
        const d = drivelineDrive({ car, driveline, gearbox, map });
        expect(d.gears, `${id} ${lane}`).toHaveLength(7);
        expect(d.car.drive).toBe(lane === 'fwd' || lane === 'rwd' ? lane : 'awd');
        // The way forward belongs to a car that drives both axles.
        if (d.car.drive !== 'awd') expect(driveline.driveline).not.toHaveProperty('frontShaft');
      }
      expect(JSON.stringify(own)).toBe(before);
    }
  });
});
