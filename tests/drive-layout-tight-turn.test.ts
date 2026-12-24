// The scene 'Tight turn' (stage V7d): the LuAZ-969M at full lock with its rear axle engaged and out, and the Land Cruiser
// 100 with its centre locked and open, on the runs the page itself asks for. The figures its captions take from closed
// forms (the way of the front axle, the most the tyres let the shafts hold) are held against the model's own run, and
// what the picture draws at a moment against the record.

import { describe, expect, it } from 'vitest';
import { cgHeightOf, DRIVE_SCENES } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { tightTurnOf } from '../src/data/tight-turns.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { newK2Moment, sampleK2, type K2Knock, type K2Moment } from '../src/drive-layout/k2-record.ts';
import type { OverlayFrame } from '../src/drive-layout/overlay-frame.ts';
import {
  axleSlip, fullLockRadiusM, TURN_COAST_S, TURN_LASH, TURN_MAX_S, TURN_MU, turnCapNm, turnCarOf, turnFrame, turnOverlay, turnRunOf, wayRatio, windupTwist,
  type TurnRun, type TurnSurface,
} from '../src/drive-layout/tight-turn.ts';
import { axleSpeedRatio } from '../src/drive-layout/windup.ts';
import { twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { G, KmPerH, Metres, Newtons, Seconds } from '../src/shared/units.ts';
import { drivingMassKg } from '../src/vehicle/car.ts';
import { PEAK_OVER_MU, TYRE_MU } from '../src/vehicle/tyre-data.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const LUAZ = 'luaz-969m';
const LC100 = 'toyota-land-cruiser-100';
/** Under gas, everything steady. */
const STEADY_S = 4.5;

const carOf = (id: BodyCarId) => {
  const records = drivelineRecords(id);
  const drive = twoAxleDrive(records);
  const weight = drivingMassKg(records.car) * G;
  const { frontShare } = records.car.body;
  return { records, drive, turn: tightTurnOf(id), car: turnCarOf(drive, ['front', 'rear'], [Newtons(weight * frontShare), Newtons(weight * (1 - frontShare))]) };
};
const known = new Map<string, TurnRun>();
function runOf(id: BodyCarId, surface: TurnSurface, tied: boolean): TurnRun {
  const key = `${id} ${surface} ${tied}`;
  if (!known.has(key)) {
    const { records, drive, turn } = carOf(id);
    const mu = TURN_MU[surface];
    const request: K2Request = {
      car: id, lane: 'own', figures: { cgHeightM: cgHeightOf(records.car).m }, surfaceMu: [mu, mu, mu, mu], lockCentre: tied, lashScale: TURN_LASH,
      run: { kind: 'tight-turn', radiusM: Metres(turn.radiusM), speedKmh: KmPerH(turn.speedKmh), coastAtS: TURN_COAST_S, maxS: TURN_MAX_S },
    };
    known.set(key, turnRunOf(k2RunOf(request).finish(), drive, surface, tied));
  }
  return known.get(key)!;
}
const at = (run: TurnRun, t: number): K2Moment => sampleK2(run.record, Seconds(t), newK2Moment());
const axleN = (m: K2Moment, a: 0 | 1): number => m.fx[2 * a]! + m.fx[2 * a + 1]!;
const ratioOf = (id: BodyCarId): number => axleSpeedRatio(carOf(id).records.car.body.wheelbaseM, Metres(tightTurnOf(id).radiusM));
const overlayOf = (n: number): OverlayFrame => {
  const four = () => new Float64Array(4);
  return { fz: four(), fx: four(), fy: four(), dx: four(), dy: four(), kappa: four(), kappaPeak: four(), steer: four(), shaftNm: new Float64Array(n), shaftJ: new Float64Array(n), clutchW: new Float64Array(0), clutchJ: new Float64Array(0) } as unknown as OverlayFrame;
};

describe('the circle each car goes round', () => {
  it('is the LuAZ’s own at full lock, 5 m by the outer front wheel, where the front axle goes some 10 % further', () => {
    const { turn, records } = carOf(LUAZ);
    expect(turn.fullLock).toBe(true);
    const { wheelbaseM, trackFrontM } = records.car.body;
    expect(turn.radiusM).toBe(fullLockRadiusM(Metres(5), wheelbaseM, trackFrontM));
    // Back from the rear axle's middle to the outer front wheel.
    expect(Math.hypot(turn.radiusM + trackFrontM / 2, wheelbaseM)).toBeCloseTo(5, 9);
    expect(ratioOf(LUAZ)).toBeGreaterThan(1.09);
    expect(ratioOf(LUAZ)).toBeLessThan(1.11);
  });

  it('is the research’s 6 m for the Land Cruiser: +10.7 %', () => {
    expect(carOf(LC100).turn).toEqual({ radiusM: 6, fullLock: false, speedKmh: 8 });
    expect(ratioOf(LC100)).toBeCloseTo(1.107, 3);
  });

  it('has a case for every page that shows the scene, and none for another car', () => {
    expect(DRIVE_SCENES.find((s) => s.id === 'tight-turn')!.shown).toEqual(['part-time', 'full-time']);
    expect(() => tightTurnOf('bmw-m3-e30')).toThrow();
  });
});

describe.each([LUAZ, LC100] as const)('%s round its circle', (id) => {
  it('untied, lets its axle shafts part by the formula’s ratio, with no wind-up', () => {
    const run = runOf(id, 'dry', false);
    expect(run.steady.ratio).toBeCloseTo(ratioOf(id), 1);
    expect(Math.abs(run.steady.ratio - ratioOf(id))).toBeLessThan(0.012);
    expect(Math.abs(run.steady.windupNm)).toBeLessThan(0.02 * runOf(id, 'dry', true).steady.windupNm);
    const m = at(run, STEADY_S);
    for (const a of [0, 1] as const) expect(Math.abs(axleSlip(m, a))).toBeLessThan(0.02);
  });

  it('tied, turns both shafts at one speed and leaves the difference to the tyres: the front ones drag, the rear ones push', () => {
    const run = runOf(id, 'dry', true);
    expect(run.steady.ratio).toBeCloseTo(1, 3);
    const m = at(run, STEADY_S);
    expect(axleN(m, 0)).toBeLessThan(-1000);
    expect(axleN(m, 1)).toBeGreaterThan(1000);
    expect(axleSlip(m, 0)).toBeLessThan(0);
    expect(axleSlip(m, 1)).toBeGreaterThan(0);
    // One speed on both shafts: (1 + κ_r) / (1 + κ_f) is the ratio of the ways the wheels cover.
    expect((1 + axleSlip(m, 1)) / (1 + axleSlip(m, 0))).toBeCloseTo(wayRatio(m), 2);
    expect(axleSlip(m, 1) - axleSlip(m, 0)).toBeGreaterThan(0.8 * (ratioOf(id) - 1));
    expect(axleSlip(m, 1) - axleSlip(m, 0)).toBeLessThan(1.2 * (ratioOf(id) - 1));
  });

  it('winds up no further than the axle that slips first allows, and less on every looser road', () => {
    const runs = (['dry', 'gravel', 'snow'] as const).map((s) => runOf(id, s, true));
    for (const { steady } of runs) {
      expect(steady.windupNm).toBeGreaterThan(0);
      expect(steady.windupNm).toBeLessThan(1.03 * steady.capNm);
    }
    const [dry, gravel, snow] = runs.map((r): number => r.steady.windupNm) as [number, number, number];
    expect(gravel).toBeLessThan(0.85 * dry);
    expect(snow).toBeLessThan(0.5 * gravel);
    // The cap itself goes with the grip.
    expect(runs[2]!.steady.capNm / runs[0]!.steady.capNm).toBeCloseTo(TURN_MU.snow, 1);
  });

  it('costs torque under gas and brakes the car by itself once the gas is off', () => {
    const [tied, free] = [runOf(id, 'dry', true), runOf(id, 'dry', false)];
    expect(tied.steady.crankNm).toBeGreaterThan(1.8 * free.steady.crankNm);
    expect(tied.rolledM).toBeLessThan(0.5 * free.rolledM);
    expect(tied.stoodS).not.toBeNull();
    const snow = runOf(id, 'snow', true);
    expect(snow.rolledM).toBeGreaterThan(2 * tied.rolledM);
  });

  it('has the blows of the backlash in its record for the sound, in order, each with its energy', () => {
    const [tied, free] = [true, false].map((t) => runOf(id, 'dry', t).record.knocks!) as [K2Knock[], K2Knock[]];
    for (const knocks of [tied, free]) {
      expect(knocks.length).toBeGreaterThan(0);
      for (let i = 0; i < knocks.length; i++) {
        expect(knocks[i]!.joules).toBeGreaterThan(0);
        if (i) expect(knocks[i]!.t).toBeGreaterThanOrEqual(knocks[i - 1]!.t);
      }
    }
    // As the gas comes off, a drive whose axles are apart goes slack and knocks; wound-up shafts leave no slack to take up.
    const off = (knocks: K2Knock[]): number => knocks.filter((k) => k.t > TURN_COAST_S && k.t < TURN_COAST_S + 1).length;
    expect(off(free)).toBeGreaterThan(0);
    expect(off(tied)).toBe(0);
  });
});

describe('what the picture shows of the LuAZ’s turn', () => {
  const { car, drive, records } = carOf(LUAZ);
  const hub = drive.rear.hubRatio!;

  it('limits the wind-up by the lighter axle, here the rear one, through the final drive and the hub reduction', () => {
    const weight = drivingMassKg(records.car) * G;
    const { frontShare } = records.car.body;
    const load = [frontShare / 2, frontShare / 2, (1 - frontShare) / 2, (1 - frontShare) / 2].map((s) => s * weight);
    expect(frontShare).toBeGreaterThan(0.5);
    const cap = turnCapNm(drive, load, 1);
    expect(turnCapNm(drive, [load[0]! * 2, load[1]! * 2, load[2]!, load[3]!], 1)).toBeCloseTo(cap, 6);
    // μ·F_zr·r over 4.125 · 1.294, μ along the road.
    const { id } = records.car.tyre;
    const plain = (TYRE_MU[id] * PEAK_OVER_MU[id].along * (1 - frontShare) * weight * drive.radius[2]!) / (4.125 * hub);
    expect(cap / plain).toBeGreaterThan(0.95);
    expect(cap / plain).toBeLessThan(1.08);
  });

  it('turns the shafts as the record has them, the halfshafts faster than the wheels by the hub reduction', () => {
    const tied = runOf(LUAZ, 'dry', true);
    const frame = newDrivelineFrame();
    const m = at(tied, STEADY_S);
    turnFrame(tied, Seconds(STEADY_S), m, car, frame);
    expect(frame.locked).toBe(true);
    expect(frame.grounds).toEqual(['dry', 'dry', 'dry', 'dry']);
    for (const a of [0, 1] as const) {
      const axle = frame.angles.axles[a]!;
      for (const s of [0, 1] as const) expect(axle.sides[s]).toBeCloseTo(frame.angles.wheels[2 * a + s]! * hub, 9);
      expect(axle.pinion).toBeCloseTo(((axle.sides[0] + axle.sides[1]) / 2) * 4.125, 9);
      // Slack and twist part the shaft from its pinion by no more than a few degrees at the wheels.
      expect(Math.abs(axle.prop - axle.pinion)).toBeLessThan(1);
    }
    // Locked together the two shafts part by what their own twist and slack allow, some 0.26 rad, a small part of a turn.
    // The picture sums the shafts' speeds sixty times a second and misses a part of the blows the slack takes in the
    // first second, about a quarter of a radian more (a record sixteen times as fine has the 0.26).
    expect(Math.abs(frame.angles.axles[0]!.prop - frame.angles.axles[1]!.prop)).toBeLessThan(0.26 + 0.26);
    const free = runOf(LUAZ, 'dry', false);
    turnFrame(free, Seconds(STEADY_S), at(free, STEADY_S), car, frame);
    expect(frame.locked).toBe(false);
    expect(frame.angles.axles[0]!.prop / frame.angles.axles[1]!.prop).toBeCloseTo(ratioOf(LUAZ), 1);
  });

  it('steers the front wheels by the record’s angle, and gives the halfshaft the wheel’s torque over the reduction', () => {
    const run = runOf(LUAZ, 'dry', true);
    const frame = newDrivelineFrame();
    const m = at(run, STEADY_S);
    turnFrame(run, Seconds(STEADY_S), m, car, frame);
    expect(frame.steer).toEqual([m.steer, m.steer]);
    // Some 24° at the middle of the axle, atan(L / R).
    expect(Math.abs(m.steer)).toBeGreaterThan(0.9 * Math.atan(1.8 / 4));
    const out = overlayOf(6);
    turnOverlay(run, m, car, out);
    for (let w = 0; w < 4; w++) {
      expect(out.shaftNm[w]).toBeCloseTo(m.driveNm[w]! / hub, 9);
      expect(out.fx[w]).toBe(m.fx[w]);
    }
    expect([out.steer[0], out.steer[2]]).toEqual([m.steer, 0]);
  });

  it('lights the propshaft by its wind-up: fully on a dry road, a tenth of it on snow, dark untied', () => {
    const lit = (surface: TurnSurface, tied: boolean): number => {
      const run = runOf(LUAZ, surface, tied);
      const out = overlayOf(6);
      turnOverlay(run, at(run, STEADY_S), car, out);
      return Math.max(out.shaftJ[4]!, out.shaftJ[5]!) / car.pageFullJ.prop;
    };
    expect(lit('dry', true)).toBeGreaterThan(0.6);
    expect(lit('snow', true)).toBeLessThan(0.15);
    expect(lit('dry', false)).toBeLessThan(0.02);
  });

  it('twists the shafts by a few degrees, the energy being half the torque over that angle', () => {
    const m = at(runOf(LUAZ, 'dry', true), STEADY_S);
    expect((windupTwist(m) * m.windupNm) / 2).toBeCloseTo(m.windupJ, 9);
    expect((windupTwist(m) * 180) / Math.PI).toBeGreaterThan(2);
    expect((windupTwist(m) * 180) / Math.PI).toBeLessThan(20);
  });
});
