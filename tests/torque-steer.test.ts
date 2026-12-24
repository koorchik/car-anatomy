// The torque-steer scene (stage V8a): Honda's equations (Ikeda and Toyoshima, Honda R&D Technical Review, April 2019) over the
// Civic's own recorded launch. What is held: the closed forms and the signs of the paper, that the peak sits where T·dT/dt
// peaks, and that every control of the panel moves the rack force.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { k2RunOf } from '../src/data/k2-car.ts';
import { steerAxleOf } from '../src/data/torque-steer-car.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { AXLE_DEVICES, editDriveline, SETUP_RANGES, setupBias, setupCoastBias, type DrivelineSetup } from '../src/drive-layout/edit-driveline.ts';
import { stockOf } from '../src/drive-layout/flow-rig.ts';
import { K2_STRIDE, newK2Moment, sampleK2, wheelChannel, type K2Record } from '../src/drive-layout/k2-record.ts';
import { newOverlayFrame, PeakSlip } from '../src/drive-layout/overlay-frame.ts';
import {
  editSteer, evenDiameterMm, FULL_BIAS_RAD_S, isStockSteer, newSteerMoment, oneGear, outerHeight, sampleSteer, shaftsOf, STEER_LAUNCH, STEER_RANGES, steerAt, steerBias, steerRun, stockSteer,
  torqueDifference, type SteerAxle, type SteerNumber, type SteerSetup,
} from '../src/drive-layout/torque-steer.ts';
import { steerFrame, steerOverlay } from '../src/drive-layout/torque-steer-replay.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { HELICAL_TBR_ESTIMATE } from '../src/drivetrain/final-drive.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { planDriveline } from '../src/scene/driveline/plan.ts';
import { drivelineKey } from '../src/scene/driveline/plan-key.ts';
import { RACK_SCALE, SteerOverlay } from '../src/scene/driveline/steer-overlay.ts';
import { Metres, Millimetres, NewtonMetres, Seconds } from '../src/shared/units.ts';
import { axisStep } from '../src/ui/drivetrains/layout/time-chart.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';

const records = drivelineRecords('civic-type-r-fk8');
const pageStock = stockOf(records, Metres(cgHeightOf(records.car).m));
const HELICAL = steerBias(HELICAL_TBR_ESTIMATE, HELICAL_TBR_ESTIMATE, NewtonMetres(0));
const OPEN = steerBias(1, 1, NewtonMetres(0));
const LOCKED = steerBias(Infinity, Infinity, NewtonMetres(0));

let axle: SteerAxle;
let stock: SteerSetup;
let record: K2Record;
beforeAll(() => {
  axle = steerAxleOf(records);
  stock = stockSteer(axle);
  record = k2RunOf({ car: 'civic-type-r-fk8', lane: 'own', figures: { cgHeightM: pageStock.cgHeightM, frontShare: pageStock.frontShare }, surfaceMu: [1, 1, 1, 1], run: STEER_LAUNCH }).finish();
}, 60_000);

const at = (setup: SteerSetup, bias = HELICAL) => steerRun(record, axle, setup, bias);
const peakOf = (setup: SteerSetup, bias = HELICAL): number => {
  const run = at(setup, bias);
  return run.rackN[run.peak]!;
};
const level: [number, number] = [0, 0];

describe('the front axle of the Civic', () => {
  it('takes its figures from the site’s records', () => {
    expect(axle.wheelRadiusM).toBeCloseTo(0.318, 3);
    // Honda's patent gives 30–40 mm for the dual-axis strut; the suspension section's estimate is inside it.
    expect(axle.kingpinOffsetM).toBeGreaterThan(0.03);
    expect(axle.kingpinOffsetM).toBeLessThan(0.04);
    expect(axle.halfshaft).toEqual(records.driveline.front!.halfshaft);
    const inner = records.driveline.driveline.diffOutputs.front!;
    expect(axle.outerY - axle.halfshaft.lengthM).toBeCloseTo(inner[1], 9);
    // An engine across the car has its differential left of the middle: the right output too.
    expect(axle.rightOutputY).toBeGreaterThan(0);
    expect(axle.rightOutputY).toBeLessThan(inner[1]);
  });

  it('moves the outer joint with the wheel', () => {
    // A millimetre lower than the wheel's centre: the joint sits inboard on an axis that leans with the static camber.
    expect(Math.abs(outerHeight(axle, Metres(0)) - axle.wheelRadiusM)).toBeLessThan(0.002);
    for (const q of [-0.06, -0.02, 0.013, 0.045]) expect(outerHeight(axle, Metres(q)) - outerHeight(axle, Metres(0))).toBeCloseTo(q, 2);
    expect(outerHeight(axle, Metres(1))).toBe(axle.outerZ.z.at(-1));
  });
});

describe('the rack force', () => {
  /** Two sides alike in everything. */
  const even = (setup: SteerSetup): SteerSetup => ({ ...setup, leftDiameterMm: evenDiameterMm(axle, setup) });

  it('is nothing with equal halfshafts and no offset, and with equal halfshafts at any offset', () => {
    const run = at({ ...even(stock), kingpinOffsetMm: Millimetres(0) });
    expect(Math.max(...run.rackN.map(Math.abs))).toBeLessThan(1);
    expect(Math.abs(peakOf({ ...even(stock), kingpinOffsetMm: Millimetres(80) }))).toBeLessThan(1);
    // Neither side is nothing by itself: the two cancel.
    const m = sampleSteer(at(even(stock)), Seconds(0.5), newSteerMoment());
    expect(Math.abs(m.pullNm[0])).toBeGreaterThan(100);
  });

  it('follows the paper’s equations at one moment', () => {
    const shafts = shaftsOf(axle, { ...stock, intermediate: false });
    const m = steerAt(axle, shafts, HELICAL, Metres(0.05), NewtonMetres(2000), 6000, [-0.02, -0.02], newSteerMoment());
    const [kl, kr] = shafts.stiffness;
    const wind = 3000 * (1 / kl - 1 / kr);
    const tbr = 1 + ((HELICAL_TBR_ESTIMATE - 1) * Math.abs(wind)) / FULL_BIAS_RAD_S;
    expect(m.windRadS).toBeCloseTo(wind, 12);
    expect(m.nm[0] - m.nm[1]).toBeCloseTo((2000 * (tbr - 1)) / (tbr + 1), 6);
    expect(m.nm[0] + m.nm[1]).toBeCloseTo(2000, 9);
    expect(m.bias).toBeCloseTo(tbr, 9);
    expect(Math.abs(m.jointNm[0])).toBeCloseTo(m.nm[0] * Math.sin(m.bend[0]) * axle.axisCos, 9);
    expect(Math.abs(m.pullNm[1])).toBeCloseTo(((m.nm[1] * Math.cos(m.bend[1])) / axle.wheelRadiusM) * 0.05 * axle.axisCos, 9);
    expect(m.rackN).toBeCloseTo(((m.jointNm[0] + m.jointNm[1] + m.pullNm[0] + m.pullNm[1]) * axle.steerPerRackM) / axle.axisCos, 6);
  });

  it('has the paper’s signs: the stiffer side takes more while the torque rises, and the wheels turn away from it', () => {
    const shafts = shaftsOf(axle, { ...stock, intermediate: false });
    expect(shafts.stiffness[0]).toBeGreaterThan(shafts.stiffness[1]);
    const rising = steerAt(axle, shafts, HELICAL, Metres(0.05), NewtonMetres(2000), 6000, level, newSteerMoment());
    expect(rising.nm[0]).toBeGreaterThan(rising.nm[1]);
    // A stiffer left halfshaft pulls to the right, which is negative.
    expect(rising.pullN).toBeLessThan(0);
    const falling = steerAt(axle, shafts, HELICAL, Metres(0.05), NewtonMetres(2000), -6000, level, newSteerMoment());
    expect(falling.pullN).toBeGreaterThan(0);
    // The mirror image of it on the other side.
    const other = steerAt(axle, { ...shafts, stiffness: [shafts.stiffness[1], shafts.stiffness[0]] }, HELICAL, Metres(0.05), NewtonMetres(2000), 6000, level, newSteerMoment());
    expect(other.pullN).toBeCloseTo(-rising.pullN, 0);
  });

  it('has the joint’s part turn the wheels away from the side with the larger angle, with even torques', () => {
    const m = steerAt(axle, shaftsOf(axle, { ...stock, intermediate: false }), OPEN, Metres(0.05), NewtonMetres(2000), 6000, [-0.03, -0.03], newSteerMoment());
    expect(m.nm[0]).toBe(m.nm[1]);
    expect(m.bend[0]).toBeGreaterThan(m.bend[1]);
    expect(m.jointN).toBeLessThan(0);
    // A lowered body has the wheel's end higher and turns the other way.
    const low = steerAt(axle, shaftsOf(axle, { ...stock, intermediate: false }), OPEN, Metres(0.05), NewtonMetres(2000), 6000, [0.03, 0.03], newSteerMoment());
    expect(low.jointN).toBeGreaterThan(0);
  });

  it('grows with the offset in proportion, as the paper’s Figure 10 has it', () => {
    const pull = (mm: number): number => {
      const run = at({ ...stock, kingpinOffsetMm: Millimetres(mm) });
      return run.pullN[run.riseAt]!;
    };
    expect(pull(60) / pull(30)).toBeCloseTo(2, 6);
    expect(pull(0)).toBeCloseTo(0, 9);
  });
});

describe('the split of the torque', () => {
  it('has an open differential share evenly, and a locked one by the stiffness alone', () => {
    expect(torqueDifference(NewtonMetres(2000), 7000, [10000, 5000], OPEN)).toBeCloseTo(0, 12);
    expect(torqueDifference(NewtonMetres(2000), 0, [10000, 5000], LOCKED)).toBeCloseTo(2000 / 3, 9);
    expect(torqueDifference(NewtonMetres(2000), -7000, [10000, 5000], LOCKED)).toBeCloseTo(2000 / 3, 9);
  });

  it('never goes past what the locked axle would hold', () => {
    for (const slope of [-40000, -3000, 3000, 40000]) for (const pre of [0, 200]) expect(Math.abs(torqueDifference(NewtonMetres(2000), slope, [10000, 9000], steerBias(5, 5, NewtonMetres(pre))))).toBeLessThanOrEqual(2000 / 19 + 1e-9);
  });

  it('repeats the paper’s own car at its peak', () => {
    // Figure 7 at 1.4 s: 1500 N·m, T·dT/dt 28 million. Figure 8: the shafts wind up 2.1 rpm apart, a bias of about 1.4.
    const [total, slope] = [1500, 28e6 / 1500];
    const wind = (2.1 * 2 * Math.PI) / 60;
    // The paper gives no stiffness; shafts this stiff keep the locked axle's limit, which is ours, out of the way.
    const left = 40000;
    const right = 1 / (1 / left + (2 * wind) / slope);
    const varying = torqueDifference(NewtonMetres(total), slope, [left, right], steerBias(2.25, 2.25, NewtonMetres(0)));
    const constant = (total * (2.25 - 1)) / (2.25 + 1);
    const bias = (total + varying) / (total - varying);
    expect(bias).toBeGreaterThan(1.35);
    expect(bias).toBeLessThan(1.47);
    // Figure 9: the part from the uneven torque is some 285 N, and 680 N with a constant bias.
    expect(Math.abs(constant / varying / (680 / 285) - 1)).toBeLessThan(0.1);
  });

  it('takes the coast side’s bias on overrun', () => {
    const plate = steerBias(3, 1, NewtonMetres(0));
    expect(torqueDifference(NewtonMetres(-500), 4000, [10000, 4000], plate)).toBeCloseTo(0, 12);
    expect(torqueDifference(NewtonMetres(500), 4000, [10000, 4000], plate)).toBeGreaterThan(20);
  });
});

describe('the launch', () => {
  it('turns the pull round when the softer halfshaft is the left one, and again as the torque eases off', () => {
    const run = at({ ...stock, intermediate: false, leftDiameterMm: Millimetres(STEER_RANGES.leftDiameterMm.min) });
    expect(run.shafts.stiffness[0]).toBeLessThan(run.shafts.stiffness[1]);
    // Rising, the stiffer right side takes more and turns the wheels to the left.
    expect(run.rightNm[run.riseAt]!).toBeGreaterThan(run.leftNm[run.riseAt]!);
    expect(run.pullN[run.riseAt]!).toBeGreaterThan(200);
    const easing = run.slope.findIndex((v, i) => i > run.riseAt && v < -1000);
    expect(easing).toBeGreaterThan(run.riseAt);
    expect(run.leftNm[easing]!).toBeGreaterThan(run.rightNm[easing]!);
    expect(run.pullN[easing]!).toBeLessThan(0);
  });

  it('stays in first with the clutch slipping, both wheels pulling alike', () => {
    expect(oneGear(record)).toBe(true);
    expect((record.samples - 1) * record.sampleS).toBeGreaterThanOrEqual(STEER_LAUNCH.maxS - 1e-9);
    for (let i = 0; i < record.samples; i++) {
      const row = i * K2_STRIDE;
      expect(Math.abs(record.data[row + wheelChannel('driveNm', 0)]! - record.data[row + wheelChannel('driveNm', 1)]!)).toBeLessThan(5);
    }
  });

  it('ends before the clutch locks, which a car with more weight in front does sooner', () => {
    expect(at(stock).samples).toBeLessThanOrEqual(record.samples);
    // A longer record than the page's: both clutches lock inside it, past the page's 1.5 s.
    const until = (frontShare: number) => {
      const long = k2RunOf({ car: 'civic-type-r-fk8', lane: 'own', figures: { cgHeightM: pageStock.cgHeightM, frontShare }, surfaceMu: [1, 1, 1, 1], run: { ...STEER_LAUNCH, maxS: Seconds(3) } }).finish();
      const run = steerRun(long, axle, { ...stock, intermediate: false }, HELICAL);
      expect(run.samples).toBeLessThan(long.samples);
      return run;
    };
    const asMade = until(pageStock.frontShare);
    const run = until(0.64);
    expect(run.samples).toBeLessThan(asMade.samples);
    // The rise and the settled part both fit before the lock, about a second after the start.
    expect(run.samples * run.sampleS).toBeGreaterThan(0.95);
    // Torque on the settled part changes slowly; the swing of a locking clutch does not.
    const settled = Math.round(0.9 / run.sampleS);
    for (let i = settled; i < run.samples; i++) expect(Math.abs(run.slope[i]!)).toBeLessThan(1000);
    // So close to its tyres' peak the heavy axle swings on them, and one swing may pull a little harder than the rise.
    expect(Math.abs(run.rackN[run.peak]! / run.rackN[run.riseAt]! - 1)).toBeLessThan(0.1);
  }, 60_000);

  it('peaks where T·dT/dt peaks, with the intermediate shaft and without it', () => {
    for (const intermediate of [true, false]) {
      const run = at({ ...stock, intermediate });
      const product = run.totalNm.map((v, i) => v * run.slope[i]!);
      expect(run.riseAt).toBe(product.indexOf(Math.max(...product)));
      expect(Math.abs(run.peak - run.riseAt)).toBeLessThanOrEqual(1);
      expect(run.peak * run.sampleS).toBeGreaterThan(0.1);
      expect(run.peak * run.sampleS).toBeLessThan(0.5);
    }
  });

  it('pulls to the right, a few times harder without the intermediate shaft, in the range of the paper’s car', () => {
    const [with_, without] = [peakOf(stock), peakOf({ ...stock, intermediate: false })];
    // The paper's base car: some 320–350 N; 820 N with a differential of constant bias.
    expect(with_).toBeLessThan(-150);
    expect(with_).toBeGreaterThan(-500);
    expect(without / with_).toBeGreaterThan(2);
    expect(without).toBeGreaterThan(-1500);
  });

  it('has the wheels’ joints alone pull with an open differential, and nothing with equal shafts', () => {
    const run = at({ ...stock, intermediate: false }, OPEN);
    expect(Math.abs(run.pullN[run.peak]!)).toBeLessThan(5);
    expect(run.jointN[run.peak]!).toBeLessThan(-100);
    expect(Math.abs(peakOf(stock, OPEN))).toBeLessThan(5);
  });

  it('reads between two samples what the equations give there', () => {
    const run = at(stock);
    const m = newSteerMoment();
    expect(sampleSteer(run, Seconds(run.peak * run.sampleS), m).rackN).toBeCloseTo(run.rackN[run.peak]!, 6);
    expect(sampleSteer(run, Seconds(99), m).nm[0]).toBeCloseTo(run.leftNm.at(-1)!, 9);
    expect(sampleSteer(run, Seconds(-1), m).nm[0]).toBeCloseTo(run.leftNm[0]!, 9);
  });
});

describe('the panel', () => {
  it('starts from the car as made and comes back to it', () => {
    expect(isStockSteer(stock, stock)).toBe(true);
    const moved = editSteer(stock, { kingpinOffsetMm: Millimetres(60), intermediate: false }, stock);
    expect(isStockSteer(moved, stock)).toBe(false);
    // The slider has whole millimetres, the car 34.3.
    expect(editSteer(moved, { kingpinOffsetMm: Millimetres(34), intermediate: true }, stock)).toEqual(stock);
  });

  it('keeps every figure inside its range and what is no figure as it was', () => {
    for (const key of Object.keys(STEER_RANGES) as SteerNumber[]) {
      const { min, max } = STEER_RANGES[key];
      expect(stock[key]).toBeGreaterThanOrEqual(min);
      expect(stock[key]).toBeLessThanOrEqual(max);
      expect(editSteer(stock, { [key]: 1e9 }, stock)[key]).toBe(max);
      expect(editSteer(stock, { [key]: -1 }, stock)[key]).toBe(min);
      expect(editSteer(stock, { [key]: NaN }, stock)[key]).toBe(stock[key]);
      const once = editSteer(stock, { [key]: 1e9 }, stock);
      expect(editSteer(once, {}, stock)).toEqual(once);
    }
  });

  it('has no dead control: every one moves the peak', () => {
    const base = peakOf(stock);
    expect(Math.abs(peakOf(editSteer(stock, { intermediate: false }, stock)) - base)).toBeGreaterThan(100);
    for (const key of Object.keys(STEER_RANGES) as SteerNumber[]) {
      const [low, high] = [STEER_RANGES[key].min, STEER_RANGES[key].max].map((v) => peakOf(editSteer(stock, { [key]: v }, stock)));
      expect(Math.abs(low! - high!), key).toBeGreaterThan(100);
    }
    const biasOf = (s: DrivelineSetup) => steerBias(setupBias(s), setupCoastBias(s), s.preloadNm);
    const { min, max } = SETUP_RANGES.tbr;
    expect(Math.abs(peakOf(stock, biasOf(editDriveline(pageStock, { tbr: min }, pageStock))) - peakOf(stock, biasOf(editDriveline(pageStock, { tbr: max }, pageStock))))).toBeGreaterThan(100);
    const devices = AXLE_DEVICES.map((device) => peakOf({ ...stock, intermediate: false }, biasOf(editDriveline(pageStock, { device }, pageStock))));
    expect(new Set(devices.map((n) => Math.round(n / 20))).size).toBe(AXLE_DEVICES.length);
  });

  it('reaches from the differential to the wheel whichever shafts there are', () => {
    for (const intermediate of [true, false]) {
      const { spanM, intermediateM, innerY, stiffness } = shaftsOf(axle, { ...stock, intermediate });
      expect(axle.outerY + axle.rightOutputY).toBeCloseTo(spanM[1] + intermediateM, 9);
      expect(innerY[0] + spanM[0]).toBeCloseTo(axle.outerY, 9);
      expect(innerY[1]).toBeCloseTo(intermediate ? -innerY[0] : axle.rightOutputY, 9);
      expect(stiffness[0]).toBeGreaterThan(stiffness[1]);
    }
  });
});

describe('the picture', () => {
  const inputs = () => ({ car: records.car, driveline: records.driveline, engine: buildEngine(engineById(records.car.engine)!), gearbox: gearboxSpec(records.gearbox) });
  const joints = (setup: SteerSetup) => shaftsOf(axle, setup).innerY.map((y) => [axle.innerX, y, axle.innerZ] as const) as unknown as [readonly [number, number, number], readonly [number, number, number]];

  it('plans the axle on the scene’s own inner joints, and the car’s own on the record’s', () => {
    const made = planDriveline(inputs());
    expect(made.front.drive!.inner.map((p) => p[1])).toEqual(joints(stock).map((p) => expect.closeTo(p[1], 9)));
    const other = planDriveline({ ...inputs(), innerJoints: joints({ ...stock, intermediate: false }) });
    expect(other.front.drive!.inner[1][1]).toBeCloseTo(axle.rightOutputY, 9);
    expect(other.front.drive!.outer).toEqual(made.front.drive!.outer);
    expect(drivelineKey({ ...inputs(), innerJoints: joints({ ...stock, intermediate: false }) })).not.toBe(drivelineKey(inputs()));
  });

  it('turns the car with the record and writes the scene’s own torques on the shafts', () => {
    const run = at({ ...stock, intermediate: false });
    const set = tyreFor(records.car).set;
    const car = { finalRatio: 4, fullNm: NewtonMetres(2000), tyre: set, peak: new PeakSlip(set) };
    const k2 = sampleK2(record, Seconds(0.28), newK2Moment());
    const m = sampleSteer(run, Seconds(0.28), newSteerMoment());
    const pose = newDrivelineFrame();
    const overlay = newOverlayFrame({ shafts: [{}, {}] as never, clutches: [{}, {}] as never });
    steerFrame(k2, m, car, pose);
    steerOverlay(k2, m, run.shafts, car, overlay);
    expect(pose.angles.wheels[0]).toBe(k2.angle[0]);
    expect(pose.angles.axles[0]!.pinion).toBeCloseTo(4 * pose.angles.axles[0]!.diffCase, 12);
    expect([...overlay.shaftNm]).toEqual([...m.nm]);
    expect(pose.glowWheels[0]).toBeGreaterThan(pose.glowWheels[1]!);
    // The softer shaft, twisted further, stores more than its share of the torque squared.
    expect(overlay.shaftJ[1]! / overlay.shaftJ[0]!).toBeCloseTo((m.nm[1] ** 2 / m.nm[0] ** 2) * (run.shafts.stiffness[0] / run.shafts.stiffness[1]), 9);
    expect(overlay.clutchW[0]).toBeGreaterThan(1000);
    for (let i = 0; i < 4; i++) expect(overlay.dx[i]).toBeGreaterThan(0);
  });

  it('draws the sum the way the rack is pushed, on its own scale, and stays out of the framing', () => {
    const overlay = new SteerOverlay(axle);
    const run = at({ ...stock, intermediate: false });
    const m = sampleSteer(run, Seconds(run.peak * run.sampleS), newSteerMoment());
    overlay.update(m);
    const shafts = overlay.group.children[1] as THREE.InstancedMesh;
    const heads = overlay.group.children[2] as THREE.InstancedMesh;
    const tip = (i: number): THREE.Vector3 => {
      const matrix = new THREE.Matrix4();
      heads.getMatrixAt(i, matrix);
      return new THREE.Vector3(0, 1, 0).applyMatrix4(matrix);
    };
    const start = (i: number): THREE.Vector3 => {
      const matrix = new THREE.Matrix4();
      shafts.getMatrixAt(i, matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix);
    };
    const way = [0, 1, 2].map((i) => tip(i).x - start(i).x);
    expect(way[2]).toBeCloseTo(m.rackN * axle.picture.sign * RACK_SCALE, 3);
    // Left is +X: the two wheels push against each other, and what is left is the sum.
    expect(way[0]! * way[1]!).toBeLessThan(0);
    expect(way[0]! + way[1]!).toBeCloseTo(way[2]!, 3);
    expect(new THREE.Box3().setFromObject(overlay.group).isEmpty()).toBe(true);
    overlay.dispose();
  });

  it('stands the kingpin axis its offset inboard of the wheel’s middle', () => {
    const { axisAt, axisUp } = axle.picture;
    // The track is the road's; the leaning wheel's middle stands a few millimetres inboard of it.
    const inboard = records.car.body.trackFrontM / 2 - axisAt[1] - axle.kingpinOffsetM;
    expect(inboard).toBeGreaterThan(0.002);
    expect(inboard).toBeLessThan(0.008);
    expect(1 / Math.hypot(...axisUp)).toBeCloseTo(axle.axisCos, 9);
  });
});

it('the chart’s axis steps by one, two or five', () => {
  expect(axisStep(1000, 4)).toBe(500);
  expect(axisStep(700, 4)).toBe(200);
  expect(axisStep(3.6, 4)).toBe(1);
});
