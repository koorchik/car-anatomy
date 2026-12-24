// A coupling that lets its axle go on a slippery hill (control/coupling.ts): with the pedal and the hill as they are, it
// comes in once and stays, whatever the page of two cars side by side shows of it; on a dry road it still opens.
import { describe, expect, it } from 'vitest';
import { driveModesOfCar } from '../src/data/drive-modes.ts';
import { PAIR_CARS } from '../src/data/driveline-pairs.ts';
import { pairCar } from '../src/data/pair-cars.ts';
import { BothAxlesCar, type PairDrive } from '../src/drive-layout/pair-rig.ts';
import { RELEASE_LAG_S } from '../src/drivetrain/control/coupling.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const Q5 = 'audi-q5-fy';
const MACAN = 'porsche-macan-95b';
const LETS_GO = [Q5, MACAN] as const;
const YARIS = 'toyota-gr-yaris';
const C4 = 'porsche-911-carrera-4-992';
const DT = 0.02;
/** By then the car has caught up with the engine held at its speed and the jolt of that is over. */
const SETTLED_S = 14;

interface Sample {
  t: number;
  /** What the driven axle pulls of the whole. */
  own: number;
  holdNm: number;
  /** How far the driven axle's tyres run ahead of the road, m/s. */
  spin: number;
  v: number;
}

/** The car of the pair page, its driven axle on ice or both axles on the dry, told to go; `drive` may change on the way. */
class Watched {
  readonly car: BothAxlesCar;
  readonly ice: PairDrive['road'];
  private readonly driven: 0 | 2;
  private t = 0;

  constructor(id: BodyCarId) {
    this.car = pairCar(id) as BothAxlesCar;
    this.driven = this.car.rig.ad.awd.centre.frontShare === 1 ? 0 : 2;
    this.ice = this.driven === 0 ? 'ice-front' : 'ice-rear';
  }

  drive(seconds: number, drive: PairDrive): Sample[] {
    const { car } = this;
    car.apply(drive);
    car.go(true);
    const out: Sample[] = [];
    for (const end = this.t + seconds; this.t < end - 1e-9; ) {
      car.advance(Seconds(DT));
      this.t += DT;
      const { frontShare, v } = car.readings();
      const r = car.rig.readings();
      out.push({ t: this.t, own: this.driven === 0 ? frontShare : 1 - frontShare, holdNm: r.couplingNm, spin: (r.slip[this.driven] + r.slip[this.driven + 1]!) / 2, v });
    }
    return out;
  }
}

const swing = (of: readonly Sample[]): number => Math.max(...of.map((s) => s.own)) - Math.min(...of.map((s) => s.own));
/** How often the plates came to hold something after holding nothing. */
const grabs = (of: readonly Sample[], before = 0): number => of.filter((s, i) => s.holdNm > 1 && (i ? of[i - 1]!.holdNm : before) <= 1).length;

describe('a steady hill with ice under the driven axle', () => {
  // A fifth of the pedal hardly carries these cars up more than 12 %; there the foot is down further, over the pedal's own threshold.
  const hills = [3, 6, 9, 12, 15, 20].map((g) => ({ g, throttle: g <= 12 ? 0.2 : 0.4 }));

  for (const id of LETS_GO) {
    it.each(hills)(`${id}, $g %: the axles share the pull once and for all`, ({ g, throttle }) => {
      const w = new Watched(id);
      const run = w.drive(34, { throttle, road: w.ice, grade: g / 100 });
      const late = run.filter((s) => s.t > SETTLED_S);
      expect(grabs(run)).toBeLessThanOrEqual(1);
      expect(swing(late)).toBeLessThan(0.02);
      expect(late.at(-1)!.v).toBeGreaterThan(3);
      // Past what ice can give the driven axle, the other one is in and does its part.
      if (g < 6) return;
      expect(late.at(-1)!.own).toBeLessThan(0.6);
      expect(late.at(-1)!.own).toBeGreaterThan(0.2);
    }, 60_000);
  }

  it('a coupling that never lets its axle go keeps to one share as well', () => {
    for (const id of [YARIS, C4] as const) {
      const w = new Watched(id);
      const late = w.drive(30, { throttle: 0.2, road: w.ice, grade: 0.09 }).filter((s) => s.t > 20);
      expect(swing(late), id).toBeLessThan(0.02);
    }
  }, 60_000);

  it('the driven axle still spins for a moment before the coupling is there', () => {
    for (const id of LETS_GO) {
      const w = new Watched(id);
      const run = w.drive(14, { throttle: 0.2, road: w.ice, grade: 0.06 });
      const at = run.findIndex((s) => s.holdNm > 50);
      expect(Math.max(...run.slice(0, at + 1).map((s) => s.spin)), id).toBeGreaterThan(0.2);
      expect(Math.max(...run.filter((s) => s.t > 10).map((s) => s.spin)), id).toBeLessThan(0.1);
    }
  }, 60_000);

  it('in each of the car’s modes, whose pedal and thresholds are others', () => {
    for (const id of LETS_GO) {
      for (const mode of driveModesOfCar(id)!.modes) {
        const w = new Watched(id);
        w.car.setMode(mode);
        const run = w.drive(24, { throttle: 0.2, road: w.ice, grade: 0.06 });
        expect(grabs(run), `${id} ${mode.id}`).toBeLessThanOrEqual(1);
        expect(swing(run.filter((s) => s.t > SETTLED_S)), `${id} ${mode.id}`).toBeLessThan(0.02);
      }
    }
  }, 60_000);
});

describe('pulling away on the hill', () => {
  it('the brakes hold a car with a coupling no longer than its drive needs to beat the hill, ice or not', () => {
    for (const id of LETS_GO) {
      const w = new Watched(id);
      const run = w.drive(1, { throttle: 0.2, road: w.ice, grade: 0.06 });
      expect(run.at(-1)!.v, id).toBeGreaterThan(0.5);
      expect(Math.min(...run.map((s) => s.v)), id).toBeGreaterThan(-0.1);
    }
  }, 60_000);

  it('the car settles at the held engine speed without its pull ever falling away', () => {
    for (const id of PAIR_CARS) {
      for (const throttle of [0.2, 0.5, 1]) {
        const car = pairCar(id);
        car.apply({ throttle, road: 'dry', grade: 0.06 });
        car.go(true);
        const pull: number[] = [];
        for (let t = 0; t < 14; t += DT) {
          car.advance(Seconds(DT));
          const { frontN, rearN } = car.readings();
          pull.push(frontN + rearN);
        }
        const what = `${id}, pedal ${throttle}`;
        const settled = pull.at(-1)!;
        expect(Math.min(...pull.slice(pull.indexOf(Math.max(...pull)))) / settled, what).toBeGreaterThan(0.65);
      }
    }
  }, 120_000);
});

describe('letting go', () => {
  it('a dry road at a steady speed is driven on one axle, and the plates open by degrees', () => {
    for (const id of LETS_GO) {
      const w = new Watched(id);
      // The foot brings the axle in, then eases off.
      expect(w.drive(6, { throttle: 0.5, road: 'dry', grade: 0.06 }).at(-1)!.holdNm, id).toBeGreaterThan(200);
      const eased = w.drive(8, { throttle: 0.2, road: 'dry', grade: 0.06 });
      const [last] = eased.slice(-1);
      expect(last!.holdNm, id).toBe(0);
      expect(last!.own, id).toBeCloseTo(1, 2);
      const from = eased.findIndex((s) => s.t > 6 + 1.1);
      const lag = eased[from + Math.round(RELEASE_LAG_S / DT)]!.holdNm / eased[from]!.holdNm;
      expect(lag, id).toBeCloseTo(Math.exp(-1), 1);
    }
  }, 60_000);

  it('off the ice the axle is let go again: the hill becomes flat, or the road dry', () => {
    for (const id of LETS_GO) {
      for (const then of [{ road: 'ice' as const, grade: 0 }, { road: 'dry' as const, grade: 0.06 }]) {
        const w = new Watched(id);
        expect(w.drive(12, { throttle: 0.2, road: w.ice, grade: 0.06 }).at(-1)!.holdNm, id).toBeGreaterThan(50);
        const after = w.drive(8, { throttle: 0.2, road: then.road === 'ice' ? w.ice : 'dry', grade: then.grade }).slice(-50);
        for (const s of after) expect([s.holdNm, Math.round(100 * s.own)], `${id} ${then.road}`).toEqual([0, 100]);
      }
    }
  }, 60_000);
});
