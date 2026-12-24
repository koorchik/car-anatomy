// Why the cars of the suspension section hold less in a turn, and stop longer, than their tyres' peaks add up to: the
// skidpad limit taken apart (src/suspension/limit-breakdown.ts) against the free car, and the stop from 100 km/h of the
// designer against the ideal anti-lock of the free car and the brakes section's own run. Last, what the brakes section's
// anti-lock holds of the peaks, the mean of which is ANTI_LOCK_HOLDS (src/suspension/braking-peak.ts).
// node scripts/limit-table.ts [part of a car's name...]

import { encodeBrakes } from '../src/brake-designer/codec.ts';
import { donorIds, factoryBrakes, isDonor } from '../src/brake-designer/defaults.ts';
import { stopWheelAt, STOP_STRIDE, stopCarAt, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { canStop, designRunOf } from '../src/data/brake-design-runs.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { CHASSIS_CATALOGUE, catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../src/suspension-designer/design.ts';
import { rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { brakingDistance } from '../src/suspension/brake-turn.ts';
import { chassisTyres } from '../src/suspension/chassis-tyres.ts';
import { evaluateChassis, LIMIT_SPEEDING_G_PER_S } from '../src/suspension/evaluate-chassis.ts';
import { G, Metres } from '../src/shared/units.ts';
import { COMPLIANCE_ILLUSTRATIVE } from '../src/suspension/free-car.ts';
import { limitBreakdown, LIMIT_TERM_ORDER } from '../src/suspension/limit-breakdown.ts';
import { runSkidpad, SKIDPAD_RADIUS_M } from '../src/suspension/skidpad.ts';

const asked = process.argv.slice(2);
const cars = new Map<string, ChassisDesign>();
for (const e of CHASSIS_CATALOGUE) cars.set(e.id, e.design);
for (const page of SUSPENSION_PAGES) for (const c of page.cars) if (!cars.has(c.link.car)) cars.set(c.link.car, c.design);

const cell = (v: number, digits: number): string => (Number.isFinite(v) ? v.toFixed(digits) : '—').padStart(9);
const signed = (v: number, of: number): string => `${v >= 0 ? '+' : ''}${((100 * v) / of).toFixed(1)}`.padStart(9);
const row = (name: string, cells: string[]): void => console.log(name.padEnd(28) + cells.join(''));

console.log('Skidpad, g: the peaks at the real loads, what each term adds, % of them, the designer and the free car');
row('', ['peaks', ...LIMIT_TERM_ORDER, 'designer', 'free', 'apart %', 'R 1 km'].map((s) => s.padStart(9)));
for (const [id, d] of cars) {
  if (asked.length > 0 && !asked.some((a) => id.includes(a))) continue;
  const chassis = rollChassis(rollSpec(d, d.car));
  const how = { tyres: chassisTyres(chassis), compliance: COMPLIANCE_ILLUSTRATIVE, speedingGPerS: LIMIT_SPEEDING_G_PER_S };
  const b = limitBreakdown(chassis, { ...how, radiusM: Metres(SKIDPAD_RADIUS_M) });
  const wide = limitBreakdown(chassis, { ...how, radiusM: Metres(1000), speedingGPerS: 0 });
  const round = b.limit - b.shares.speeding;
  const quick = evaluateChassis(catalogueChassis(d)).skidpadAcc;
  const free = runSkidpad(chassis).result.limitAy;
  row(id, [cell(b.peaks / G, 3), ...LIMIT_TERM_ORDER.map((t) => signed(b.shares[t], b.peaks)), cell(quick / G, 3), cell(free / G, 3), signed(quick - free, free), signed(wide.limit - round, round)]);
}

console.log('\nStop from 100 km/h, m: the designer, the free car on an ideal anti-lock, the brakes section');
row('', ['designer', 'free', 'brakes', 'apart %'].map((s) => s.padStart(9)));
for (const [id, d] of cars) {
  if (asked.length > 0 && !asked.some((a) => id.includes(a))) continue;
  const quick = evaluateChassis(catalogueChassis(d)).brakingM;
  const free = brakingDistance(rollChassis(rollSpec(d, d.car)), 100 / 3.6) ?? Number.NaN;
  let own = Number.NaN;
  if (isDonor(id)) {
    own = designRunOf({ code: encodeBrakes(factoryBrakes(id)), run: 'stop', tyre: d.tyre }).finish().result.brakingM;
  }
  row(id, [cell(quick, 1), cell(free, 1), cell(own, 1), Number.isFinite(own) ? signed(quick - own, own) : cell(own, 1)]);
}

/** The force along the road over the most the tyres have at their loads, once the pedal is down: front, rear, all four. */
function heldOf(r: StopRecord): number[] {
  const force = [0, 0];
  const peak = [0, 0];
  for (let i = Math.ceil((r.brakeAtS + 0.4) / r.sampleS); i < r.samples; i++) {
    const row = r.data.subarray(i * STOP_STRIDE, (i + 1) * STOP_STRIDE);
    if (row[stopCarAt('u')]! < 3) break;
    for (let w = 0; w < 4; w++) {
      const fx = Math.abs(row[stopWheelAt('fx', w)]!);
      const use = row[stopWheelAt('use', w)]!;
      if (!(use > 0)) continue;
      force[w >> 1]! += fx;
      peak[w >> 1]! += Math.hypot(fx, row[stopWheelAt('fy', w)]!) / use;
    }
  }
  return [force[0]! / peak[0]!, force[1]! / peak[1]!, (force[0]! + force[1]!) / (peak[0]! + peak[1]!)];
}

console.log('\nWhat an anti-lock holds of the peaks at the real loads, from 100 km/h on a dry road: front, rear, all four wheels');
const held: number[][] = [];
for (const id of donorIds().filter(canStop)) {
  if (asked.length > 0 && !asked.some((a) => id.includes(a))) continue;
  for (const tyre of ['street', 'semi', 'winter'] as const) {
    const r = designRunOf({ code: encodeBrakes(factoryBrakes(id)), run: 'stop', tyre }).finish();
    if (r.result.releasedAtS === null) continue;
    const shares = heldOf(r);
    held.push(shares);
    row(`${id} ${tyre}`.slice(0, 36).padEnd(36), shares.map((v) => cell(v, 3)));
  }
}
const all = held.map((h) => h[2]!);
row('mean', [cell(all.reduce((s, v) => s + v, 0) / all.length, 3), `  ${Math.min(...all).toFixed(2)} to ${Math.max(...all).toFixed(2)}`]);
