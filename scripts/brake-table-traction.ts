// Traction control (scripts/brake-table.ts): the gas floored from rest and on the way round a bend, without → with.

import { brakesOf } from '../src/data/brake-records.ts';
import { carOnBrakes, droppedStart, TRACTION_BEND, TRACTION_START, tractionRunOf, underWheels, type TractionRequest } from '../src/data/brake-traction.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { K2Run } from '../src/drive-layout/k2-runs.ts';
import { DEG_PER_RAD, Seconds } from '../src/shared/units.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const GT4: BodyCarId = 'porsche-718-cayman-gt4';
const OWN: ReadonlyArray<readonly [string, BodyCarId]> = [['E30', 'bmw-m3-e30'], ['GT4', GT4]];
/** Four driven wheels: the site has no brakes of these cars, so they borrow the GT4's. */
const FOUR: ReadonlyArray<readonly [string, BodyCarId]> = [['WRX STI', 'subaru-wrx-sti-va'], ['GR Yaris', 'toyota-gr-yaris']];
const ROADS: ReadonlyArray<readonly [string, TractionRequest['surface']]> = [['ice', 'ice'], ['snow', 'snow'], ['wet', 'wet'], ['dry', 'dry'], ['left on ice', ['ice', 'dry', 'ice', 'dry']]];
/** Under a start with the clutch dropped: one road, and a wet one with a patch of ice from 2 s to 2.7 s. */
const DROPS: ReadonlyArray<readonly [string, (t: number) => SurfaceId]> = [
  ['snow', () => 'snow'], ['wet', () => 'wet'], ['dry', () => 'dry'], ['wet with ice', (t) => (t >= 2 && t < 2.7 ? 'ice' : 'wet')],
];

const m = newK2Moment();
const end = (r: K2Record): string => {
  sampleK2(r, k2Duration(r), m);
  return `${m.x.toFixed(1)} m, ${(m.v * 3.6).toFixed(0)} km/h`;
};

function bend(r: K2Record, until: number): string {
  const from = sampleK2(r, TRACTION_BEND.step!.atS, m).yaw;
  let slip = 0;
  for (let t = 0; t <= k2Duration(r); t += r.sampleS) slip = Math.max(slip, Math.abs(sampleK2(r, Seconds(t), m).beta));
  return `${((sampleK2(r, Seconds(until), m).yaw - from) * DEG_PER_RAD).toFixed(0)}°, body slip ${(slip * DEG_PER_RAD).toFixed(0)}°${r.spun ? ', spins' : ''}`;
}

export function tractionTables(): void {
  console.log(`\nTraction control, without → with: the gas floored in first gear, after ${TRACTION_START.maxS} s`);
  for (const [name, id] of [...OWN, ...FOUR])
    for (const [road, surface] of ROADS) {
      const [off, on] = [false, true].map((traction) => {
        const spec = brakesOf(id)?.spec ?? brakesOf(GT4)!.spec;
        return new K2Run(carOnBrakes(id, spec, traction), { ...TRACTION_START, surfaceMu: underWheels(id, surface) }).finish();
      }) as [K2Record, K2Record];
      console.log(`  ${`${name}, ${road}`.padEnd(24)}${end(off).padEnd(18)} → ${end(on)}`);
    }
  console.log('\nThe gas down before the clutch bites, 6 s: way and the slowest the engine turned');
  for (const [name, id] of [...OWN, ...FOUR])
    for (const [road, under] of DROPS)
      for (const pedal of [0.5, 1]) {
        const [off, on] = [false, true].map((traction) => droppedStart(id, carOnBrakes(id, brakesOf(id)?.spec ?? brakesOf(GT4)!.spec, traction), under, pedal));
        const say = (d: typeof off): string => `${d!.x.toFixed(1)} m, ${d!.rpm.toFixed(0)} rpm`;
        console.log(`  ${`${name}, ${road}, gas ${pedal * 100} %`.padEnd(38)}${say(off).padEnd(18)} → ${say(on)}`);
      }
  console.log(`\nThe gas floored in a wet bend of ${TRACTION_BEND.radiusM} m at ${TRACTION_BEND.speedKmh} km/h: turned by the time the car without it has spun`);
  for (const [name, car] of OWN) {
    const [off, on] = [false, true].map((traction) => tractionRunOf({ car, surface: 'wet', traction }, TRACTION_BEND).finish()) as [K2Record, K2Record];
    const until = k2Duration(off);
    console.log(`  ${name.padEnd(10)}${until.toFixed(1)} s: ${bend(off, until)} → ${bend(on, until)}`);
  }
}
