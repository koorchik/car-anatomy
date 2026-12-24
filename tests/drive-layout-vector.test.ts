// Vectoring in a turn (stage V8c). The sign of the clutches' yaw moment is the kinematics' own (research §11, item 2):
// toward the turn above the upper root of f(R) and below the lower one, against it between them if the clutch is held.
// The devices are compared on one car, and what the steps say is read from the same runs the picture plays.

import { describe, expect, it } from 'vitest';
import { cgHeightOf, DRIVE_SCENES } from '../src/data/drive-layouts.ts';
import { VECTORING_ARTICLE } from '../src/data/drive-layouts/vectoring.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { centreLevelsOf } from '../src/data/centre-levels.ts';
import { k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { tightestRadiusM } from '../src/data/tight-turns.ts';
import { fourStockOf } from '../src/drive-layout/awd-flow.ts';
import { CORNER_DRIVER, GAS_S } from '../src/drive-layout/corner.ts';
import { stockOf } from '../src/drive-layout/flow-rig.ts';
import { newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { TIGHT_DRIVER } from '../src/drive-layout/turn-driver.ts';
import {
  arcOf, brakeYawNm, editVector, isStockVector, superpositionYawNm, twinClutchYawNm, VECTOR_RANGES, VECTOR_STOCK, vectorFigures, vectorRun, vectorSpeedKmh,
  type VectorCar, type VectorFigures, type VectorSetup,
} from '../src/drive-layout/vector.ts';
import { twinClutchNoDrive, withFrontSlip, type TwinClutchGeometry } from '../src/drive-layout/vectoring-limits.ts';
import { AUDI_STAGE, DEAD_M, figuresOf, limitsText, lockText, TIGHT_M, vectorRace, vectorSteps, WIDE_M, type VectorLaneId, type VectorRace } from '../src/ui/drivetrains/layout/vector-race.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Kilograms, Metres, Seconds } from '../src/shared/units.ts';

const FOCUS = 'ford-focus-rs-mk3';
const GT4 = 'porsche-718-cayman-gt4';
const RUNS = { timeout: 120_000 };

const kept = new Map<string, K2Record>();
const recordOf = (r: K2Request): K2Record => {
  const key = k2Key(r);
  if (!kept.has(key)) kept.set(key, k2RunOf(r).finish());
  return kept.get(key)!;
};
const raceIn = (id: BodyCarId, change: Partial<VectorSetup> = {}, lead?: number): VectorRace => {
  const records = drivelineRecords(id);
  const cg = cgHeightOf(records.car).m;
  const stock = records.driveline.driven === 'both' ? fourStockOf(records, Metres(cg), centreLevelsOf(id)) : stockOf(records, Metres(cg));
  const setup = lead === undefined ? stock : { ...stock, four: { ...stock.four!, lead } };
  return vectorRace(records, setup, stock, editVector(VECTOR_STOCK, change));
};
const runsOf = (race: VectorRace): K2Record[] => race.lanes.map((l) => recordOf(l.request));
/** The figures of one lane, without the runs of the others. */
const alone = (race: VectorRace, id: VectorLaneId): VectorFigures => {
  const { trackFrontM, trackRearM } = race.records.car.body;
  const record = recordOf(race.lanes.find((l) => l.id === id)!.request);
  return vectorFigures(record, [trackFrontM, trackRearM], arcOf(record));
};
const yawNm = (radiusM: number, hold: boolean, pullG = 0.1): number => alone(raceIn(FOCUS, { radiusM: Metres(radiusM), hold, pullG }), 'clutches').yawNm;

const body = drivelineRecords(FOCUS).car.body;
const car: VectorCar = { massKg: Kilograms(1600), wheelbaseM: body.wheelbaseM, trackM: body.trackRearM, radiusM: Metres(0.33) };
const record: TwinClutchGeometry = { overspeed: 0.018, trackM: body.trackRearM, wheelbaseM: body.wheelbaseM };

describe('the formula of the yaw moment', () => {
  it('fades inside the interval of both roots and comes back below the lower one', () => {
    const { from, to } = twinClutchNoDrive(record)!;
    expect(from).toBeCloseTo(4.9, 0);
    expect(to).toBeCloseTo(37.5, 0);
    for (const r of [from + 0.05, 7, 15, 25, to - 0.05]) {
      expect(twinClutchYawNm(car, record, VECTOR_STOCK, Metres(r)), `${r} m`).toBe(0);
      expect(twinClutchYawNm(car, record, { ...VECTOR_STOCK, hold: true }, Metres(r)), `${r} m, held`).toBeLessThan(car.massKg * 0.1);
    }
    expect(twinClutchYawNm(car, record, { ...VECTOR_STOCK, hold: true }, Metres(DEAD_M))).toBeLessThan(-300);
    // 55 % of a tenth of the weight, 90 : 10 between the wheels of the axle.
    const whole = 0.8 * 0.55 * 0.1 * car.massKg * 9.81 * (car.trackM / 2);
    expect(twinClutchYawNm(car, record, VECTOR_STOCK, Metres(TIGHT_M))).toBeCloseTo(whole, -1);
    expect(twinClutchYawNm(car, record, VECTOR_STOCK, Metres(100))).toBeCloseTo(whole, -1);
    // With enough lead no radius is out of reach.
    expect(twinClutchNoDrive({ ...record, overspeed: 0.08 })).toBeNull();
  });

  it('lets a superposition stage push from five tracks on, and a brake on every radius', () => {
    const limit = 5 * car.trackM;
    expect(superpositionYawNm(car, AUDI_STAGE, Metres(limit - 0.1))).toBe(0);
    expect(superpositionYawNm(car, AUDI_STAGE, Metres(DEAD_M))).toBeGreaterThan(500);
    expect(superpositionYawNm(car, AUDI_STAGE, Metres(100))).toBeLessThanOrEqual((AUDI_STAGE.maxDeltaNm * car.trackM) / (2 * car.radiusM));
    expect(brakeYawNm(car)).toBeGreaterThan(300);
  });

  it('holds the words of the article to it', () => {
    const { from, to } = twinClutchNoDrive(record)!;
    const said = VECTORING_ARTICLE.car().match(/від (\d+) до (\d+) м/);
    expect(said?.slice(1).map(Number)).toEqual([Math.round(from), Math.round(to)]);
  });
});

describe('the clutches of the Focus RS on the circle', () => {
  it('turn the car in at 50 m, and hold it back at 15 m if they stay closed', RUNS, () => {
    expect(yawNm(WIDE_M, false)).toBeGreaterThan(200);
    expect(yawNm(DEAD_M, true)).toBeLessThan(-150);
    // Let go, they leave the car to its front wheels; below the lower root they push again.
    expect(Math.abs(yawNm(DEAD_M, false))).toBeLessThan(60);
    expect(yawNm(TIGHT_M, false)).toBeGreaterThan(100);
  });

  it('change the sign near the upper root once the slip of the driven front tires is lead too', RUNS, () => {
    const m = newK2Moment();
    let above = Number.POSITIVE_INFINITY;
    let below = 0;
    for (const radiusM of [15, 20, 25, 30, 35, 45]) {
      const race = raceIn(FOCUS, { radiusM: Metres(radiusM), hold: true });
      if (alone(race, 'clutches').yawNm > 0) above = Math.min(above, radiusM);
      else below = Math.max(below, radiusM);
    }
    expect(below).toBeLessThan(above);
    const middle = (below + above) / 2;
    const run = recordOf(raceIn(FOCUS, { radiusM: Metres(above), hold: true }).lanes[0]!.request);
    let slip = 0;
    let n = 0;
    for (let t = GAS_S + 0.3; t <= GAS_S + 1.5; t += run.sampleS, n++) {
      sampleK2(run, Seconds(t), m);
      slip += (m.kappa[0]! + m.kappa[1]!) / 2;
    }
    const withSlip = twinClutchNoDrive(withFrontSlip(record, slip / n))!.to;
    expect(withSlip).toBeLessThan(twinClutchNoDrive(record)!.to);
    expect(Math.abs(withSlip - middle), `root with slip ${withSlip}, sign changes at ${below} to ${above}`).toBeLessThan(8);
  });

  it('push the car in on 15 m too once their housing runs further ahead', RUNS, () => {
    expect(alone(raceIn(FOCUS, { radiusM: Metres(DEAD_M) }, 0.08), 'clutches').yawNm).toBeGreaterThan(200);
  });
});

describe('the devices side by side', () => {
  it('push with the thrust the slider names, in whatever gear the circle is driven', RUNS, () => {
    const m = newK2Moment();
    for (const [radiusM, pullG] of [[15, 0.1], [50, 0.1], [50, 0.3], [100, 0.05]] as const) {
      const run = recordOf(raceIn(FOCUS, { radiusM: Metres(radiusM), pullG }).lanes.find((l) => l.id === 'open')!.request);
      let sum = 0;
      let n = 0;
      for (let t = GAS_S + 0.3; t <= GAS_S + 1.5; t += run.sampleS, n++) sum += sampleK2(run, Seconds(t), m).fx.reduce((a, b) => a + b, 0);
      expect(sum / n / (1599 * 9.81) / pullG, `${pullG} g on ${radiusM} m`).toBeGreaterThan(0.9);
      expect(sum / n / (1599 * 9.81) / pullG, `${pullG} g on ${radiusM} m`).toBeLessThan(1.1);
    }
  });

  it('leave the stage open below five tracks, where its case is too slow whatever its tyres slip', RUNS, () => {
    expect(TIGHT_M).toBeLessThan(5 * car.trackM);
    expect(Math.abs(alone(raceIn(FOCUS, { radiusM: Metres(TIGHT_M) }), 'stage').yawNm)).toBeLessThan(60);
  });

  it('have the brake turn the car in and lose more speed over the same way than the clutches', RUNS, () => {
    const race = raceIn(FOCUS);
    const all = figuresOf(race, runsOf(race));
    const [clutches, open, stage, brakes] = all as VectorFigures[];
    expect(brakes!.yawNm).toBeGreaterThan(300);
    expect(brakes!.speedMs).toBeLessThan(clutches!.speedMs - 0.2);
    expect(brakes!.brakeJ).toBeGreaterThan(3000);
    expect(clutches!.brakeJ).toBe(0);
    expect(Math.abs(open!.yawNm)).toBeLessThan(80);
    expect(stage!.yawNm).toBeGreaterThan(clutches!.yawNm);
    // What turns the car in, takes steering off the driver's hands.
    for (const f of [clutches!, stage!, brakes!]) expect(f.understeer).toBeLessThan(open!.understeer);
  });

  it('give all of them the same circle, speed and share of the rear axle', () => {
    const { lanes } = raceIn(FOCUS);
    expect(new Set(lanes.map((l) => JSON.stringify([l.request.run, l.request.car, l.request.figures]))).size).toBe(1);
    expect(lanes[0]!.request.sideSplit).toEqual({ share: 0.55, outer: 0.9, hold: false });
    for (const l of lanes.slice(1)) expect(l.request.devices!.centre!.frontShare).toBe(0.45);
    expect(new Set(lanes.map((l) => k2Key(l.request))).size).toBe(lanes.length);
  });

  it('have the GT4 turned in by its own brake, where its locking differential alone straightens it', RUNS, () => {
    for (const radiusM of [WIDE_M, DEAD_M] as const) {
      const race = raceIn(GT4, { radiusM: Metres(radiusM) });
      expect(race.lanes.map((l) => l.id)).toEqual(['brakes', 'open']);
      const [ptv, bare] = figuresOf(race, runsOf(race)) as VectorFigures[];
      expect(bare!.yawNm, `${radiusM} m`).toBeLessThan(0);
      expect(ptv!.yawNm, `${radiusM} m`).toBeGreaterThan(100);
      expect(ptv!.speedMs).toBeLessThan(bare!.speedMs);
      expect(ptv!.understeer).toBeLessThan(bare!.understeer);
    }
  });
});

describe('the scene of the vector', () => {
  it('stands on the pages the plan gives it', () => {
    expect(DRIVE_SCENES.find((s) => s.id === 'vector')!.shown).toEqual(['mr', 'vectoring']);
  });

  it('keeps what is set inside its ranges, and the steering of a tight circle nearer', () => {
    expect(editVector(VECTOR_STOCK, { radiusM: Metres(2000), pullG: 3 })).toEqual({ radiusM: VECTOR_RANGES.radiusM.max, pullG: VECTOR_RANGES.pullG.max, hold: false });
    expect(editVector(VECTOR_STOCK, { radiusM: Metres(Number.NaN) })).toEqual(VECTOR_STOCK);
    expect(isStockVector(editVector(VECTOR_STOCK, { hold: true }))).toBe(false);
    expect(vectorRun({ ...VECTOR_STOCK, radiusM: Metres(5) }).driver).toBe(TIGHT_DRIVER);
    expect(vectorRun(VECTOR_STOCK).driver).toBe(CORNER_DRIVER);
    expect((vectorSpeedKmh(Metres(50)) / 3.6) ** 2 / 50).toBeCloseTo(0.4 * 9.81, 1);
  });

  it('says the radii in every case the lead may give', () => {
    expect(limitsText(raceIn(FOCUS))).toMatch(/від 4,9 до 37 м/);
    expect(limitsText(raceIn(FOCUS, {}, 0.08))).toContain('на будь-якому радіусі');
    expect(limitsText(raceIn(FOCUS, {}, 0))).toContain('без випередження');
    expect(limitsText(raceIn(GT4))).toBe('');
    for (const lead of [0, 0.018, 0.08]) expect(limitsText(raceIn(FOCUS, {}, lead))).toContain('не враховувати ковзання шин');
  });

  it('plays its tight step on a circle the car can turn, and says where the slider goes past it', () => {
    // Ford: 11.8 m kerb to kerb, by the outer front wheel.
    const least = tightestRadiusM(FOCUS)!;
    expect(Math.hypot(least + body.trackFrontM / 2, body.wheelbaseM)).toBeCloseTo(5.9, 6);
    expect(Math.abs(TIGHT_M - least)).toBeLessThan(0.05);
    expect(TIGHT_M).toBeLessThan(twinClutchNoDrive(record)!.from);
    expect(lockText(raceIn(FOCUS, { radiusM: Metres(TIGHT_M) }))).toBe('');
    expect(lockText(raceIn(FOCUS, { radiusM: Metres(4) }))).toContain('4,5 м');
    expect(lockText(raceIn(GT4, { radiusM: Metres(4) }))).toContain('4,4 м');
    expect(lockText(raceIn(GT4, { radiusM: Metres(DEAD_M) }))).toBe('');
  });

  it('runs every step and says figures that bear its title out', RUNS, () => {
    for (const id of [FOCUS, GT4] as const) {
      const { records } = raceIn(id);
      for (const step of vectorSteps(records)) {
        const race = raceIn(id, step.vector);
        const all = figuresOf(race, runsOf(race));
        const { text } = step.words(race, runsOf(race));
        expect(text, step.id).not.toMatch(/NaN|undefined|\{|Рахую|зійшло/);
        const nm = all[race.lanes.findIndex((l) => l.id === step.lane)]!.yawNm;
        if (step.id === 'let-go') expect(Math.abs(nm)).toBeLessThan(60);
        else if (step.id === 'held' || step.id === 'plates') expect(nm, step.id).toBeLessThan(-60);
        else expect(nm, step.id).toBeGreaterThan(100);
      }
    }
  });
});
