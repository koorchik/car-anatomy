import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { G, Metres, MetresPerS, Millimetres, Newtons, NewtonSecondsPerMetre, RAD_PER_DEG, Radians, Seconds, SlipRatio, WheelRadPerS } from '../src/shared/units.ts';
import { drivingMassKg, type CarRecord } from '../src/vehicle/car.ts';
import {
  brushAdhesionShare,
  brushForce,
  inclinationOf,
  lateralPeakN,
  longitudinalOf,
  longitudinalPeakN,
  mfEval,
  mfForces,
  newMfForces,
  newTyreForces,
  newTyreState,
  sigmaAlpha,
  sigmaKappa,
  staticWheelLoadN,
  stepTyre,
  tyreAt,
  tyreFor,
  type Tyre,
  type TyreLongForce,
} from '../src/vehicle/tyre.ts';
import { BRUSH_SLIP_STIFFNESS, MF_185_80R14, PEAK_OVER_MU, SEDAN_PAC02, TYRE_FILES, TYRE_SETS, type MfSet } from '../src/vehicle/tyre-data.ts';
import { TRACK_TYRE_IDS, TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import { aligningPeak, camberNumbers, frictionEnvelope, lateralPeak, toeNumbers, tyrePoint } from '../src/vehicle/tyre-curves.ts';
import { contactPatch, shearAt, slidesAt } from '../src/vehicle/tyre-patch.ts';
import { decodeSidewall, isInchSize, LOAD_INDEX_KG, SPEED_SYMBOL_KMH } from '../src/vehicle/tyre-sidewall.ts';
import { outerDiameterM, parseTyreSize } from '../src/vehicle/tyre-size.ts';

const o = newMfForces();

/** Name = value pairs of a .tir file, as the text gives them. */
function readTir(name: string): Map<string, number> {
  const text = readFileSync(join(import.meta.dirname, 'fixtures', 'chrono-tyres', name), 'utf8');
  const out = new Map<string, number>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z][A-Z_0-9]*)\s*=\s*([-+0-9.eE]+)\s*(?:\$.*)?$/.exec(line);
    if (m) out.set(m[1]!, Number(m[2]));
  }
  return out;
}

/** Coefficients the files carry that the site does not use: Mx, My, gyroscopic torque, belt, effective radius. */
const UNUSED = /^(QSX\d+|QSY\d+|QTZ1|MBELT|BREFF|DREFF|FREFF)$/;
const COEFFICIENT = /^(P[CDEKHVT][XY]\d+|Q[BCDEHS][XYZ]\d+|R[BCEHV][XY]\d+|SSZ\d+|QTZ1|MBELT)$/;

/** Largest |F| along the slip angle in one direction, by a scan of `steps` steps of `stepRad` (0.005° up to 30°). */
function peakFy(p: MfSet, fz: number, gamma: number, sign: 1 | -1, stepRad = 0.005 * RAD_PER_DEG, steps = 6000): number {
  let best = 0;
  for (let i = 1; i <= steps; i++) {
    mfEval(p, SlipRatio(0), Radians(sign * i * stepRad), Radians(gamma), Newtons(fz), 1, o);
    if (Math.abs(o.fy) > Math.abs(best)) best = o.fy;
  }
  return best;
}

function peakFx(p: MfSet, fz: number, sign: 1 | -1): number {
  let best = 0;
  for (let i = 1; i <= 5000; i++) {
    mfEval(p, SlipRatio(sign * i * 1e-4), Radians(0), Radians(0), Newtons(fz), 1, o);
    if (Math.abs(o.fx) > Math.abs(best)) best = o.fx;
  }
  return best;
}

const meanPeakMuY = (p: MfSet, fz: number): number => (Math.abs(peakFy(p, fz, 0, 1)) + Math.abs(peakFy(p, fz, 0, -1))) / 2 / fz;
const meanPeakMuX = (p: MfSet, fz: number): number => (Math.abs(peakFx(p, fz, 1)) + Math.abs(peakFx(p, fz, -1))) / 2 / fz;

/** The cars of the oil-on-track page, whose lap the fitted tyre must agree with. */
const LAP_CARS: CarRecord[] = SUMP_CARS.map((c) => CARS[c.car!]);

describe('MF sets against the Chrono files', () => {
  const sedan = readTir('Sedan_Pac02Tire.tir');
  const classic = readTir('mf_185_80R14.tir');

  it('copies mf_185_80R14 number for number', () => {
    for (const [key, value] of Object.entries(MF_185_80R14)) {
      expect(classic.has(key), key).toBe(true);
      expect(value, key).toBe(classic.get(key));
    }
  });

  it('copies Sedan_Pac02Tire number for number, with the combined-slip terms of mf_185_80R14 and 0 where absent', () => {
    for (const [key, value] of Object.entries(SEDAN_PAC02)) {
      if (key.startsWith('R')) expect(value, key).toBe(classic.get(key));
      else expect(value, key).toBe(sedan.get(key) ?? 0);
    }
    expect([...sedan.keys()].filter((k) => k.startsWith('R'))).toEqual(['RIM_RADIUS', 'RIM_WIDTH']);
  });

  it('leaves out only the coefficients the site does not use', () => {
    for (const file of [sedan, classic]) {
      for (const key of file.keys()) {
        if (!COEFFICIENT.test(key) || UNUSED.test(key)) continue;
        expect(key in MF_185_80R14, key).toBe(true);
      }
      // Scaling factors other than the three the fit sets are 1 in both files.
      for (const [key, value] of file) if (/^L[A-Z]+$/.test(key) && !['LFZO', 'LMUX', 'LMUY', 'LONGVL'].includes(key)) expect(value, key).toBe(1);
    }
  });

  it('agrees with the vertical data of the same files', () => {
    expect(TYRE_FILES['sedan-pac02'].ktNm).toBe(sedan.get('VERTICAL_STIFFNESS'));
    expect(TYRE_FILES['sedan-pac02'].freeRadiusM).toBe(SEDAN_PAC02.UNLOADED_RADIUS);
    expect(TYRE_FILES['mf-185-80r14'].ktNm).toBe(classic.get('VERTICAL_STIFFNESS'));
    expect(TYRE_FILES['mf-185-80r14'].freeRadiusM).toBe(MF_185_80R14.UNLOADED_RADIUS);
  });

  it('takes the street and classic sets as published and derives only the illustrative two', () => {
    expect(TYRE_SETS.street).toBe(SEDAN_PAC02);
    expect(TYRE_SETS.classic).toBe(MF_185_80R14);
    expect(TYRE_SETS.semi.PKY1 / SEDAN_PAC02.PKY1).toBeCloseTo(1.3, 12);
    expect(TYRE_SETS.slick.PKY1 / SEDAN_PAC02.PKY1).toBeCloseTo(2, 12);
    // Neither loses grip with load faster than the measured tyre.
    expect(TYRE_SETS.slick.PDY2).toBe(SEDAN_PAC02.PDY2);
    expect(TYRE_SETS.slick.PDX2).toBe(SEDAN_PAC02.PDX2);
  });
});

describe('the research numbers, same coefficients (docs/research/suspensions.md §13.1)', () => {
  // The research evaluated the file's FNOMIN without LFZO for the peaks and the camber split, with LFZO for E_y.
  const flat: MfSet = { ...SEDAN_PAC02, LFZO: 1 };

  it('peaks 5268 and 4906 N in the two directions at 4850 N: PVY1 and PHY1 tilt the curve', () => {
    expect(peakFy(flat, 4850, 0, -1)).toBeCloseTo(5268, -0.5);
    expect(peakFy(flat, 4850, 0, 1)).toBeCloseTo(-4906, -0.5);
  });

  it('a wheel leaning towards the force gains 1.4 % of peak, leaning away loses 0.9 % (sign of KIT 2006)', () => {
    // Fy > 0 (to the left) comes from α < 0; γ = −2° leans the top to the left, into the force. The research scanned
    // α in 0.0005 rad steps up to 0.2 rad.
    const scan = (gamma: number): number => peakFy(flat, 4850, gamma, -1, 0.0005, 399);
    expect(scan(-2 * RAD_PER_DEG) / scan(0) - 1).toBeCloseTo(0.014, 3);
    expect(scan(2 * RAD_PER_DEG) / scan(0) - 1).toBeCloseTo(-0.0085, 3);
    // Leaning away moves the peak to 12.8°, past that scan: over the whole range the loss is 0.7 %.
    expect(peakFy(flat, 4850, 2 * RAD_PER_DEG, -1) / peakFy(flat, 4850, 0, -1) - 1).toBeCloseTo(-0.0072, 3);
    expect(peakFy(flat, 4850, -2 * RAD_PER_DEG, -1) / peakFy(flat, 4850, 0, -1) - 1).toBeCloseTo(0.014, 3);
  });

  it('the camber effect comes from the S_Vy shift, not from PDY3', () => {
    const split = (p: MfSet): number => (peakFy(p, 4850, -2 * RAD_PER_DEG, -1) - peakFy(p, 4850, 2 * RAD_PER_DEG, -1)) / peakFy(p, 4850, 0, -1);
    const full = split(flat);
    const noShift = split({ ...flat, PVY3: 0, PVY4: 0 });
    expect(Math.abs(noShift)).toBeLessThan(0.2 * Math.abs(full));
    // PDY3 alone: (1 − PDY3·γ²) raises μ by 0.35 % at 2° with the file's negative PDY3, and the peak of the whole
    // curve moves by about that, either way the wheel leans.
    expect(-SEDAN_PAC02.PDY3 * (2 * RAD_PER_DEG) ** 2).toBeCloseTo(0.0035, 4);
    for (const gamma of [-2 * RAD_PER_DEG, 2 * RAD_PER_DEG]) {
      for (const sign of [1, -1] as const) {
        const gain = peakFy(flat, 4850, gamma, sign) / peakFy({ ...flat, PDY3: 0 }, 4850, gamma, sign) - 1;
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThan(0.005);
      }
    }
  });

  it('E_y stays at or below 1 from −5° to +3.5° over the file loads; at +5° and 10 kN it reaches 1.31', () => {
    let worst = -Infinity;
    for (let gd = -5; gd <= 3.5; gd += 0.5) {
      for (let fz = 225; fz <= 10125; fz += 100) {
        for (const s of [1, -1]) {
          mfEval(SEDAN_PAC02, SlipRatio(0), Radians(s * 0.05), Radians(gd * RAD_PER_DEG), Newtons(fz), 1, o);
          worst = Math.max(worst, o.eyRaw);
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(1);
    mfEval(SEDAN_PAC02, SlipRatio(0), Radians(-0.05), Radians(5 * RAD_PER_DEG), Newtons(10125), 1, o);
    expect(o.eyRaw).toBeCloseTo(1.31, 2);
    expect(o.ey).toBe(1);
  });

  it('past the camber range the clamp keeps the side force monotonic up to its peak', () => {
    for (const gd of [5, 8, -8]) {
      for (const sign of [1, -1] as const) {
        // The force against the slip, −sign·Fy, from α = 0 to 30°: it must not dip before its largest value.
        const f: number[] = [];
        for (let i = 0; i <= 6000; i++) {
          mfEval(SEDAN_PAC02, SlipRatio(0), Radians(sign * i * 0.005 * RAD_PER_DEG), Radians(gd * RAD_PER_DEG), Newtons(10000), 1, o);
          f.push(-sign * o.fy);
        }
        const top = f.indexOf(Math.max(...f));
        for (let i = 1; i <= top; i++) expect(f[i]! - f[i - 1]!, `${gd}° ${sign}`).toBeGreaterThanOrEqual(-1e-9);
      }
    }
  });

  it('with one flat nominal load μ would follow the car mass: Camaro 0.993, Cayman 1.030 (1.027 and 1.057 without LFZO)', () => {
    const rel = (p: MfSet, kg: number): number => lateralPeakN(p, Newtons((kg * G) / 4)) / ((kg * G) / 4) / p.PDY1;
    expect(rel(SEDAN_PAC02, 1670)).toBeCloseTo(0.993, 3);
    expect(rel(SEDAN_PAC02, 1320)).toBeCloseTo(1.03, 3);
    expect(rel(flat, 1670)).toBeCloseTo(1.027, 3);
    expect(rel(flat, 1320)).toBeCloseTo(1.057, 3);
  });
});

describe('the tyre fitted to a car', () => {
  it('centres the set on each oil-page car and gives there the lap μ across and the peak a whole car holds along', () => {
    expect(LAP_CARS.length).toBe(SUMP_CARS.length);
    for (const car of LAP_CARS) {
      const load = (drivingMassKg(car) * G) / 4;
      expect(staticWheelLoadN(car)).toBeCloseTo(load, 9);
      for (const id of TRACK_TYRE_IDS) {
        const tyre = tyreFor(car, id);
        expect(tyre.set.LFZO * tyre.set.FNOMIN, `${car.id} ${id}`).toBeCloseTo(load, 6);
        expect(Math.abs(meanPeakMuY(tyre.set, load) / TYRES[id].mu - 1), `${car.id} ${id} across`).toBeLessThan(0.005);
        expect(Math.abs(meanPeakMuX(tyre.set, load) / (TYRES[id].mu * PEAK_OVER_MU[id].along) - 1), `${car.id} ${id} along`).toBeLessThan(0.005);
        expect(lateralPeakN(tyre.set, Newtons(load)) / load).toBeCloseTo(TYRES[id].mu, 12);
        expect(longitudinalOf(tyre).peakMu(Newtons(load))).toBeCloseTo(TYRES[id].mu * PEAK_OVER_MU[id].along, 12);
      }
    }
  });

  it('loses 0.5–1 % of the summed peak at rest to the weight split, and no more', () => {
    for (const car of LAP_CARS) {
      const tyre = tyreFor(car);
      const m = drivingMassKg(car);
      const front = (m * G * car.body.frontShare) / 2;
      const rear = (m * G * (1 - car.body.frontShare)) / 2;
      const sum = 2 * (lateralPeakN(tyre.set, Newtons(front)) + lateralPeakN(tyre.set, Newtons(rear)));
      const share = sum / (tyre.mu * m * G);
      expect(share, car.id).toBeGreaterThanOrEqual(0.99);
      expect(share, car.id).toBeLessThanOrEqual(1);
      // The loss is the convexity of μ(F_z): 1 + (PDY2/PDY1)·(2·share − 1)².
      const d = 2 * car.body.frontShare - 1;
      expect(share).toBeCloseTo(1 + (SEDAN_PAC02.PDY2 / SEDAN_PAC02.PDY1) * d * d, 9);
    }
  });

  it('gives the street tyre a cornering stiffness of 10–25 per radian per load', () => {
    for (const car of LAP_CARS) {
      const tyre = tyreFor(car, 'street');
      mfEval(tyre.set, SlipRatio(0), Radians(0), Radians(0), tyre.wheelLoadN, 1, o);
      expect(-o.ky / tyre.wheelLoadN).toBeGreaterThan(10);
      expect(-o.ky / tyre.wheelLoadN).toBeLessThan(25);
    }
  });

  it('puts the M3 E30 on the classic tyre at μ 0.8', () => {
    const e30 = CARS['bmw-m3-e30'];
    const tyre = tyreFor(e30);
    expect(tyre.id).toBe('classic');
    expect(meanPeakMuY(tyre.set, tyre.wheelLoadN)).toBeCloseTo(0.8, 3);
  });

  it('gains grip with load less than in proportion', () => {
    for (const id of ['classic', 'street', 'semi', 'slick'] as TyreId[]) {
      const tyre = tyreAt(id, Newtons(3500));
      const one = Math.abs(peakFy(tyre.set, 3500, 0, -1));
      const two = Math.abs(peakFy(tyre.set, 7000, 0, -1));
      expect(two, id).toBeLessThan(2 * one);
      expect(two, id).toBeGreaterThan(one);
    }
  });

  it('refuses a load that is not positive', () => {
    expect(() => tyreAt('street', Newtons(0))).toThrow();
  });
});

describe('signs, mirror and combined slip', () => {
  const tyre = tyreAt('street', Newtons(4000));
  const p = tyre.set;

  it('pushes against the sliding, drives with positive slip and aligns the wheel with its path', () => {
    mfEval(p, SlipRatio(0), Radians(3 * RAD_PER_DEG), Radians(0), Newtons(4000), 1, o);
    expect(o.fy).toBeLessThan(0);
    expect(o.mz).toBeGreaterThan(0);
    mfEval(p, SlipRatio(0.05), Radians(0), Radians(0), Newtons(4000), 1, o);
    expect(o.fx).toBeGreaterThan(0);
    mfEval(p, SlipRatio(-0.05), Radians(0), Radians(0), Newtons(4000), 1, o);
    expect(o.fx).toBeLessThan(0);
    // Camber thrust: a positive inclination (top to the right) pushes to the right.
    mfEval(p, SlipRatio(0), Radians(0), Radians(2 * RAD_PER_DEG), Newtons(4000), 1, o);
    const leaning = o.fy;
    mfEval(p, SlipRatio(0), Radians(0), Radians(0), Newtons(4000), 1, o);
    expect(leaning).toBeLessThan(o.fy);
  });

  it('mirrors the right tyre exactly: Fy_R(α, γ) = −Fy_L(−α, −γ)', () => {
    const l = newMfForces();
    const r = newMfForces();
    for (const k of [-0.2, -0.03, 0, 0.01, 0.1]) {
      for (const a of [-0.2, -0.02, 0, 0.004, 0.15]) {
        for (const g of [-0.05, 0, 0.03]) {
          mfForces(p, 'right', SlipRatio(k), Radians(a), Radians(g), Newtons(4100), 1, r);
          mfForces(p, 'left', SlipRatio(k), Radians(-a), Radians(-g), Newtons(4100), 1, l);
          expect(r.fy).toBe(-l.fy);
          expect(r.mz).toBe(-l.mz);
          expect(r.fx).toBe(l.fx);
        }
      }
    }
    // A car with equal camber on both sides corners the same both ways.
    const left = newMfForces();
    const right = newMfForces();
    const gL = inclinationOf('left', Radians(-2 * RAD_PER_DEG));
    const gR = inclinationOf('right', Radians(-2 * RAD_PER_DEG));
    mfForces(p, 'left', SlipRatio(0), Radians(4 * RAD_PER_DEG), gL, Newtons(4000), 1, left);
    mfForces(p, 'right', SlipRatio(0), Radians(4 * RAD_PER_DEG), gR, Newtons(4000), 1, right);
    const turnA = left.fy + right.fy;
    mfForces(p, 'left', SlipRatio(0), Radians(-4 * RAD_PER_DEG), gL, Newtons(4000), 1, left);
    mfForces(p, 'right', SlipRatio(0), Radians(-4 * RAD_PER_DEG), gR, Newtons(4000), 1, right);
    expect(left.fy + right.fy).toBeCloseTo(-turnA, 9);
  });

  it('negative camber helps the outer wheel of a turn on either side', () => {
    for (const side of ['left', 'right'] as const) {
      // Outer wheel: a left wheel in a right turn pushes to the right (Fy < 0, α > 0); the right wheel the other way.
      const sign = side === 'left' ? 1 : -1;
      const peak = (camber: number): number => {
        let best = 0;
        for (let i = 1; i <= 4000; i++) {
          mfForces(p, side, SlipRatio(0), Radians(sign * i * 0.005 * RAD_PER_DEG), inclinationOf(side, Radians(camber)), Newtons(4000), 1, o);
          best = Math.max(best, Math.abs(o.fy));
        }
        return best;
      };
      expect(peak(-2 * RAD_PER_DEG), side).toBeGreaterThan(peak(0));
      expect(peak(2 * RAD_PER_DEG), side).toBeLessThan(peak(0));
    }
  });

  it('reduces to pure slip when the other slip is zero', () => {
    for (const a of [-0.1, 0.02, 0.2]) {
      mfEval(p, SlipRatio(0), Radians(a), Radians(0.01), Newtons(3800), 1, o);
      expect(o.fy).toBe(o.fy0);
    }
    for (const k of [-0.1, 0.02, 0.2]) {
      mfEval(p, SlipRatio(k), Radians(0), Radians(0), Newtons(3800), 1, o);
      expect(o.fx).toBeCloseTo(o.fx0, 12);
    }
  });

  it('keeps the combined force near the friction ellipse on every set, dry to snow', () => {
    for (const id of ['classic', 'street', 'semi', 'slick'] as TyreId[]) {
      for (const load of [3200, 4100]) {
        const set = tyreAt(id, Newtons(load)).set;
        for (const mu of [1, 0.6, 0.3]) {
          // On snow only the bulge is checked: deep in the slide the pure curves themselves fall below their peaks.
          let lo = Infinity;
          let hi = -Infinity;
          for (const ad of [0.5, 1, 2, 3, 4, 6, 8, 10, 12, 15, -1, -2, -4, -6, -8, -12]) {
            // The envelope for this slip angle: the largest resultant over κ, against the pure peaks.
            let env = 0;
            for (let k = -0.4; k <= 0.4001; k += 0.0025) {
              mfEval(set, SlipRatio(k), Radians(ad * RAD_PER_DEG), Radians(0), Newtons(load), mu, o);
              env = Math.max(env, Math.hypot(o.fx / o.dx, o.fy / o.dy));
            }
            lo = Math.min(lo, env);
            hi = Math.max(hi, env);
          }
          if (mu >= 0.6) expect(lo, `${id} ${load} μ ${mu}`).toBeGreaterThan(0.85);
          expect(hi, `${id} ${load} μ ${mu}`).toBeLessThan(1.05);
        }
      }
    }
  });

  it('never pushes along the sliding under combined slip, dry to ice', () => {
    // Friction opposes the sliding: Fx has the sign of κ and Fy the sign of −α, however deep the slide. Slips from
    // 0.02 and 1° keep the files' small zero-slip shifts out of it.
    for (const id of ['classic', 'street', 'semi', 'slick'] as TyreId[]) {
      const set = tyreAt(id, Newtons(4000)).set;
      for (const mu of [1, 0.6, 0.3, 0.1]) {
        for (const k of [-1, -0.2, -0.05, -0.02, 0.02, 0.05, 0.2, 0.5, 1.5]) {
          for (const ad of [1, 3, 8, 20, 45, 60, -1, -8, -45]) {
            mfEval(set, SlipRatio(k), Radians(ad * RAD_PER_DEG), Radians(0), Newtons(4000), mu, o);
            expect(Math.sign(k) * o.fx, `${id} μ ${mu} κ ${k} α ${ad}°`).toBeGreaterThanOrEqual(0);
            expect(Math.sign(ad) * o.fy, `${id} μ ${mu} κ ${k} α ${ad}°`).toBeLessThanOrEqual(0);
          }
        }
      }
    }
  });

  it('lets a locked wheel keep most of its sliding force at a small slip angle, the same share on any surface', () => {
    // A sliding patch rubs with much the same friction whichever way it slides, so up to 20° the force of a locked wheel
    // stays near its pure sliding force at κ = −1. A slippery road scales the forces, not the shape of the combined
    // curve, so the share is the dry one: the weights' slips are normalised by μ like the pure curves' (similarity).
    for (const id of ['classic', 'street', 'slick'] as TyreId[]) {
      const set = tyreAt(id, Newtons(4000)).set;
      const share = (mu: number, ad: number): number => {
        mfEval(set, SlipRatio(-1), Radians(0), Radians(0), Newtons(4000), mu, o);
        const pure = Math.abs(o.fx);
        mfEval(set, SlipRatio(-1), Radians(ad * RAD_PER_DEG), Radians(0), Newtons(4000), mu, o);
        return Math.hypot(o.fx, o.fy) / pure;
      };
      for (const ad of [2, 5, 10, 20]) {
        const dry = share(1, ad);
        expect(dry, `${id} α ${ad}°`).toBeGreaterThan(0.69);
        for (const mu of [0.6, 0.3, 0.1]) expect(Math.abs(share(mu, ad) - dry), `${id} μ ${mu} α ${ad}°`).toBeLessThan(0.02);
      }
    }
  });

  it('peaks the aligning moment before the side force, on a trail of about a sixth of the patch', () => {
    for (const id of ['classic', 'street'] as TyreId[]) {
      const set = tyreAt(id, Newtons(4000)).set;
      let fyPeak = 0;
      let fyAt = 0;
      let mzPeak = 0;
      let mzAt = 0;
      for (let i = 1; i <= 3000; i++) {
        const a = i * 0.005 * RAD_PER_DEG;
        mfEval(set, SlipRatio(0), Radians(a), Radians(0), Newtons(4000), 1, o);
        if (Math.abs(o.fy) > fyPeak) [fyPeak, fyAt] = [Math.abs(o.fy), a];
        if (o.mz > mzPeak) [mzPeak, mzAt] = [o.mz, a];
      }
      expect(mzAt, id).toBeLessThan(fyAt / 2);
      mfEval(set, SlipRatio(0), Radians(0.002), Radians(0), Newtons(4000), 1, o);
      const [f1, m1] = [o.fy, o.mz];
      mfEval(set, SlipRatio(0), Radians(-0.002), Radians(0), Newtons(4000), 1, o);
      const trail = -(m1 - o.mz) / (f1 - o.fy);
      expect(trail, id).toBeGreaterThan(0.02);
      expect(trail, id).toBeLessThan(0.06);
    }
  });
});

describe('the brush form', () => {
  it('has the slip stiffness of the MF set at its nominal load (10 %)', () => {
    for (const id of ['classic', 'street', 'semi', 'slick'] as TyreId[]) {
      const set = TYRE_SETS[id];
      const fz = set.LFZO * set.FNOMIN;
      mfEval(set, SlipRatio(0), Radians(0), Radians(0), Newtons(fz), 1, o);
      expect(Math.abs(BRUSH_SLIP_STIFFNESS[id] / (o.kx / fz) - 1), id).toBeLessThan(0.1);
    }
  });

  it('gives the same force as the MF at small slip (5 %)', () => {
    // Small: up to about 5 % of the full-slide slip 3μ/C (0.12–0.15 here). The brush is concave from zero slip, the MF
    // nearly straight, so by κ = 0.01 they part by 7 % on the street tyre.
    for (const id of ['classic', 'street', 'semi', 'slick'] as TyreId[]) {
      const tyre = tyreAt(id, Newtons(4000));
      const muFz = longitudinalPeakN(tyre.set, Newtons(4000));
      for (const k of [0.001, 0.0025, 0.005]) {
        // The odd part of the MF curve: the files' small shifts at zero slip (PHX1, PVX1) cancel.
        mfEval(tyre.set, SlipRatio(k), Radians(0), Radians(0), Newtons(4000), 1, o);
        const plus = o.fx;
        mfEval(tyre.set, SlipRatio(-k), Radians(0), Radians(0), Newtons(4000), 1, o);
        const mf = (plus - o.fx) / 2;
        const brush = brushForce(Newtons(BRUSH_SLIP_STIFFNESS[id] * 4000), muFz, SlipRatio(k));
        expect(Math.abs(brush / mf - 1), `${id} κ ${k}`).toBeLessThan(0.05);
      }
    }
  });

  it('slides fully at 3μF_z/C, where the adhesion zone has gone', () => {
    const c = 22 * 4000;
    const muFz = 4000;
    const full = (3 * muFz) / c;
    expect(brushForce(Newtons(c), Newtons(muFz), SlipRatio(full))).toBeCloseTo(muFz, 9);
    expect(brushForce(Newtons(c), Newtons(muFz), SlipRatio(-2 * full))).toBe(-muFz);
    expect(brushAdhesionShare(Newtons(c), Newtons(muFz), SlipRatio(0))).toBe(1);
    expect(brushAdhesionShare(Newtons(c), Newtons(muFz), SlipRatio(full / 2))).toBeCloseTo(0.5, 12);
    expect(brushAdhesionShare(Newtons(c), Newtons(muFz), SlipRatio(full))).toBe(0);
    // Monotonic up to the full slide.
    let last = 0;
    for (let s = 0; s <= full; s += full / 200) {
      const f = brushForce(Newtons(c), Newtons(muFz), SlipRatio(s));
      expect(f).toBeGreaterThanOrEqual(last - 1e-9);
      last = f;
    }
  });
});

describe('relaxation and low speed', () => {
  const dt = 1 / 3000;

  /** Time for the force to cover 63.2 % of a step in slip, from the force before the step. */
  function riseTime(tyre: Tyre, v: number, vy: number, omega: number, pick: 'fx' | 'fy'): number {
    const f = newTyreForces();
    const steady = newTyreState();
    for (let i = 0; i < 60000; i++) stepTyre(tyre, 'left', steady, WheelRadPerS(omega), Metres(0.33), MetresPerS(v), MetresPerS(vy), tyre.wheelLoadN, Radians(0), 1, Seconds(dt), f);
    const target = f[pick];
    const before = newTyreState();
    stepTyre(tyre, 'left', before, WheelRadPerS(v / 0.33), Metres(0.33), MetresPerS(v), MetresPerS(0), tyre.wheelLoadN, Radians(0), 1, Seconds(dt), f);
    const start = f[pick];
    const s = newTyreState();
    for (let i = 1; i < 60000; i++) {
      stepTyre(tyre, 'left', s, WheelRadPerS(omega), Metres(0.33), MetresPerS(v), MetresPerS(vy), tyre.wheelLoadN, Radians(0), 1, Seconds(dt), f);
      if ((f[pick] - start) / (target - start) >= 1 - Math.exp(-1)) return i * dt;
    }
    return NaN;
  }

  it('answers a step in slip angle or slip with a first-order lag of σ/v (5 %)', () => {
    const tyre = tyreAt('street', Newtons(4000));
    for (const v of [5, 20, 50]) {
      for (const deg of [0.2, 0.5]) {
        const t = riseTime(tyre, v, v * Math.tan(deg * RAD_PER_DEG), v / 0.33, 'fy');
        expect(Math.abs(t / (sigmaAlpha(tyre.set, Newtons(4000)) / v) - 1), `${v} m/s ${deg}°`).toBeLessThan(0.05);
      }
      const t = riseTime(tyre, v, 0, (v * 1.002) / 0.33, 'fx');
      expect(Math.abs(t / (sigmaKappa(tyre.set, Newtons(4000)) / v) - 1), `${v} m/s along`).toBeLessThan(0.05);
    }
  });

  it('settles at speed on the steady Magic Formula, peaks included, on both sides', () => {
    const tyre = tyreAt('street', Newtons(4000));
    const steady = newMfForces();
    const f = newTyreForces();
    for (const side of ['left', 'right'] as const) {
      for (const deg of [-11, -3, 2, 11]) {
        for (const k of [-0.1, 0, 0.05]) {
          const v = 25;
          const s = newTyreState();
          for (let i = 0; i < 6000; i++) stepTyre(tyre, side, s, WheelRadPerS((v * (1 + k)) / 0.33), Metres(0.33), MetresPerS(v), MetresPerS(v * Math.tan(deg * RAD_PER_DEG)), Newtons(4000), Radians(0.02), 1, Seconds(dt), f);
          mfForces(tyre.set, side, SlipRatio(k), Radians(deg * RAD_PER_DEG), Radians(0.02), Newtons(4000), 1, steady);
          expect(f.fx, `${side} ${deg}° κ ${k}`).toBeCloseTo(steady.fx, 3);
          expect(f.fy, `${side} ${deg}° κ ${k}`).toBeCloseTo(steady.fy, 3);
          expect(f.mz, `${side} ${deg}° κ ${k}`).toBeCloseTo(steady.mz, 4);
        }
      }
    }
  });

  /** A car on four tyres along the road: rear-wheel drive torque, a handbrake on the rear, a slope. */
  function drive(opts: { slope: number; handbrake: boolean; driveNm: number; v0: number; seconds: number }) {
    const m = 1500;
    const r = 0.33;
    const J = 1;
    const th = Math.atan(opts.slope);
    const fz = (m * G * Math.cos(th)) / 4;
    const tyre = longitudinalOf(tyreAt('street', Newtons((m * G) / 4)));
    const states = [{ u: Metres(0) }, { u: Metres(0) }, { u: Metres(0) }, { u: Metres(0) }];
    const omega = [0, 0, 0, 0].map(() => opts.v0 / r);
    const out: TyreLongForce = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
    let v = opts.v0;
    let x = 0;
    const xs: number[] = [];
    const fs: number[] = [];
    for (let i = 0; i < Math.round(opts.seconds / dt); i++) {
      let sum = 0;
      for (let w = 0; w < 4; w++) {
        tyre.step(states[w]!, WheelRadPerS(omega[w]!), Metres(r), MetresPerS(v), Newtons(fz), 1, Seconds(dt), out);
        sum += out.fx;
        const torque = w >= 2 ? opts.driveNm : 0;
        let next = omega[w]! + (dt * (torque - r * out.fx)) / (J + dt * r * out.dFxdOmega);
        if (opts.handbrake && w >= 2) {
          // Static friction of the brake: it holds the wheel still when it can stop it within the step.
          const capNm = 1500;
          next = Math.abs((J * next) / dt) <= capNm ? 0 : next - (Math.sign(next) * capNm * dt) / J;
        }
        omega[w] = next;
      }
      v += (dt * (sum - m * G * Math.sin(th))) / m;
      x += v * dt;
      xs.push(x);
      fs.push(sum);
    }
    return { xs, fs, v };
  }

  it('holds a car with the handbrake on a 10 % slope for 10 s, and a free car on the level does not creep', () => {
    const slope = drive({ slope: 0.1, handbrake: true, driveNm: 0, v0: 0, seconds: 11 });
    const settled = slope.xs[Math.round(1 / dt)]!;
    // It settles on the carcass deflection of the two braked tyres, a few millimetres, then stays.
    expect(Math.abs(settled)).toBeLessThan(0.01);
    expect(Math.abs(slope.xs.at(-1)! - settled)).toBeLessThan(0.001);
    // On the level a parked tyre makes no force: the files' zero-slip shifts need rolling (lowSpeedShare).
    const level = drive({ slope: 0, handbrake: false, driveNm: 0, v0: 0, seconds: 10 });
    expect(level.xs.at(-1)).toBe(0);
  });

  it('pulls away from standstill without NaN and creeps at 0.5 m/s without shaking', () => {
    const launch = drive({ slope: 0, handbrake: false, driveNm: 500, v0: 0, seconds: 1.5 });
    expect(launch.fs.every(Number.isFinite)).toBe(true);
    expect(launch.v).toBeGreaterThan(2);
    // Creep up a 2 % slope at 0.5 m/s with the drive torque that balances it.
    const m = 1500;
    const hold = ((m * G * Math.sin(Math.atan(0.02))) / 2) * 0.33;
    const creep = drive({ slope: 0.02, handbrake: false, driveNm: hold, v0: 0.5, seconds: 2 });
    const tail = creep.fs.slice(Math.round(0.2 / dt));
    const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
    expect((Math.max(...tail) - Math.min(...tail)) / mean).toBeLessThan(0.01);
    expect(creep.v).toBeCloseTo(0.5, 3);
  });

  it('keeps no more deflection after a braked stop than the carcass spring holds at the friction limit', () => {
    // Four braked wheels held by static friction below 0.1 m/s, from 5 m/s. With the wheels locked the tyres slide to
    // the stop; once the car stands, the deflection springs it back. A carcass of K/σ holds the friction force D at
    // σ·D/K, so that is as far back as the car may come to rest, however hard it braked.
    const m = 1500;
    const r = 0.33;
    const fz = (m * G) / 4;
    const tyre = tyreAt('street', Newtons(fz));
    const long = longitudinalOf(tyre);
    mfEval(tyre.set, SlipRatio(0), Radians(0), Radians(0), Newtons(fz), 1, o);
    const limit = (sigmaKappa(tyre.set, Newtons(fz)) * longitudinalPeakN(tyre.set, Newtons(fz))) / o.kx;
    for (const brakeNm of [800, 3000]) {
      const states = [{ u: Metres(0) }, { u: Metres(0) }, { u: Metres(0) }, { u: Metres(0) }];
      const omega = [5 / r, 5 / r, 5 / r, 5 / r];
      const out: TyreLongForce = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
      let v = 5;
      let x = 0;
      let stop = NaN;
      for (let i = 0; i < Math.round(5 / dt); i++) {
        let sum = 0;
        for (let w = 0; w < 4; w++) {
          long.step(states[w]!, WheelRadPerS(omega[w]!), Metres(r), MetresPerS(v), Newtons(fz), 1, Seconds(dt), out);
          sum += out.fx;
          const next = omega[w]! - (dt * r * out.fx) / (1 + dt * r * out.dFxdOmega);
          omega[w] = Math.abs(next / dt) <= brakeNm ? 0 : next - Math.sign(next) * brakeNm * dt;
        }
        v += (dt * sum) / m;
        x += v * dt;
        if (Number.isNaN(stop) && v <= 0) stop = x;
      }
      expect(Math.abs(v), `${brakeNm} N·m`).toBeLessThan(1e-6);
      expect(stop - x, `${brakeNm} N·m`).toBeGreaterThan(0);
      expect(stop - x, `${brakeNm} N·m`).toBeLessThanOrEqual(limit * 1.001);
    }
  });

  it('keeps a wheel spinning on ice at standstill pulling the way it slides while its load rocks', () => {
    // The sliding bound follows σ(F_z); a damper on its moves flipped the force to −D (found by stage K2b).
    const tyre = tyreAt('classic', Newtons(3000));
    const s = newTyreState();
    const f = newTyreForces();
    for (let i = 0; i < 3000; i++) {
      const fz = 3000 * (1 + 0.1 * Math.sin(2 * Math.PI * 10 * i * dt));
      stepTyre(tyre, 'left', s, WheelRadPerS(30), Metres(0.3), MetresPerS(0.05), MetresPerS(0), Newtons(fz), Radians(0), 0.1, Seconds(dt), f);
      expect(f.fx, `step ${i}`).toBeGreaterThan(0);
      expect(f.fx).toBeLessThanOrEqual(longitudinalPeakN(tyre.set, Newtons(fz), 0, 0.1) * 1.000001);
    }
  });

  it('drops all force and deflection when the wheel leaves the road', () => {
    const tyre = tyreAt('street', Newtons(4000));
    const s = newTyreState();
    const f = newTyreForces();
    stepTyre(tyre, 'left', s, WheelRadPerS(70), Metres(0.33), MetresPerS(20), MetresPerS(1), Newtons(4000), Radians(0), 1, Seconds(dt), f);
    expect(s.uy).not.toBe(0);
    stepTyre(tyre, 'left', s, WheelRadPerS(70), Metres(0.33), MetresPerS(20), MetresPerS(1), Newtons(0), Radians(0), 1, Seconds(dt), f);
    expect([s.ux, s.uy, f.fx, f.fy, f.mz]).toEqual([0, 0, 0, 0, 0]);
  });

  it('gives the drivetrain the same force as the full tyre at zero slip angle', () => {
    const tyre = tyreAt('street', Newtons(4000));
    const long = longitudinalOf(tyre);
    const ls = { u: Metres(0) };
    const lf: TyreLongForce = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
    const s = newTyreState();
    const f = newTyreForces();
    for (let i = 0; i < 300; i++) {
      const omega = 60 + 5 * Math.sin(i / 20);
      long.step(ls, WheelRadPerS(omega), Metres(0.33), MetresPerS(20), Newtons(4000), 0.8, Seconds(dt), lf);
      stepTyre(tyre, 'left', s, WheelRadPerS(omega), Metres(0.33), MetresPerS(20), MetresPerS(0), Newtons(4000), Radians(0), 0.8, Seconds(dt), f);
      expect(lf.fx).toBe(f.fx);
      expect(lf.dFxdOmega).toBe(f.dFxdOmega);
    }
    // Its slope matches a finite difference of the step itself.
    const a = { u: ls.u };
    const b = { u: ls.u };
    const fa: TyreLongForce = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
    const fb: TyreLongForce = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
    long.step(a, WheelRadPerS(61), Metres(0.33), MetresPerS(20), Newtons(4000), 1, Seconds(dt), fa);
    long.step(b, WheelRadPerS(61.001), Metres(0.33), MetresPerS(20), Newtons(4000), 1, Seconds(dt), fb);
    expect((fb.fx - fa.fx) / 0.001 / fa.dFxdOmega).toBeCloseTo(1, 2);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Stage P11, the tyre scene: the sidewall code, the brush picture of the patch, and the numbers the scene quotes.

describe('the sidewall code', () => {
  it('reads 245/40 R18 97Y as the plan has it', () => {
    const c = decodeSidewall('245/40 R18 97Y')!;
    expect(c.size).toEqual({ widthMm: 245, aspect: 40, rimIn: 18, speed: '' });
    expect(c.construction).toBe('radial');
    expect(c.sidewallMm).toBe(98);
    expect(c.rimMm).toBeCloseTo(457.2, 6);
    expect(Math.round(c.outerDiameterMm)).toBe(653);
    expect(c.outerDiameterMm).toBeCloseTo(outerDiameterM(parseTyreSize('245/40 R18')) * 1000, 9);
    expect([c.loadIndex, c.loadKg, c.speedSymbol, c.speedKmh, c.speedAbove]).toEqual([97, 730, 'Y', 300, false]);
  });

  it('reads the other forms on a sidewall', () => {
    expect(decodeSidewall('245/40ZR18 (97Y)')).toMatchObject({ speedSymbol: '(Y)', speedKmh: 300, speedAbove: true, loadKg: 730 });
    expect(decodeSidewall('245/40 R18 97(Y)')).toMatchObject({ speedSymbol: '(Y)', speedAbove: true });
    expect(decodeSidewall('185/80-14')).toMatchObject({ construction: 'bias', loadIndex: null, speedSymbol: null });
    expect(decodeSidewall('185/80 D14 90T')).toMatchObject({ construction: 'bias', loadKg: 600, speedKmh: 190 });
    expect(decodeSidewall('6.50/80 B13')).toBeNull();
    expect(decodeSidewall('205/55 B16 91V')).toMatchObject({ construction: 'bias-belted', speedKmh: 240 });
    expect(decodeSidewall('P225/75R15 102S')).toMatchObject({ loadKg: 850, speedKmh: 180 });
    // Before 1991 the letter stood before the R: VR meant over 210 km/h, ZR over 240.
    expect(decodeSidewall('205/60 VR15')).toMatchObject({ speedSymbol: 'V', speedKmh: 210, speedAbove: true });
    expect(decodeSidewall('235/40 ZR19')).toMatchObject({ speedSymbol: 'Z', speedKmh: 240, speedAbove: true });
    expect(decodeSidewall('245/40 R18 97Y')).toEqual(decodeSidewall(' 245 / 40 r18 97y '));
    // What else is printed next to the size: a reinforced tyre's XL (the Focus ST's tyre in real_car_data.md is written
    // «235/40R-18 95Y XL»), and a van tyre's C with its single and dual load index.
    expect(decodeSidewall('235/40R-18 95Y XL')).toMatchObject({ size: { widthMm: 235, aspect: 40, rimIn: 18 }, loadKg: 690, speedKmh: 300 });
    expect(decodeSidewall('225/45 R17 94W RF')).toMatchObject({ loadKg: 670, speedKmh: 270 });
    expect(decodeSidewall('195/70 R15C 104/102R')).toMatchObject({ size: { widthMm: 195, rimIn: 15 }, loadIndex: 104, loadKg: 900, speedKmh: 170 });
    // Several marks after the indices, as shops list winter and run-flat tyres, and the slow symbols of a spare.
    expect(decodeSidewall('255/35 R19 96Y XL RF')).toMatchObject({ loadKg: 710, speedKmh: 300 });
    expect(decodeSidewall('205/55 R16 94H XL M+S')).toMatchObject({ loadKg: 670, speedKmh: 210 });
    expect(decodeSidewall('225/45 R17 94V XL 3PMSF')).toMatchObject({ loadKg: 670, speedKmh: 240 });
    expect(decodeSidewall('205/55 R16 91J')).toMatchObject({ speedSymbol: 'J', speedKmh: 100 });
    expect(decodeSidewall('205/55 R16 91K')).toMatchObject({ speedSymbol: 'K', speedKmh: 110 });
    // Marks of a carmaker's own version, run-flats, a high-load tyre and a temporary spare change none of the numbers.
    for (const code of ['295/35 ZR 21 (107Y) XL N0', '295/35 ZR21 (107Y) XL *', '295/35 ZR21 (107Y) XL AO', '295/35 ZR21 (107Y) XL RO1', 'HL 295/35 ZR21 (107Y)', '295/35 ZR21 (107Y) XL HL', '295/35 ZR21 (107Y) RFT', '295/35 ZR21 (107Y) SSR', '295/35 ZR21 (107Y) ZP DOT']) {
      expect(decodeSidewall(code), code).toMatchObject({ size: { widthMm: 295, aspect: 35, rimIn: 21 }, loadIndex: 107, speedSymbol: '(Y)', aspectAssumed: false });
    }
    expect(decodeSidewall('245/35R20 95Y XL MO')).toMatchObject({ loadIndex: 95 });
    expect(decodeSidewall('245/35R20 95Y XL MOE')).toMatchObject({ loadIndex: 95 });
    expect(decodeSidewall('195/50R15 82V RUNFLAT')).toMatchObject({ loadIndex: 82 });
    expect(decodeSidewall('T125/70D17 98M')).toMatchObject({ size: { widthMm: 125, aspect: 70, rimIn: 17 }, construction: 'bias', speedKmh: 130 });
    // Codes from before low profiles have no ratio: the decoder says it assumed one.
    expect(decodeSidewall('125 R15')).toMatchObject({ size: { widthMm: 125, rimIn: 15 }, aspectAssumed: true });
    expect(decodeSidewall('125 R15')!.size.aspect).toBeGreaterThanOrEqual(80);
    expect(decodeSidewall('125 R15')!.size.aspect).toBeLessThanOrEqual(82);
    expect(decodeSidewall('165R13 82T')).toMatchObject({ size: { widthMm: 165, rimIn: 13 }, aspectAssumed: true, loadIndex: 82 });
    expect(decodeSidewall('155 SR 13')).toMatchObject({ size: { widthMm: 155, rimIn: 13 }, aspectAssumed: true, speedSymbol: 'S' });
    // A size in inches is none of these, but the scene can say what it is.
    for (const inches of ['5.90-13', '6.50/80 B13', '31x10.50 R15', '31X10.50R15LT', '7.00 R16']) {
      expect(decodeSidewall(inches), inches).toBeNull();
      expect(isInchSize(inches), inches).toBe(true);
    }
    for (const other of ['abc', '245/40 R18 97Y extra', '24/40 R18', '125']) expect(isInchSize(other), other).toBe(false);
  });

  it('gives null, not an exception, for anything that is not a code', () => {
    for (const bad of ['', 'abc', '245/40', '245/40 R18 97Y extra', '24/40 R18', '245/40 R40', '245/40 R18 9', '245/40 R18 97Y SLX', '245/40 R18 CX']) expect(decodeSidewall(bad)).toBeNull();
  });

  it('has a load table that grows with the index and a speed table in order', () => {
    const lis = Object.keys(LOAD_INDEX_KG).map(Number).sort((a, b) => a - b);
    expect(lis[0]).toBe(50);
    expect(lis.at(-1)).toBe(130);
    for (let i = 1; i < lis.length; i++) expect(LOAD_INDEX_KG[lis[i]!]!).toBeGreaterThan(LOAD_INDEX_KG[lis[i - 1]!]!);
    // A step of the index is about 2.5 % of load all along (the table is a geometric series, rounded).
    for (let i = 1; i < lis.length; i++) expect(LOAD_INDEX_KG[lis[i]!]! / LOAD_INDEX_KG[lis[i - 1]!]!).toBeGreaterThan(1.01);
    const order = ['B', 'C', 'D', 'E', 'F', 'G', 'J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'U', 'H', 'V', 'W', 'Y'];
    for (let i = 1; i < order.length; i++) expect(SPEED_SYMBOL_KMH[order[i]!]!.kmh).toBeGreaterThan(SPEED_SYMBOL_KMH[order[i - 1]!]!.kmh);
  });
});

describe('the brush picture of the patch', () => {
  const tyre = tyreAt('street', Newtons(4000));
  const vertical = TYRE_FILES['sedan-pac02'];
  const patchAt = (alphaDeg: number, fz = 4000, kappa = 0, camberDeg = 0) =>
    contactPatch({ set: tyre.set, fz: Newtons(fz), alpha: Radians((alphaDeg * Math.PI) / 180), kappa: SlipRatio(kappa), camber: Radians((camberDeg * Math.PI) / 180), freeRadiusM: Metres(0.3266), ktNm: vertical.ktNm, widthM: Metres(0.196) });

  it('grows the sliding zone from the trailing edge as the slip angle grows', () => {
    let last = 1;
    for (const a of [0.5, 1, 2, 3, 4, 6, 8]) {
      const p = patchAt(a);
      expect(1 - p.adhesion).toBeGreaterThan(1 - last);
      last = p.adhesion;
      // Behind the boundary the tread slides, in front of it it sticks.
      expect(slidesAt(p.phi, p.adhesion + 0.01)).toBe(true);
      expect(slidesAt(p.phi, Math.max(0, p.adhesion - 0.01))).toBe(false);
    }
    expect(patchAt(0).adhesion).toBe(1);
    expect(patchAt(12).adhesion).toBe(0);
  });

  it('is the same tyre as the Magic Formula: same slope at small slip, same peak, full sliding near the MF peak', () => {
    const small = patchAt(0.3);
    const mf = tyrePoint(tyre.set, Newtons(4000), Radians((0.3 * Math.PI) / 180), SlipRatio(0), Radians(0)).fy - tyrePoint(tyre.set, Newtons(4000), Radians(0), SlipRatio(0), Radians(0)).fy;
    expect(small.forceN / mf).toBeCloseTo(1, 1);
    expect(patchAt(20).forceN).toBeCloseTo(lateralPeakN(tyre.set, Newtons(4000)), 6);
    // The brush slides all over within a degree of the angle where the MF peaks.
    let full = 0;
    for (let a = 0; a < 20 && !full; a += 0.05) if (patchAt(a).adhesion === 0) full = a;
    expect(Math.abs(full - lateralPeak(tyre.set, Newtons(4000)).alphaDeg)).toBeLessThan(1);
  });

  it('carries the camber thrust the Magic Formula gives a rolling wheel, the way it leans', () => {
    // Negative camber leans a left wheel's top towards the car, to its right, and the thrust pushes it right too.
    for (const camberDeg of [-5, -2, 2, 3.5]) {
      const p = patchAt(0, 4000, 0, camberDeg);
      const thrust = tyrePoint(tyre.set, Newtons(4000), Radians(0), SlipRatio(0), Radians(camberDeg * RAD_PER_DEG)).fy - tyrePoint(tyre.set, Newtons(4000), Radians(0), SlipRatio(0), Radians(0)).fy;
      expect(p.adhesion, `${camberDeg}°`).toBeLessThan(1);
      expect(p.dirY, `${camberDeg}°`).toBe(camberDeg < 0 ? -1 : 1);
      expect(p.forceN / Math.abs(thrust), `${camberDeg}°`).toBeCloseTo(1, 1);
    }
    // Leaning into the force adds to the slip angle's drag; leaning away takes from it.
    expect(patchAt(3, 4000, 0, -2).phi).toBeGreaterThan(patchAt(3).phi);
    expect(patchAt(3, 4000, 0, 2).phi).toBeLessThan(patchAt(3).phi);
  });

  it('drags the tread the way the force pulls it, and shears it no more than the friction parabola allows', () => {
    expect(patchAt(4).dirY).toBe(-1);
    expect(patchAt(0, 4000, 0.05).dirX).toBe(1);
    for (const phi of [0.2, 0.6, 1.2]) for (let xi = 0; xi <= 1; xi += 0.05) expect(shearAt(phi, xi)).toBeLessThanOrEqual(xi * (1 - xi) + 1e-12);
  });

  it('gets longer under load and shorter with more pressure, about as long as a real one', () => {
    expect(patchAt(4, 6000).lengthM).toBeGreaterThan(patchAt(4, 4000).lengthM);
    const p = patchAt(4);
    expect(p.deflectionM).toBeCloseTo(4000 / vertical.ktNm, 12);
    // The patch carries the load at about the tyre's pressure: F ≈ p·length·width, with the carcass taking a part and the
    // rounded ends another, so p·ℓ·b stands between the load and 1.6 of it. The chord of the free circle, used until
    // stage P2, is nearly twice as long.
    const box = p.lengthM * p.widthM * vertical.nominalBar * 1e5;
    expect(box / 4000).toBeGreaterThan(0.9);
    expect(box / 4000).toBeLessThan(1.6);
    expect(p.lengthM).toBeLessThan(0.6 * 2 * Math.sqrt(2 * 0.3266 * p.deflectionM - p.deflectionM ** 2));
  });
});

describe('the numbers of the tyre scene', () => {
  const tyre = tyreAt('street', Newtons(4000));

  it('shows load sensitivity on its four loads: twice the load makes less than twice the force', () => {
    const peaks = [2000, 4000, 6000, 8000].map((fz) => lateralPeak(tyre.set, Newtons(fz)).fy);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]!).toBeGreaterThan(peaks[i - 1]!);
    expect(peaks[1]!).toBeLessThan(2 * peaks[0]!);
    expect(peaks[3]!).toBeLessThan(2 * peaks[1]!);
    expect(peaks[3]! / peaks[0]!).toBeLessThan(3.5);
  });

  it('quotes camber as the plan does: about 0.05° of slip per degree, the peak up with a lean into the force', () => {
    const c = camberNumbers(tyre.set, Newtons(4000), 2);
    expect(c.slipPerCamber).toBeGreaterThan(0.03);
    expect(c.slipPerCamber).toBeLessThan(0.08);
    // Research §13.1: +1.4 % and −0.9 % on the file's own nominal load; ours is fitted to 4 kN.
    expect(c.gainPct).toBeGreaterThan(1);
    expect(c.gainPct).toBeLessThan(2);
    expect(c.lossPct).toBeLessThan(-0.4);
    expect(c.lossPct).toBeGreaterThan(-1.5);
  });

  it('peaks the aligning moment before the side force', () => {
    for (const fz of [2000, 4000, 8000]) expect(aligningPeak(tyre.set, Newtons(fz)).alphaDeg).toBeLessThan(lateralPeak(tyre.set, Newtons(fz)).alphaDeg);
  });

  it('gives toe a drag that grows with the square of the angle', () => {
    const one = toeNumbers(tyre.set, Newtons(4000), Millimetres(1), Metres(0.653));
    const two = toeNumbers(tyre.set, Newtons(4000), Millimetres(2), Metres(0.653));
    expect(one.perWheelDeg).toBeCloseTo(0.0439, 3);
    expect(one.scrubMmPerKm).toBeCloseTo(766, -1);
    expect(two.dragN / one.dragN).toBeCloseTo(4, 1);
  });

  it('draws a friction envelope that reaches both peaks', () => {
    const env = frictionEnvelope(tyre.set, Newtons(4000), Radians(0), 48);
    const maxFx = Math.max(...env.map(([fx]) => fx));
    const maxFy = Math.max(...env.map(([, fy]) => fy));
    expect(maxFx / longitudinalPeakN(tyre.set, Newtons(4000))).toBeCloseTo(1, 1);
    expect(maxFy / lateralPeakN(tyre.set, Newtons(4000))).toBeCloseTo(1, 1);
  });
});
