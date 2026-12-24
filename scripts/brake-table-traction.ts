// Traction control (scripts/brake-table.ts): the gas floored from rest and on the way round a bend, without → with.

import { brakesOf } from '../src/data/brake-records.ts';
import { carOnBrakes, TRACTION_BEND, TRACTION_START, tractionRunOf, underWheels, type TractionRequest } from '../src/data/brake-traction.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { K2Run } from '../src/drive-layout/k2-runs.ts';

const DEG = 180 / Math.PI;
const GT4 = 'porsche-718-cayman-gt4';
const OWN: ReadonlyArray<readonly [string, string]> = [['E30', 'bmw-m3-e30'], ['GT4', GT4]];
/** Four driven wheels: the site has no brakes of these cars, so they borrow the GT4's. */
const FOUR: ReadonlyArray<readonly [string, string]> = [['WRX STI', 'subaru-wrx-sti-va'], ['GR Yaris', 'toyota-gr-yaris']];
const ROADS: ReadonlyArray<readonly [string, TractionRequest['surface']]> = [['ice', 'ice'], ['snow', 'snow'], ['wet', 'wet'], ['dry', 'dry'], ['left on ice', ['ice', 'dry', 'ice', 'dry']]];

const m = newK2Moment();
const end = (r: K2Record): string => {
  sampleK2(r, k2Duration(r), m);
  return `${m.x.toFixed(1)} m, ${(m.v * 3.6).toFixed(0)} km/h`;
};

function bend(r: K2Record, until: number): string {
  const from = sampleK2(r, TRACTION_BEND.step!.atS, m).yaw;
  let slip = 0;
  for (let t = 0; t <= k2Duration(r); t += r.sampleS) slip = Math.max(slip, Math.abs(sampleK2(r, t, m).beta));
  return `${((sampleK2(r, until, m).yaw - from) * DEG).toFixed(0)}°, body slip ${(slip * DEG).toFixed(0)}°${r.spun ? ', spins' : ''}`;
}

export function tractionTables(): void {
  console.log(`\nTraction control, without → with: the gas floored in first gear, after ${TRACTION_START.maxS} s`);
  for (const [name, id] of [...OWN, ...FOUR])
    for (const [road, surface] of ROADS) {
      const [off, on] = [false, true].map((traction) => {
        const spec = brakesOf(id)?.spec ?? brakesOf(GT4)!.spec;
        return new K2Run(carOnBrakes(id, spec, traction), { ...TRACTION_START, surfaceMu: underWheels(surface) }).finish();
      }) as [K2Record, K2Record];
      console.log(`  ${`${name}, ${road}`.padEnd(24)}${end(off).padEnd(18)} → ${end(on)}`);
    }
  console.log(`\nThe gas floored in a wet bend of ${TRACTION_BEND.radiusM} m at ${TRACTION_BEND.speedKmh} km/h: turned by the time the car without it has spun`);
  for (const [name, car] of OWN) {
    const [off, on] = [false, true].map((traction) => tractionRunOf({ car, surface: 'wet', traction }, TRACTION_BEND).finish()) as [K2Record, K2Record];
    const until = k2Duration(off);
    console.log(`  ${name.padEnd(10)}${until.toFixed(1)} s: ${bend(off, until)} → ${bend(on, until)}`);
  }
}
