// Loose gravel (SURFACE_PLOUGH, src/vehicle/surface.ts): a wheel that slides ploughs up a wedge of stones and is held by
// it, so an anti-lock, which keeps the wheel from sliding, needs a longer way. On a hard road it is the other way round.

import { describe, expect, it } from 'vitest';
import { brakeChassis, chassisCars } from '../src/data/brake-stops.ts';
import { G, KmPerH, kmhToMps, Metres, MetresPerS, Newtons, Radians, Seconds, WheelRadPerS } from '../src/shared/units.ts';
import { antiLockLonger, brakingDistance } from '../src/suspension/brake-turn.ts';
import { ROAD_SURFACE_IDS, SURFACE_IDS, SURFACE_MU, SURFACE_PLOUGH } from '../src/vehicle/surface.ts';
import { newTyreForces, newTyreState, stepTyre, tyreAt, type TyreForces } from '../src/vehicle/tyre.ts';

const CARS = chassisCars();

describe('a stop on gravel', () => {
  const longer = CARS.map((id) => antiLockLonger(brakeChassis(id), 'gravel')!);

  it('is longer with an anti-lock on every car of the catalogue, by 27 % on average', () => {
    expect(CARS.length).toBeGreaterThanOrEqual(7);
    longer.forEach((share, i) => expect(share, CARS[i]).toBeGreaterThan(0));
    // NHTSA's nine cars: 27.2 % (SAE 1999-01-1287).
    const mean = longer.reduce((sum, share) => sum + share, 0) / longer.length;
    expect(mean).toBeGreaterThan(0.25);
    expect(mean).toBeLessThan(0.3);
  });

  it('comes to the friction the test found: about 0.41 with an anti-lock and 0.51 with locked wheels', () => {
    // From 35 mph the nine cars held 0.36 to 0.46 and 0.47 to 0.56, read off the test's figure 9.
    const v = kmhToMps(KmPerH(35 * 1.609344));
    const held = (locked: boolean): number => CARS.reduce((sum, id) => sum + v ** 2 / (2 * G * brakingDistance(brakeChassis(id), v, { surface: 'gravel', locked })!), 0) / CARS.length;
    expect(Math.abs(held(false) - 0.41)).toBeLessThan(0.03);
    expect(Math.abs(held(true) - 0.51)).toBeLessThan(0.03);
  });
  it.each(['dry', 'wet'] as const)('and shorter on a %s road', (surface) => {
    for (const id of CARS) {
      const share = antiLockLonger(brakeChassis(id), surface);
      // The short, tall LuAZ goes over its nose there under this ideal anti-lock (docs/brake-model.md): no stop to compare.
      if (id === 'luaz-969m' && surface === 'dry') expect(share, id).toBeNull();
      else expect(share, id).toBeLessThan(0);
    }
  });
});

describe('the plough', () => {
  const tyre = tyreAt('street', Newtons(4000));
  const at = (slip: number, plough?: number, surfaceMu: number = SURFACE_MU.gravel): TyreForces => {
    const state = newTyreState();
    const out = newTyreForces();
    for (let i = 0; i < 3000; i++) stepTyre(tyre, 'left', state, WheelRadPerS((20 * (1 + slip)) / 0.33), Metres(0.33), MetresPerS(20), MetresPerS(1), Newtons(4000), Radians(0), surfaceMu, Seconds(0.001), out, plough);
    return out;
  };

  it('is there on gravel alone, which the drivetrains do not offer', () => {
    for (const id of SURFACE_IDS) expect(SURFACE_PLOUGH[id] > 0).toBe(id === 'gravel');
    expect([...ROAD_SURFACE_IDS, 'gravel']).toEqual(SURFACE_IDS);
  });

  it('is bit for bit the tyre there was at zero', () => {
    for (const slip of [-1, -0.4, -0.05, 0, 0.05, 2]) expect(at(slip, 0)).toEqual(at(slip));
  });

  it('grows with the share that slides, against the sliding, and touches nothing across the wheel', () => {
    const k = SURFACE_PLOUGH.gravel;
    for (const slip of [-1, -0.5, -0.1, 0.1, 0.5]) {
      const [with_, without] = [at(slip, k), at(slip)];
      expect(with_.fx - without.fx).toBeCloseTo(k * 4000 * slip, 6);
      expect([with_.fy, with_.mz, with_.dx]).toEqual([without.fy, without.mz, without.dx]);
    }
    // A wheel that spins faster than the road digs no deeper than one whose whole patch slides.
    expect(at(1.4, k).fx - at(1.4).fx).toBeCloseTo(k * 4000, 6);
  });

  it('hands the wheel step the slope of the force it adds', () => {
    const k = SURFACE_PLOUGH.gravel;
    const force = (omega: number): TyreForces => {
      const state = { ux: Metres(-0.01), uy: Metres(0) };
      const out = newTyreForces();
      stepTyre(tyre, 'left', state, WheelRadPerS(omega), Metres(0.33), MetresPerS(20), MetresPerS(0), Newtons(4000), Radians(0), SURFACE_MU.gravel, Seconds(0.001), out, k);
      return out;
    };
    const d = 1e-4;
    const { dFxdOmega } = force(58);
    expect((force(58 + d).fx - force(58 - d).fx) / (2 * d) / dFxdOmega).toBeCloseTo(1, 3);
  });
});
