// Stage V8b: the K2 run up a ramp and the four steps of the scene «Wheel on a ramp». A car whose drive the wheel in the
// air holds back must stand where that wheel let go; one whose drive goes round it must climb on.

import { beforeAll, describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, LAYOUT_CARS } from '../src/data/drive-layouts.ts';
import { buildTwoAxleDrive } from '../src/data/driveline-drive.ts';
import { k2RampIndex, k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Moment, type K2Record } from '../src/drive-layout/k2-record.ts';
import { RAMP_HANDBRAKE_NM, RAMP_STEPS, rampSetting, type RampStep } from '../src/drive-layout/ramp.ts';
import { TORSEN_TBR } from '../src/drivetrain/awd-rig.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const CARS = ['toyota-land-cruiser-100', 'subaru-wrx-sti-va', 'toyota-gr-yaris', 'luaz-969m'] as const;
const DRY: K2Request['surfaceMu'] = [1, 1, 1, 1];
/** The wheel that leaves the ground: the rear one of the ramp's side. */
const RL = 2;

const request = (car: BodyCarId, step: RampStep): K2Request => {
  const { run, ...setting } = rampSetting(buildTwoAxleDrive(car).awd.centre, step);
  return { car, lane: 'own', figures: { cgHeightM: cgHeightOf(carById(car)!).m }, surfaceMu: DRY, ...setting, run };
};

const runs = new Map<string, K2Record>();
const record = (car: BodyCarId, step: RampStep): K2Record => runs.get(`${car} ${step}`)!;
const at = (r: K2Record, t: number): K2Moment => sampleK2(r, Seconds(t), newK2Moment());
const end = (r: K2Record): K2Moment => at(r, k2Duration(r));
/** The first moment that is so, s. */
const when = (r: K2Record, so: (m: K2Moment) => boolean): number => {
  const m = newK2Moment();
  for (let i = 0; i < r.samples; i++) if (so(sampleK2(r, Seconds(i * r.sampleS), m))) return i * r.sampleS;
  return Number.NaN;
};
/** The rear left rim runs a metre a second ahead of the car. */
const letGo = (r: K2Record): number => when(r, (m) => m.kappa[RL]! > 0.5);

beforeAll(() => {
  for (const car of CARS) for (const step of RAMP_STEPS) runs.set(`${car} ${step}`, k2RunOf(request(car, step)).finish());
}, 120_000);

describe('the ramp under the front left wheel', () => {
  it('starts on the flat, weighs what the car weighs and unloads the rear left wheel', () => {
    for (const car of CARS) {
      const r = record(car, 'lock');
      const first = at(r, 0);
      const last = end(r);
      const sum = (m: K2Moment): number => m.fz.reduce((a, b) => a + b, 0);
      expect(Array.from(first.road)).toEqual([0, 0, 0, 0]);
      expect(first.slopeN).toBe(0);
      expect(sum(last) / sum(first), car).toBeGreaterThan(0.97);
      expect(sum(last) / sum(first), car).toBeLessThan(1.03);
      // The left front climbs alone; it and the right rear carry the car.
      expect(last.road[0]!, car).toBeGreaterThan(0.15);
      expect(Array.from(last.road).slice(1)).toEqual([0, 0, 0]);
      expect(last.fz[RL]!, car).toBe(0);
      expect(last.fz[0]! + last.fz[3]!, car).toBeGreaterThan(0.75 * sum(last));
      // What the ramp pushes back with is its wheel's load times tan 20°.
      expect(last.slopeN / last.fz[0]!, car).toBeCloseTo(Math.tan((20 * Math.PI) / 180), 2);
      expect(r.overturned).toBe(false);
    }
  });

  it('stops a car with open axles where its wheel let go, open centre and Torsen alike', () => {
    for (const car of CARS)
      for (const step of ['open', 'torsen'] as const) {
        const r = record(car, step);
        const t = letGo(r);
        expect(t, `${car} ${step}`).toBeLessThan(k2Duration(r) - 2.5);
        const last = end(r);
        // The car stops within a second of its wheel letting go, gets no more than a few centimetres further in all the
        // time the engine goes on turning it (the Land Cruiser's wheel grazes the road and nudges it on for four seconds),
        // and only rocks in place in the last seconds.
        expect(last.x - at(r, t).x, `${car} ${step}`).toBeLessThan(0.18);
        expect(Math.abs(last.x - at(r, t + 1).x), `${car} ${step}`).toBeLessThan(0.06);
        expect(Math.abs(last.x - at(r, k2Duration(r) - 2).x), `${car} ${step}`).toBeLessThan(0.01);
        // The page may hold the last moment: the car stands or rocks in place by millimetres, where its spinning wheel grazes
        // the road (the Land Cruiser), and in all that time the drive never gets up to the ramp's push.
        const m = newK2Moment();
        const way: number[] = [];
        for (let s = k2Duration(r) - 1; s <= k2Duration(r); s += r.sampleS) {
          sampleK2(r, Seconds(s), m);
          way.push(m.x);
          expect(m.pullN, `${car} ${step} at ${s.toFixed(2)} s`).toBeLessThan(m.slopeN);
        }
        expect(Math.max(...way) - Math.min(...way), `${car} ${step}`).toBeLessThan(0.008);
        // A visitor does not wait for a rocking to end that never does.
        expect(k2Duration(r), `${car} ${step}`).toBeLessThan(20);
        // The wheel turns on, its axle's shafts all but free, and the drive is weaker than the ramp's push.
        expect(last.omega[RL]!, `${car} ${step}`).toBeGreaterThan(10);
        expect(last.pullN, `${car} ${step}`).toBeLessThan(last.slopeN);
      }
  });

  it('lets a Torsen no further than its bias takes the last of the wheel’s load', () => {
    for (const car of CARS) {
      const [open, torsen] = [end(record(car, 'open')).x, end(record(car, 'torsen')).x];
      expect(torsen - open, car).toBeGreaterThan(0);
      expect(torsen - open, car).toBeLessThan(0.15);
      expect(end(record(car, 'torsen')).fz[RL]!, car).toBe(0);
    }
  });

  it('goes on with a light handbrake, by the Torsen’s own multiplying', () => {
    for (const car of CARS) {
      const r = record(car, 'brake');
      const pulled = when(r, (m) => m.brakeNm[RL]! > 0);
      const stood = at(r, pulled - r.sampleS);
      expect(stood.omega[RL]!, car).toBeGreaterThan(10);
      // To a centimetre: the Land Cruiser still rocks a little on its springs when he reaches for the lever.
      expect(Math.abs(stood.x - end(record(car, 'torsen')).x), car).toBeLessThan(0.01);
      const last = end(r);
      // Pulled on both sides alike, and no further than the car needed.
      expect(last.brakeNm[RL]!, car).toBeLessThan(RAMP_HANDBRAKE_NM);
      expect(last.brakeNm[3]!, car).toBeCloseTo(last.brakeNm[RL]!, 6);
      // The wheel in the air turns on against the brake alone, so its axle takes both wheels' brake, and the Torsen gives
      // the front shaft its bias times the rear one. The front axle holds that: no wheel of its own spins.
      const rear = last.driveNm[RL]! + last.driveNm[3]!;
      expect(rear / (2 * last.brakeNm[RL]!), car).toBeGreaterThan(0.95);
      expect(rear / (2 * last.brakeNm[RL]!), car).toBeLessThan(1.05);
      expect(last.shaftFrontNm / last.shaftRearNm, car).toBeCloseTo(TORSEN_TBR, 1);
      expect(last.omega[RL]!, car).toBeGreaterThan(10);
      expect(last.kappa[1]!, car).toBeLessThan(0.2);
      expect(last.x - stood.x, car).toBeGreaterThan(0.1);
      expect(last.v, car).toBeGreaterThan(0.1);
    }
  });

  it('goes on with the axles tied, and the wheel in the air never turns on its own', () => {
    for (const car of CARS) {
      const r = record(car, 'lock');
      const last = end(r);
      expect(last.x - end(record(car, 'torsen')).x, car).toBeGreaterThan(0.1);
      expect(last.v, car).toBeGreaterThan(0.1);
      // Open axles behind tied shafts turn alike, so the wheel in the air spins only as far as the light front one lets it:
      // where that one holds the ramp's push alone, neither does.
      const lets = letGo(r);
      const from = at(r, Number.isNaN(lets) ? 0 : lets).angle;
      const turned = Array.from(last.angle, (a, k) => a - from[k]!);
      expect((turned[0]! + turned[1]!) / (turned[2]! + turned[3]!), car).toBeCloseTo(1, 1);
      if (car !== 'toyota-land-cruiser-100') expect(lets, car).toBeNaN();
      expect(last.pullN, car).toBeGreaterThan(0.9 * last.slopeN);
    }
  });

  it('gives the same record in any portions', () => {
    const q = request('subaru-wrx-sti-va', 'brake');
    const run = k2RunOf(q);
    while (!run.advance(777));
    expect(run.record.data).toEqual(record('subaru-wrx-sti-va', 'brake').data);
  });
});

describe('the ramp travel index of the pages’ cars', () => {
  it('stands for the way up to the lifted wheel, a road car far below an off-roader', () => {
    const [lc, sti, gr, luaz] = CARS.map((car) => k2RampIndex(car, cgHeightOf(carById(car)!).m));
    for (const index of [lc!, sti!, gr!, luaz!]) expect(index.lifted).toBe(RL);
    // The figures the pages say.
    [lc!, sti!, gr!, luaz!].forEach((index, i) => expect(LAYOUT_CARS[CARS[i]!]!.rti, CARS[i]).toBe(Math.round(index.rti)));
    // Stock off-roaders measure 400–550 (docs/research/drivetrains.md, 6.9).
    expect(lc!.rti).toBeGreaterThan(400);
    expect(lc!.rti).toBeLessThan(550);
    // An off-roader by its place, not by its springs: the LuAZ is light and short, and its suspension here is a road car's.
    for (const index of [sti!, gr!, luaz!]) {
      expect(index.rti).toBeGreaterThan(200);
      expect(index.rti).toBeLessThan(lc!.rti - 100);
    }
  });
});
