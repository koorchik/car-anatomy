// The stops with ice under the left wheels and a dry road under the right ones (scripts/brake-table.ts): what the hands,
// select-low and the yaw build-up delay each do, and how late the hands may be.

import { DEFAULT_HANDS, yawMoments } from '../src/brakes/runs/mu-split.ts';
import { newStopMoment, sampleStop, stopCarAt, STOP_STRIDE, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { DELAY_DEFAULT, DELAY_SLOWEST } from '../src/brakes/split.ts';
import { Kmh, S } from '../src/brakes/units.ts';
import { brakeChassis, stopRunOf, type StopRequest } from '../src/data/brake-stops.ts';
import { DEG_PER_RAD } from '../src/shared/units.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const CARS: ReadonlyArray<readonly [BodyCarId, TyreId]> = [
  ['bmw-m3-e30', 'street'],
  ['porsche-718-cayman-gt4', 'semi'],
  ['tesla-model-3-lr-awd', 'street'],
];
/** T of the yaw build-up delay. */
const DELAYS = [S(0), DELAY_DEFAULT, S(2), DELAY_SLOWEST];
const pad = (x: number, digits: number, n: number): string => x.toFixed(digits).padStart(n);

const run = (car: BodyCarId, tyre: TyreId, more: Partial<StopRequest>): StopRecord =>
  stopRunOf({ car, tyre, fromKmh: Kmh(100), surface: ['ice', 'dry', 'ice', 'dry'], ...more }).finish();

function most(r: StopRecord, channel: 'steer' | 'y'): number {
  let worst = 0;
  for (let k = stopCarAt(channel); k < r.data.length; k += STOP_STRIDE) worst = Math.max(worst, Math.abs(r.data[k]!));
  return worst;
}

/** The largest moment of the forces along the wheels before the hands move, kN·m. */
function firstMoment(car: BodyCarId, tyre: TyreId, r: StopRecord): number {
  const { corners } = brakeChassis(car, tyre);
  const places = { x: corners.map((c) => c.x), y: corners.map((c) => c.y) };
  const out = yawMoments({ fx: new Float64Array(4), fy: new Float64Array(4), steer: 0 }, places, { along: 0, aside: 0 } as ReturnType<typeof yawMoments>);
  const m = newStopMoment();
  let worst = 0;
  for (let t = 0; t < DEFAULT_HANDS.delayS; t += r.sampleS) worst = Math.max(worst, Math.abs(yawMoments(sampleStop(r, t, m), places, out).along));
  return worst / 1000;
}

export function splitTables(): void {
  console.log(`\nIce on the left, dry on the right, from 100 km/h; the hands ${DEFAULT_HANDS.delayS} s late, ${(DEFAULT_HANDS.rate * DEG_PER_RAD).toFixed(0)}°/s at the front wheels`);
  console.log('car                      hands    select-low  delay T   stop, m   yaw, °   steer, °   aside, m   first moment, kN·m');
  for (const [car, tyre] of CARS) {
    for (const hands of [undefined, DEFAULT_HANDS]) {
      for (const selectLow of [false, true]) {
        for (const yawDelayS of [S(0), DELAY_DEFAULT, DELAY_SLOWEST]) {
          const r = run(car, tyre, { hands, sides: { selectLow, yawDelayS } });
          console.log(
            `${car.padEnd(24)} ${hands ? 'steer   ' : 'straight'} ${selectLow ? 'yes' : 'no '}         ${yawDelayS === 0 ? 'none' : `${yawDelayS} s `}    ${pad(r.result.brakingM, 1, 6)}   ${pad(r.result.maxYaw * DEG_PER_RAD, 1, 5)}     ${pad(most(r, 'steer') * DEG_PER_RAD, 1, 5)}      ${pad(most(r, 'y'), 1, 5)}      ${pad(firstMoment(car, tyre, r), 1, 4)}`,
          );
        }
      }
    }
  }
  console.log('\nThe latest hands that still keep the yaw under 15°, s (select-low on, steps of 0.05 s)');
  for (const [car, tyre] of CARS) {
    const latest = DELAYS.map((yawDelayS) => {
      let last = Number.NaN;
      for (let late = 0; late <= 20; late++) {
        const delayS = S(late * 0.05);
        if (run(car, tyre, { hands: { ...DEFAULT_HANDS, delayS }, sides: { selectLow: true, yawDelayS } }).result.maxYaw * DEG_PER_RAD >= 15) break;
        last = delayS;
      }
      return `T ${yawDelayS}: ${last.toFixed(2)}`;
    });
    console.log(`${car.padEnd(24)} ${latest.join('   ')}`);
  }
}
