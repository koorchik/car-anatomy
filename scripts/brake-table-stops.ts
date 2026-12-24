// The stops of the brakes' table (scripts/brake-table.ts): distances against road tests, the anti-lock on every surface
// against locked wheels and the ideal one, and what it costs the unit not to know the car's speed.

import { roadShare } from '../src/brakes/grip.ts';
import { brakeShare, type StopResult } from '../src/brakes/runs/stop-record.ts';
import { idealStopM, type StopRun } from '../src/brakes/runs/stop.ts';
import { Kmh, Ms } from '../src/brakes/units.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { brakeChassis, stopRunOf } from '../src/data/brake-stops.ts';
import { SURFACE_IDS, SURFACE_PLOUGH } from '../src/vehicle/surface.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { WHEELS } from '../src/vehicle/wheel-bus.ts';
import type { BodyCarId } from '../src/data/ids.ts';

/** The tyre the road tests of each car were nearest to. */
const CARS: ReadonlyArray<readonly [BodyCarId, TyreId]> = [
  ['porsche-718-cayman-gt4', 'semi'],
  ['bmw-m3-e30', 'street'],
  ['tesla-model-3-lr-awd', 'street'],
  ['luaz-969m', 'classic'],
];

/** The same unit told the true speed, for a car that keeps straight. */
function knowingSpeed(run: StopRun): StopRun {
  const { car, unit } = run;
  const { estimator } = unit;
  const own = estimator.step.bind(estimator);
  estimator.step = (...senses) => {
    own(...senses);
    estimator.speed = Ms(Math.max(0, car.u));
    estimator.ground.fill(estimator.speed);
  };
  return run;
}

const pad = (s: string | number, n: number): string => String(s).padStart(n);
const m = (x: number | null): string => pad(x === null ? 'over' : x.toFixed(1), 7);
/** The way of a stop, or that the car went over its nose instead. */
const way = (r: StopResult): number | null => (r.end === 'rollover' ? null : r.brakingM);
const pair = (a: ArrayLike<number>, k = 1, digits = 1): string => `${pad((k * a[0]!).toFixed(digits), 5)}/${(k * a[2]!).toFixed(digits)}`;

const row = (r: StopResult): string => `${pair(r.cyclesPerS)}   ${pair(r.meanSlip, 100, 0)}   ${pad((100 * brakeShare(r)).toFixed(0), 5)}`;

function measured(): void {
  console.log('\nStops against road tests, m [secondary sources, src/data/brakes/]');
  for (const [car, tyre] of CARS) {
    const stops = brakesOf(car)!.measured;
    if (stops.length === 0) console.log(`${car.padEnd(24)} no published figure`);
    for (const s of stops) {
      const r = stopRunOf({ car, tyre, fromKmh: s.fromKmh, option: s.option ?? undefined }).finish().result;
      const off = (100 * (r.brakingM / s.metres - 1)).toFixed(1);
      console.log(`${car.padEnd(24)} ${tyre.padEnd(7)} from ${s.fromKmh} km/h: ${m(r.brakingM)}  published ${m(s.metres)}  ${off} %  ${s.stop ?? ''}`);
    }
  }
}

function surfaces(fromKmh: Kmh): void {
  console.log(`\nFrom ${fromKmh} km/h: the foot down to 500 N; cycles, slip: front/rear`);
  console.log('car                      surface   ABS, m  true v, m  ideal, m  locked, m   cycles/s   slip %   discs %');
  for (const [car, tyre] of CARS) {
    for (const surface of SURFACE_IDS) {
      const locked = stopRunOf({ car, tyre, surface, fromKmh, electronics: false }).finish().result;
      const mu = new Array<number>(WHEELS).fill(roadShare(tyre, surface));
      const ideal = idealStopM({ chassis: brakeChassis(car, tyre), fromMs: Ms(fromKmh / 3.6), surfaceMu: mu, plough: new Array<number>(WHEELS).fill(SURFACE_PLOUGH[surface]) });
      const at = `${car.padEnd(24)} ${surface.padEnd(6)}`;
      if (!brakesOf(car)!.spec.abs) {
        console.log(`${at}       —          —  ${m(ideal)}    ${m(way(locked))}          no ABS   ${pad((100 * brakeShare(locked)).toFixed(0), 9)}`);
        continue;
      }
      const abs = stopRunOf({ car, tyre, surface, fromKmh }).finish().result;
      const told = knowingSpeed(stopRunOf({ car, tyre, surface, fromKmh })).finish().result;
      console.log(`${at} ${m(way(abs))}    ${m(way(told))}  ${m(ideal)}    ${m(way(locked))}  ${row(abs)}`);
    }
  }
}

export function stopTables(): void {
  measured();
  surfaces(Kmh(100));
  surfaces(Kmh(30));
}
