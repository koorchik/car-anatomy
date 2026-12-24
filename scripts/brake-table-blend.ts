// The brakings with motors and pads of a car with regeneration (scripts/brake-table.ts): who gives the deceleration under each
// pedal and state of the battery, where the energy goes, and how warm the discs get.

import { ACCEPT_COLD, REGEN_LEVEL_G, type BlendMode, type BlendScheme } from '../src/brakes/blend.ts';
import { Celsius, Kmh } from '../src/brakes/units.ts';
import { blendRunOf, type BlendRequest } from '../src/data/brake-blend.ts';
import { REGEN } from '../src/data/brake-regen.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import { keysOf } from '../src/shared/keys.ts';

const pad = (x: number, digits: number, n: number): string => x.toFixed(digits).padStart(n);

export function blendTables(): void {
  const rows: Array<[string, Partial<BlendRequest>]> = [
    ['as usual', {}],
    ['stopping: hold', { stopping: 'hold' }],
    ['charge 95 %', { soc: 0.95 }],
    ['full battery', { soc: 1 }],
    ['battery at −5 °C', { batteryC: Celsius(-5) }],
    [`battery at ${ACCEPT_COLD} °C`, { batteryC: ACCEPT_COLD }],
    ['from 50 km/h', { fromKmh: Kmh(50) }],
    ['asked 0.5 g', { askG: 0.5 }],
    ...(['snow', 'ice'] as SurfaceId[]).map((surface): [string, Partial<BlendRequest>] => [surface, { surface }]),
  ];
  const cases: Array<[BlendScheme, BlendMode]> = [['accelerator', 'blend'], ['by-wire', 'blend'], ['accelerator', 'friction']];
  for (const car of keysOf(REGEN)) {
    console.log(`\n${car}: motors and pads, 0.2 g from 100 km/h unless said; the motors up to ${REGEN_LEVEL_G.accelerator} g on the accelerator, ${REGEN_LEVEL_G['by-wire']} g by wire`);
    console.log('                       pedal        stop, m   s      motors, kJ  pads, kJ  battery, kJ  most at the wheels, kW  into the battery, kW  disc front/rear, °C');
    for (const [name, more] of rows) {
      for (const [scheme, mode] of cases) {
        const { metres, seconds, motorJ, brakeJ, batteryJ, motorW, batteryW, surface } = blendRunOf({ car, fromKmh: Kmh(100), askG: 0.2, scheme, mode, ...more }).finish().result;
        console.log(
          `${name.padEnd(22)} ${(mode === 'friction' ? 'pads alone' : scheme).padEnd(12)} ${pad(metres, 1, 6)}   ${pad(seconds, 1, 4)}   ${pad(motorJ / 1000, 0, 5)}       ${pad(brakeJ / 1000, 0, 5)}     ${pad(batteryJ / 1000, 0, 5)}        ${pad(motorW / 1000, 0, 5)}                   ${pad(batteryW / 1000, 0, 5)}                 ${pad(surface[0], 0, 4)}/${surface[1].toFixed(0)}`,
        );
      }
    }
  }
}
