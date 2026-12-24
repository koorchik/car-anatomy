// Stability control (scripts/brake-table.ts): the whole test of FMVSS 126 on a dry road, and the table of
// docs/research/brakes.md §6 done anew on the real brakes, without stability control and with it.

import { DWELL_LIMITS, settles, type SineDwellResult } from '../src/brakes/runs/sine-dwell.ts';
import type { Rad } from '../src/brakes/units.ts';
import { shodFor } from '../src/data/brake-esp-request.ts';
import { espMooseOf, sineDwellOf, sineDwellSeriesOf, steadyCornering, steeringRatio } from '../src/data/brake-stability.ts';
import { brakeChassis } from '../src/data/brake-stops.ts';
import { DEG_PER_RAD, G } from '../src/shared/units.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const CARS: ReadonlyArray<readonly [string, BodyCarId, TyreId]> = [
  ['E30', 'bmw-m3-e30', 'street'],
  ['GT4', 'porsche-718-cayman-gt4', 'semi'],
  ['Tesla', 'tesla-model-3-lr-awd', 'street'],
];
const ROADS: readonly SurfaceId[] = ['dry', 'wet', 'snow', 'ice'];
/** Each car on each road, on winter tyres on snow and ice, as the scene has it (shodFor). */
const SHOD = CARS.flatMap(([car, id, own]) => ROADS.map((surface) => ({ name: `${car}, ${surface}`, id, surface, tyre: shodFor(surface, own) })));
/** The amplitude of the research's table, at the front wheels. */
const EIGHT = (8 / DEG_PER_RAD) as Rad;

const worst = (all: readonly SineDwellResult[], of: (r: SineDwellResult) => number): number => Math.max(...all.map((r) => Math.abs(of(r))));

/** The worst of every amplitude the rule asks for, on a dry road with stability control. */
export function espFigures(): { car: string; first: number; second: number; aside: number }[] {
  return CARS.map(([car, id, tyre]) => {
    const series = sineDwellSeriesOf({ car: id, tyre, esp: true });
    const all = series.finish();
    return { car, first: worst(all, (r) => r.first), second: worst(all, (r) => r.second), aside: Math.min(...all.filter((r) => series.asksAside(r)).map((r) => r.aside)) };
  });
}

const both = (a: number, b: number, unit = ''): string => `${a.toFixed(0)} → ${b.toFixed(0)}${unit}`;

export function espTables(): void {
  console.log('\nSteady cornering, dry (the slow steer of FMVSS 126, S7.6)');
  for (const [car, id, tyre] of CARS) {
    const chassis = brakeChassis(id, tyre);
    const { steerAt03g, gradient, characteristicMs } = steadyCornering(chassis);
    console.log(`  ${car.padEnd(6)} A ${(steerAt03g * DEG_PER_RAD).toFixed(2)}° at the wheels, ${(steerAt03g * DEG_PER_RAD * steeringRatio(chassis)).toFixed(0)}° at the steering wheel; ${(gradient * DEG_PER_RAD * G).toFixed(2)} °/g, v_ch ${(characteristicMs * 3.6).toFixed(0)} km/h`);
  }

  console.log('\nStability control, without → with: a sine with dwell of 8° at the wheels from 80 km/h, and the moose test; winter tyres on snow and ice');
  console.log(`  ${['', 'yaw after 1 s', 'body slip', 'way aside', 'moose'].map((x) => x.padEnd(16)).join('')}`);
  for (const { name, id, tyre, surface } of SHOD) {
    const [off, on] = [false, true].map((esp) => sineDwellOf({ car: id, tyre, surface, esp, amplitude: EIGHT }).finish()) as [SineDwellResult, SineDwellResult];
    const moose = surface === 'ice' ? '' : both(espMooseOf({ car: id, tyre, surface, esp: false }).finish().passKmh, espMooseOf({ car: id, tyre, surface, esp: true }).finish().passKmh, ' km/h');
    console.log(`  ${name.padEnd(16)}${both(Math.abs(off.first) * 100, Math.abs(on.first) * 100, ' %').padEnd(16)}${both(off.slip * DEG_PER_RAD, on.slip * DEG_PER_RAD, '°').padEnd(16)}${`${off.aside.toFixed(2)} → ${on.aside.toFixed(2)} m`.padEnd(16)}${moose}`);
  }

  console.log('\nEvery amplitude of the rule, without → with: how many keep within its 35 and 20 %, the worst yaw after 1 s, the largest slip, the most way aside lost');
  for (const { name, id, tyre, surface } of SHOD) {
    const [off, on] = [false, true].map((esp) => sineDwellSeriesOf({ car: id, tyre, surface, esp }).finish()) as [readonly SineDwellResult[], readonly SineDwellResult[]];
    const lost = Math.max(...off.map((r, k) => r.aside - on[k]!.aside));
    console.log(`  ${name.padEnd(16)}${`${off.filter(settles).length} → ${on.filter(settles).length} of ${on.length}`.padEnd(16)}${both(worst(off, (r) => r.first) * 100, worst(on, (r) => r.first) * 100, ' %').padEnd(16)}${both(worst(off, (r) => r.slip) * DEG_PER_RAD, worst(on, (r) => r.slip) * DEG_PER_RAD, '°').padEnd(16)}${lost.toFixed(2)} m`);
  }
  console.log(`  (the rule asks for ${DWELL_LIMITS.aside} m from ${DWELL_LIMITS.asideFromA} A on, on a dry road; the other roads are our own use of its steering)`);
}
