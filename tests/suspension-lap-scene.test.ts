// The lap scene (stage P10): its lap with transfer is the oil page's (the canonical lap since stage C3a), red friction
// circles come only from the point lap, the circles at rest are the fitted tyre's peak (the whole car holds the lap's μ),
// and the moments of the largest transfer are real, distinct places of the lap.

import { describe, expect, it } from 'vitest';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { momentKind, newWheelGrip, OVERFULL, wheelGrip, wheelGripAt } from '../src/suspension/lap-wheels.ts';
import { timeAtDistance } from '../src/vehicle/lap.ts';
import { TRACK_TYRE_IDS, TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import { G, Metres, MetresPerS, MetresPerS2 } from '../src/shared/units.ts';
import { lapSceneData, type LapSceneData } from '../src/ui/suspensions/lap-job.ts';
import type { CarId } from '../src/data/ids.ts';

const cache = new Map<string, LapSceneData>();
const data = (car: CarId, tyre: TyreId): LapSceneData => {
  const key = `${car}/${tyre}`;
  let d = cache.get(key);
  if (!d) {
    d = lapSceneData(car, tyre);
    cache.set(key, d);
  }
  return d;
};

const max = (a: ArrayLike<number>): number => {
  let m = -Infinity;
  for (let i = 0; i < a.length; i++) m = Math.max(m, a[i]!);
  return m;
};

describe('the lap scene', () => {
  it('has the cars of the oil page, each once, the Camaro first', () => {
    expect(new Set(SUMP_CARS.map((c) => c.car)).size).toBe(SUMP_CARS.length);
    expect(SUMP_CARS[0]!.car).toBe('chevrolet-camaro-ss-gen6');
  });

  it('shows the oil page\'s lap time for the lap with transfer, on every car and tyre', () => {
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const page = lapFor(designFromSpec(engineById(c.engineId)!), engineFacts(c.engineId) ?? null, c.vehicle, tyre);
        const d = data(c.car!, tyre);
        expect(d.transfer.trace.lapTime, `${c.car} ${tyre}`).toBe(page.lapTime);
        expect(d.point.trace.lapTime).not.toBe(d.transfer.trace.lapTime);
      }
    }
  });

  it('turns friction circles red only on the point lap', () => {
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const d = data(c.car!, tyre);
        expect(max(d.transfer.worst), `${c.car} ${tyre} with transfer`).toBeLessThanOrEqual(OVERFULL);
        // On the slicks, whose load sensitivity is illustrative and whose fitted peak is the highest, the point lap
        // may stay within a per cent of its circles.
        if (tyre !== 'slick') expect(max(d.point.worst), `${c.car} ${tyre} point`).toBeGreaterThan(OVERFULL);
      }
    }
  });

  it('keeps the limiting axle of the lap with transfer on its circles somewhere', () => {
    for (const c of SUMP_CARS) expect(max(data(c.car!, 'street').transfer.worst), c.car).toBeGreaterThan(0.99);
  });

  it('asks the outer wheel for the most on the point lap: it is the one over its circle', () => {
    const d = data('chevrolet-camaro-ss-gen6', 'street');
    const w = newWheelGrip();
    let checked = 0;
    for (let i = 0; i < d.point.trace.t.length; i++) {
      if (d.point.worst[i]! <= OVERFULL || Math.abs(d.point.trace.ay[i]!) < 0.5 * G) continue;
      wheelGripAt(d.gc, d.point.trace, i, 'load', w);
      // A left turn (a_y > 0) loads the right wheels, FR = 1 and RR = 3.
      const outer = d.point.trace.ay[i]! > 0 ? [1, 3] : [0, 2];
      expect(outer, `sample ${i}`).toContain(w.worstWheel);
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('shares an axle\'s force by the lap level\'s rule, and the shares add up to the axle', () => {
    const d = data('civic-type-r-fk8', 'semi');
    const grip = newWheelGrip();
    const load = newWheelGrip();
    for (let i = 0; i < d.transfer.trace.t.length; i += 37) {
      wheelGripAt(d.gc, d.transfer.trace, i, 'grip', grip);
      wheelGripAt(d.gc, d.transfer.trace, i, 'load', load);
      for (const k of [0, 2]) {
        expect(grip.fy[k]! + grip.fy[k + 1]!).toBeCloseTo(load.fy[k]! + load.fy[k + 1]!, 6);
        expect(grip.fx[k]! + grip.fx[k + 1]!).toBeCloseTo(load.fx[k]! + load.fx[k + 1]!, 6);
        // By the peaks both wheels of an axle work equally hard.
        expect(grip.usage[k]!).toBeCloseTo(grip.usage[k + 1]!, 9);
      }
    }
  });

  it('has the friction circles of every car at the fitted tyre\'s peak at rest, at or above the lap\'s μ', () => {
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const gc = data(c.car!, tyre).gc;
        expect(gc.tyres[0].mu, `${c.car} ${tyre}`).toBeGreaterThanOrEqual(TYRES[tyre].mu);
        const w = wheelGrip(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0), G, 'grip', newWheelGrip());
        for (let k = 0; k < 4; k++) {
          expect(Math.abs(w.dy[k]! / w.fz[k]! / gc.tyres[0].mu - 1), `${c.car} ${tyre}`).toBeLessThan(tyre === 'slick' ? 0.09 : 0.05);
          // Standing, the driven wheels only hold the rolling resistance.
          expect(w.usage[k]!).toBeLessThan(0.03);
        }
      }
    }
  });

  it('finds three moments of the largest transfer in three sectors, far apart, the largest first', () => {
    for (const c of SUMP_CARS) {
      const d = data(c.car!, 'street');
      for (const lap of [d.point, d.transfer]) {
        const m = lap.moments;
        expect(m).toHaveLength(3);
        const moved = m.map((x) => x.moved);
        expect(new Set(m.map((x) => x.sector)).size).toBe(3);
        // The wheel named gained load, but over the crest, where every wheel loses.
        for (const x of m) if (x.kind !== 'crest') expect(x.fz).toBeGreaterThan(x.staticFz);
        expect(moved[0]!).toBeGreaterThanOrEqual(moved[1]!);
        expect(moved[1]!).toBeGreaterThanOrEqual(moved[2]!);
        const length = lap.trace.track.length;
        for (let i = 0; i < 3; i++) {
          for (let j = i + 1; j < 3; j++) {
            const ds = Math.abs(m[i]!.s - m[j]!.s);
            expect(Math.min(ds, length - ds)).toBeGreaterThanOrEqual(150);
          }
          // The moment's time is the trace's at its place: a link by distance lands on it.
          expect(timeAtDistance(lap.trace, Metres(m[i]!.s))).toBeCloseTo(m[i]!.time, 6);
          expect(m[i]!.sector).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('grows the front circles braking for the hairpin and the outer ones through the carousel', () => {
    // Plan, the lap scene, step 3: braking moves load forward, a long turn moves it out, and a tyre's peak follows its load.
    for (const c of SUMP_CARS) {
      const d = data(c.car!, 'street');
      const tr = d.transfer.trace;
      const sector = (id: string): { s0: number; s1: number } => tr.track.sectors.find((x) => x.id === id)!;
      const rest = wheelGrip(d.gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0), G, 'grip', newWheelGrip());
      const w = newWheelGrip();
      // The hardest braking on the straight before the hairpin.
      const hairpin = sector('hairpin');
      let brake = 0;
      for (let i = Math.round(hairpin.s0 - 200); i < Math.round(hairpin.s0); i++) if (tr.ax[i]! < tr.ax[brake]!) brake = i;
      expect(tr.ax[brake]!, c.car).toBeLessThan(-0.7 * G);
      wheelGripAt(d.gc, tr, brake, 'grip', w);
      for (const k of [0, 1]) expect(w.dx[k]!, `${c.car} front ${k}`).toBeGreaterThan(1.2 * rest.dx[k]!);
      for (const k of [2, 3]) expect(w.dx[k]!, `${c.car} rear ${k}`).toBeLessThan(0.8 * rest.dx[k]!);
      // The middle of the carousel: the outer wheels carry more and their circles are wider across.
      const carousel = sector('carousel');
      const mid = Math.round((carousel.s0 + carousel.s1) / 2);
      wheelGripAt(d.gc, tr, mid, 'grip', w);
      const outer = tr.ay[mid]! > 0 ? [1, 3] : [0, 2];
      expect(Math.abs(tr.ay[mid]!), c.car).toBeGreaterThan(0.7 * G);
      for (const k of outer) expect(w.dy[k]!, `${c.car} outer ${k}`).toBeGreaterThan(1.2 * rest.dy[k]!);
      for (const k of [0, 1, 2, 3].filter((k) => !outer.includes(k))) expect(w.dy[k]!, `${c.car} inner ${k}`).toBeLessThan(0.8 * rest.dy[k]!);
    }
  });

  it('names what a moment does by its accelerations', () => {
    expect(momentKind(-8, 1)).toBe('brake');
    expect(momentKind(3, 0.5)).toBe('accel');
    expect(momentKind(0.5, 9)).toBe('turn');
    expect(momentKind(-5, 6)).toBe('brake-turn');
    expect(momentKind(4, -5)).toBe('accel-turn');
    expect(momentKind(3, 0, -4)).toBe('crest');
  });
});
