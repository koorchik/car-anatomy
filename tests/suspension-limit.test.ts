// One question, one answer: how much a car holds in a turn and how soon it stops. The designers solve a steady turn
// (steady-limit.ts) and a stop in closed form at every change of a control; the free car drives the skidpad, and the
// brakes section runs the stop with its hydraulics and its anti-lock. A visitor meets all of them about the same car, so
// they may not part by more than 5 %. No car has a factor of its own here: the terms are the free car's, and the two
// general constants are the mean of what the runs show.

import { describe, expect, it } from 'vitest';
import { encodeBrakes } from '../src/brake-designer/codec.ts';
import { factoryBrakes, isDonor } from '../src/brake-designer/defaults.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { designRunOf } from '../src/data/brake-design-runs.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { CHASSIS_CATALOGUE, catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../src/suspension-designer/design.ts';
import { diagnoseChassis } from '../src/suspension-designer/diagnostics.ts';
import { rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { chassisTyres } from '../src/suspension/chassis-tyres.ts';
import { evaluateChassis, LIMIT_SPEEDING_G_PER_S, type ChassisPerformance } from '../src/suspension/evaluate-chassis.ts';
import { COMPLIANCE_ILLUSTRATIVE } from '../src/suspension/free-car.ts';
import { limitBreakdown, LIMIT_TERM_ORDER } from '../src/suspension/limit-breakdown.ts';
import { runSkidpad, SKIDPAD_RADIUS_M } from '../src/suspension/skidpad.ts';
import { isCarId, type BodyCarId } from '../src/data/ids.ts';
import type { SuspensionCarId } from '../src/data/suspension-links.ts';
import { G, Metres } from '../src/shared/units.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';

/** Every real car of the suspension section, once: the catalogue's and the pages'. */
const CARS = new Map<SuspensionCarId, ChassisDesign>();
for (const e of CHASSIS_CATALOGUE) CARS.set(e.id, e.design);
for (const page of SUSPENSION_PAGES) for (const c of page.cars) if (!CARS.has(c.link.car)) CARS.set(c.link.car, c.design);

const estimates = new Map<string, ChassisPerformance>();
const estimate = (id: SuspensionCarId): ChassisPerformance => {
  let made = estimates.get(id);
  if (!made) estimates.set(id, (made = evaluateChassis(catalogueChassis(CARS.get(id)!))));
  return made;
};
const freeCar = (id: SuspensionCarId) => rollChassis(rollSpec(CARS.get(id)!, id));

describe('the skidpad limit', () => {
  it.each([...CARS.keys()])('%s holds in the designer what it holds in the scene, to 5 %', (id) => {
    const driven = runSkidpad(freeCar(id)).result.limitAy;
    const held = estimate(id).skidpadAcc;
    expect(Math.abs(held / driven - 1), `${(held / G).toFixed(3)} g against ${(driven / G).toFixed(3)} g`).toBeLessThan(0.05);
  }, 60_000);

  it('is the same in the car builder', () => {
    let seen = 0;
    for (const id of CARS.keys()) {
      const build = isCarId(id) && CHASSIS_CATALOGUE.some((e) => e.id === id) ? evaluateBuild(factoryBuild(id)).chassis : null;
      if (!build) continue;
      seen++;
      expect(Math.abs(build.skidpadAcc / estimate(id).skidpadAcc - 1), id).toBeLessThan(0.02);
      expect(Math.abs(build.brakingM / estimate(id).brakingM - 1), id).toBeLessThan(0.02);
    }
    expect(seen).toBeGreaterThan(3);
  }, 60_000);

  it('is reached by every production car on its wheels', () => {
    for (const [id, d] of CARS) {
      expect(estimate(id).limitEnds, id).not.toBe('tips');
      expect(diagnoseChassis(d, estimate(id)).map((x) => x.id), id).not.toContain('rollover');
    }
  });

  it('comes apart into shares that add up, and the pull against the drag of the turn is the largest', () => {
    for (const id of ['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-718-cayman-gt4', 'mazda-mx5-nd'] as const) {
      const chassis = freeCar(id);
      const b = limitBreakdown(chassis, { radiusM: Metres(SKIDPAD_RADIUS_M), tyres: chassisTyres(chassis), compliance: COMPLIANCE_ILLUSTRATIVE, speedingGPerS: LIMIT_SPEEDING_G_PER_S });
      const { shares } = b;
      expect(LIMIT_TERM_ORDER.reduce<number>((sum, term) => sum + shares[term], b.peaks), id).toBeCloseTo(b.limit, 9);
      expect(b.limit / estimate(id).skidpadAcc, id).toBeCloseTo(1, 2);
      // Two tyres at one slip angle, a moment to balance and a pull on the same patches can only cost.
      for (const term of ['slip', 'aligning', 'pull', 'speeding'] as const) expect(shares[term], `${id} ${term}`).toBeLessThan(0);
      expect(Math.min(...Object.values(shares)), id).toBe(shares.pull);
    }
  });
});

describe('the stop from 100 km/h', () => {
  const stops = [...CARS].flatMap(([id, d]): Array<[BodyCarId, TyreId]> => (isDonor(id) ? [[id, d.tyre]] : []));
  const apart = new Map<string, number>();

  it.each(stops)('%s on %s tyres stops in the designer as in the brakes section, to 5 %', (id, tyre) => {
    const run = designRunOf({ code: encodeBrakes(factoryBrakes(id)), run: 'stop', tyre }).finish();
    expect(run.fromMs * 3.6).toBeCloseTo(100, 6);
    const own = run.result.brakingM;
    const quick = estimate(id).brakingM;
    apart.set(id, quick / own - 1);
    expect(Math.abs(quick / own - 1), `${quick.toFixed(1)} m against ${own.toFixed(1)} m`).toBeLessThan(0.05);
  }, 60_000);

  it('is neither long nor short on the whole', () => {
    expect(apart.size).toBeGreaterThan(4);
    const mean = [...apart.values()].reduce((sum, v) => sum + v, 0) / apart.size;
    expect(Math.abs(mean)).toBeLessThan(0.02);
  });
});
