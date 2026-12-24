// The split of the braking between the axles (src/brakes/balance.ts) against its own physics and against the table of
// docs/research/brakes.md §5: the closed forms are checked by a search that knows nothing of them.

import { describe, expect, it } from 'vitest';
import {
  axleLoads, brakeForces, brakingState, criticalDecelG, fixedSplitLimit, frontLimitG, idealDecelG, idealFrontShare, idealRearForce, LIMITER_SLOPE, lockPoints, rearLiftG, rearLimitG, withRearLoad,
  type BrakeCar, type BrakeSplit, type RearValve,
} from '../src/brakes/balance.ts';
import { donorOf } from '../src/brake-designer/donor.ts';
import { roadShare, tyreGrip } from '../src/brakes/grip.ts';
import { Kg } from '../src/brakes/units.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { G } from '../src/vehicle/constants.ts';
import { SURFACE_IDS, SURFACE_PLOUGH } from '../src/vehicle/surface.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const car = (id: BodyCarId): BrakeCar => brakeCarOf(carBodyById(id)!);
const GT4 = car('porsche-718-cayman-gt4');
const GT3 = car('porsche-911-gt3-991-2');
const E30 = car('bmw-m3-e30');
const LUAZ = car('luaz-969m');
const TESLA = car('tesla-model-3-lr-awd');
const CARS = { GT4, GT3, E30, LUAZ, TESLA };
const NONE: RearValve = { kind: 'none' };

/** The hardest stop with both axles inside their friction, found by trying: the first deceleration at which one is out. */
function searchLimit(c: BrakeCar, share: number, mu: number): { z: number; by: 'front' | 'rear' } {
  const weight = c.massKg * G;
  const step = 1e-4;
  for (let z = step; ; z += step) {
    const load = axleLoads(c, z);
    const front = (share * z * weight) / load.front;
    const rear = ((1 - share) * z * weight) / load.rear;
    if (front > mu || rear > mu) return { z, by: front >= rear ? 'front' : 'rear' };
  }
}

describe('the ideal distribution', () => {
  it('uses the same friction on both axles', () => {
    for (const [name, c] of Object.entries(CARS)) {
      const weight = c.massKg * G;
      for (const z of [0.1, 0.3, 0.8, 1, 1.2]) {
        if (z >= rearLiftG(c)) continue;
        const share = idealFrontShare(c, z);
        const load = axleLoads(c, z);
        const front = (share * z * weight) / load.front;
        expect(Math.abs(front - ((1 - share) * z * weight) / load.rear), `${name} ${z}`).toBeLessThan(1e-9);
        expect(front).toBeCloseTo(z, 9);
        // The same rear force from the front one alone.
        expect(idealRearForce(c, share * z), `${name} ${z}`).toBeCloseTo((1 - share) * z, 9);
      }
    }
  });

  it('carries the whole weight on the two axles', () => {
    for (const c of Object.values(CARS))
      for (const z of [0, 0.5, 1.5]) {
        const { front, rear } = axleLoads(c, z);
        expect(front + rear).toBeCloseTo(c.massKg * G, 6);
        expect(rear).toBeGreaterThanOrEqual(0);
      }
  });

  it('gives the shares of the research table', () => {
    const table: Array<[BrakeCar, Array<[number, number | null]>]> = [
      [GT4, [[0.3, 0.487], [0.8, 0.581], [1, 0.619], [1.2, 0.657]]],
      // Not the research's row, which had the GT3 at 0.52 m: f + z·h/L with the 0.47 m of its record.
      [GT3, [[0.3, 0.447], [0.8, 0.543], [1, 0.581], [1.2, 0.62]]],
      [E30, [[0.3, 0.595], [0.8, 0.699], [1, 0.741], [1.2, 0.783]]],
      [LUAZ, [[0.3, 0.743], [0.8, 0.924], [1, 0.996], [1.2, null]]],
      [TESLA, [[0.3, 0.547], [0.8, 0.627], [1, 0.659], [1.2, 0.691]]],
    ];
    for (const [c, row] of table)
      for (const [z, share] of row) {
        if (share === null) expect(axleLoads(c, z).rear).toBe(0);
        else expect(Math.abs(idealFrontShare(c, z) - share), `${z}`).toBeLessThanOrEqual(0.002);
      }
    expect(rearLiftG(LUAZ)).toBeCloseTo(1.01, 2);
  });
});

describe('a fixed split', () => {
  it('crosses the ideal where the research says: the M3 by its piston areas at 0.65 g, the GT4 on the GT3’s share at 1.05 g', () => {
    const pistons = 54 ** 2 / (54 ** 2 + 38 ** 2);
    expect(pistons).toBeCloseTo(0.669, 3);
    expect(criticalDecelG(E30, pistons)).toBeCloseTo(0.65, 2);
    const forGt3 = idealFrontShare(GT3, 1.25);
    // The research had 0.655 and 1.13 g (44 % in front), with the GT3 at an ordinary car's 0.52 m; both stand at the sports class's 0.47 m.
    expect(forGt3).toBeCloseTo(0.39 + (1.25 * 0.47) / 2.456, 6);
    expect(criticalDecelG(GT4, forGt3)).toBeCloseTo(1.052, 2);
  });

  it('is held by the front axle below the critical deceleration and by the rear above it, as a search finds', () => {
    for (const [name, c] of Object.entries(CARS))
      for (const share of [0.5, 0.6, 0.669, 0.75, 0.85])
        for (let mu = 0.1; mu <= 1.2501; mu += 0.115) {
          const closed = fixedSplitLimit(c, share, mu);
          const found = searchLimit(c, share, mu);
          const where = `${name} β=${share} μ=${mu.toFixed(3)}`;
          expect(Math.abs(closed.z - found.z), where).toBeLessThan(2e-4);
          expect(closed.z).toBe(Math.min(frontLimitG(c, share, mu), rearLimitG(c, share, mu)));
          const critical = criticalDecelG(c, share);
          if (Math.abs(closed.z - critical) < 1e-3) continue;
          expect(closed.by, where).toBe(closed.z < critical ? 'front' : 'rear');
          expect(found.by, where).toBe(closed.by);
        }
  });

  it('moves with a load in the boot: more on the rear axle, a later crossing', () => {
    const loaded = withRearLoad(GT4, Kg(150));
    expect(loaded.massKg).toBe(GT4.massKg + 150);
    expect(loaded.frontShare * loaded.massKg).toBeCloseTo(GT4.frontShare * GT4.massKg, 9);
    expect(criticalDecelG(loaded, 0.655)).toBeGreaterThan(criticalDecelG(GT4, 0.655) + 0.1);
  });
});

describe('the car at a pedal', () => {
  const MAX = 1.8;
  const mus = [0.1, 0.3, 0.7, 1, 1.25, 1.6];
  const split = (frontShare: number, valve: RearValve = NONE): BrakeSplit => ({ frontShare, valve });

  it('locks first the axle the closed forms name, at their deceleration', () => {
    for (const c of Object.values(CARS))
      for (const share of [0.55, 0.655, 0.75])
        for (const mu of mus) {
          const closed = fixedSplitLimit(c, share, mu);
          const points = lockPoints(c, split(share), { mu, slideMu: 0.7 * mu }, MAX);
          if (closed.z > MAX) {
            expect(points.first).toBeNull();
            continue;
          }
          expect(points.first).toBe(closed.by);
          expect(points.bestG).toBeCloseTo(closed.z, 6);
          // Without a valve the pedal's demand is the deceleration until a wheel locks.
          expect(points[closed.by]).toBeCloseTo(closed.z, 6);
        }
  });

  it('never locks the rear first with EBD, whatever the share and the road', () => {
    for (const [name, c] of Object.entries(CARS))
      for (const share of [0.4, 0.5, 0.6, 0.655, 0.75, 0.9])
        for (const mu of mus) {
          const points = lockPoints(c, split(share, { kind: 'ebd' }), { mu, slideMu: 0.7 * mu }, MAX);
          expect(points.first, `${name} β=${share} μ=${mu}`).not.toBe('rear');
          // And it lets no more to the rear than the driver's foot asks.
          expect(brakeForces(c, split(share, { kind: 'ebd' }), 0.8).rear).toBeLessThanOrEqual((1 - share) * 0.8 + 1e-12);
        }
  });

  it('lets a limiter through whole below its knee and by its slope past it', () => {
    const valve: RearValve = { kind: 'limiter', kneeG: 0.6, slope: LIMITER_SLOPE };
    expect(brakeForces(E30, split(0.669, valve), 0.6)).toEqual(brakeForces(E30, split(0.669), 0.6));
    const past = brakeForces(E30, split(0.669, valve), 1);
    expect(past.rear).toBeCloseTo(0.331 * (0.6 + 0.4 * LIMITER_SLOPE), 12);
    expect(past.front).toBeCloseTo(0.669, 12);
    // What it is for: the M3 on dry road, whose rear would lock first without it.
    const grip = { mu: 1, slideMu: 0.7 };
    expect(lockPoints(E30, split(0.669), grip, MAX).first).toBe('rear');
    expect(lockPoints(E30, split(0.669, valve), grip, MAX).first).toBe('front');
  });

  it('finds where the brakes with their valve are ideal, as a search along the pedal does', () => {
    const valves: RearValve[] = [NONE, { kind: 'ebd' }, ...[0.3, 0.6, 1, 1.2].map((kneeG): RearValve => ({ kind: 'limiter', kneeG, slope: LIMITER_SLOPE }))];
    let found = 0;
    for (const [name, c] of Object.entries(CARS))
      for (const share of [0.42, 0.5, 0.6, 0.655, 0.75])
        for (const valve of valves) {
          // The first deceleration at which the axle that uses more of its friction gives place to the other.
          let first: number | null = null;
          let before = 0;
          for (let demand = 1e-3; demand < 4 && first === null; demand += 1e-3) {
            const { front, rear } = brakeForces(c, split(share, valve), demand);
            const z = front + rear;
            const load = axleLoads(c, z);
            if (load.rear <= 0) break;
            const side = Math.sign(front / load.front - rear / load.rear);
            if (before !== 0 && side !== before) first = z;
            before = side;
          }
          const closed = idealDecelG(c, split(share, valve));
          const where = `${name} β=${share} ${JSON.stringify(valve)}`;
          if (first === null) expect(closed, where).toBeNull();
          else {
            expect(closed, where).not.toBeNull();
            expect(Math.abs(closed! - first), where).toBeLessThan(2e-3);
            found++;
          }
        }
    expect(found).toBeGreaterThan(40);
  });

  it('keeps the balance of forces in every state and each tyre inside its circle', () => {
    for (const c of Object.values(CARS))
      for (const valve of [NONE, { kind: 'ebd' }, { kind: 'limiter', kneeG: 0.5, slope: 0.3 }] as RearValve[])
        for (const mu of mus) {
          const grip = { mu, slideMu: 0.7 * mu };
          const s = split(0.655, valve);
          const points = lockPoints(c, s, grip, MAX);
          let locked = 0;
          for (let demand = 0; demand <= MAX; demand += 0.02) {
            const state = brakingState(c, s, grip, points, demand);
            expect((state.frontForceN + state.rearForceN) / (c.massKg * G)).toBeCloseTo(state.z, 6);
            expect(state.frontForceN).toBeLessThanOrEqual(state.frontPeakN * (1 + 1e-9));
            expect(state.rearForceN).toBeLessThanOrEqual(state.rearPeakN * (1 + 1e-9));
            // A wheel locked stays locked while the pedal goes down.
            const now = Number(state.frontLocked) + Number(state.rearLocked);
            expect(now).toBeGreaterThanOrEqual(locked);
            locked = now;
          }
        }
  });

  it('takes its friction from the shared tyres and surfaces: a locked wheel holds less than a rolling one, but on gravel, where nothing holds more', () => {
    const body = carBodyById('porsche-718-cayman-gt4')!;
    for (const tyre of TYRE_IDS)
      for (const surface of SURFACE_IDS) {
        const { mu, slideMu } = tyreGrip(body, tyre, surface);
        // On gravel the locked wheel ploughs up a wedge of stones, which holds it besides.
        const rubber = slideMu - SURFACE_PLOUGH[surface];
        const rolling = TYRE_MU[tyre] * BRAKING_OVER_CORNERING[tyre] * roadShare(tyre, surface);
        expect(rubber).toBeGreaterThan(0.4 * rolling);
        expect(rubber).toBeLessThan(0.9 * rolling);
        expect(mu).toBeCloseTo(surface === 'gravel' ? slideMu : rolling, 12);
        expect(mu).toBeGreaterThanOrEqual(slideMu);
      }
    expect(tyreGrip(body, 'semi', 'dry').mu).toBe(1.25);
  });

  it('is slowed on no road by more than its brakes ask: a wheel stands only while its brake outdoes the road', () => {
    const body = carBodyById('bmw-m3-e30')!;
    const c = brakeCarOf(body);
    for (const surface of SURFACE_IDS) for (const beta of [0.6, 0.75]) for (const valve of [{ kind: 'none' }, { kind: 'ebd' }] as RearValve[]) {
      const grip = tyreGrip(body, 'street', surface);
      const s = split(beta, valve);
      const points = lockPoints(c, s, grip, 1.6);
      for (let demand = 0; demand <= 1.6; demand += 0.01) {
        const state = brakingState(c, s, grip, points, demand);
        const weight = c.massKg * G;
        expect(state.frontForceN / weight, `${surface} ${beta} ${demand}`).toBeLessThanOrEqual(beta * demand + 1e-9);
        expect(state.rearForceN / weight, `${surface} ${beta} ${demand}`).toBeLessThanOrEqual((1 - beta) * demand + 1e-9);
      }
    }
  });

  it.each(['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-718-cayman-gt4', 'subaru-wrx-sti-va'] as const)('%s brakes here on the grip the brake designer stops it with', (id) => {
    const body = carBodyById(id)!;
    // One μ for every load against the tyres' own peaks under the loads of the stop: a few hundredths either way.
    for (const tyre of [body.tyre.id, 'street'] as const) expect(Math.abs(tyreGrip(body, tyre, 'dry').mu / donorOf(id, tyre).tyreG - 1), tyre).toBeLessThan(0.05);
  });
});
