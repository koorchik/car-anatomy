// The tyre under a car that stands (stepTyre's low-speed regime): on every ground it holds up to the friction peak of that
// ground and no more, and what it passes once it slides follows from there without a gap. A standing tyre that held a dry
// road's force on ice would keep a car on a hill no real one stands on.
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { ELECTRIC_CARS } from '../src/data/electric-cars.ts';
import { Metres, MetresPerS, Newtons, Radians, Seconds, WheelRadPerS } from '../src/shared/units.ts';
import type { CarBody } from '../src/vehicle/car.ts';
import { SURFACE_IDS, SURFACE_MU } from '../src/vehicle/surface.ts';
import { newTyreForces, newTyreState, staticWheelLoadN, stepTyre, tyreFor } from '../src/vehicle/tyre.ts';

const DT = 1 / 3000;
const RADIUS = 0.33;
const EVERY_CAR: readonly CarBody[] = [...Object.values(CARS), ...ELECTRIC_CARS];

describe.each(SURFACE_IDS)('on %s', (ground) => {
  const mu = SURFACE_MU[ground];

  it('a wheel wound up under a standing car never passes the peak, breaks away at it and slides on with the same force', () => {
    for (const car of EVERY_CAR) {
      const tyre = tyreFor(car);
      for (const load of [0.6, 1, 1.5]) {
        for (const way of [1, -1]) {
          const what = `${car.id}, ${load} of the load, ${way > 0 ? 'forward' : 'back'}`;
          const [state, o] = [newTyreState(), newTyreForces()];
          let most = 0;
          // Turned ever faster from rest: 0.5 m/s of sliding at the end.
          for (let t = 0; t < 3; t += DT) {
            stepTyre(tyre, 'left', state, WheelRadPerS((way * 0.5 * (t / 3) ** 2) / RADIUS), Metres(RADIUS), MetresPerS(0), MetresPerS(0), Newtons(load * staticWheelLoadN(car)), Radians(0), mu, Seconds(DT), o);
            most = Math.max(most, Math.abs(o.fx) / o.dx);
          }
          expect(most, what).toBeLessThanOrEqual(1 + 1e-9);
          expect(most, what).toBeGreaterThan(0.99);
          expect(Math.abs(o.fx) / o.dx, what).toBeGreaterThan(0.99);
        }
      }
    }
  });

  it('from standing to spinning at a walk and above, nothing falls away by more than the curve past its peak', () => {
    for (const car of EVERY_CAR) {
      const tyre = tyreFor(car);
      for (const v of [0.1, 0.5, 1, 2, 3, 5]) {
        const [state, o] = [newTyreState(), newTyreForces()];
        // The tread runs at twice the car's speed.
        for (let t = 0; t < 2; t += DT) stepTyre(tyre, 'left', state, WheelRadPerS((2 * v) / RADIUS), Metres(RADIUS), MetresPerS(v), MetresPerS(0), staticWheelLoadN(car), Radians(0), mu, Seconds(DT), o);
        expect(o.fx / o.dx, `${car.id} at ${v} m/s`).toBeGreaterThan(0.5);
        expect(o.fx / o.dx, `${car.id} at ${v} m/s`).toBeLessThan(1.02);
      }
    }
  });
});
