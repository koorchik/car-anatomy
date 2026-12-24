// The tables of docs/brake-model.md against the runs they were printed from (scripts/brake-table.ts). A change of the
// tyres, the anti-lock or a brake record moves them all, and a table nobody printed again is worse than none. A few
// cells of each are enough: they all go stale together.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { roadShare } from '../src/brakes/grip.ts';
import { idealStopM } from '../src/brakes/runs/stop.ts';
import { DEFAULT_HANDS } from '../src/brakes/runs/mu-split.ts';
import { Kmh, Ms, S } from '../src/brakes/units.ts';
import { blendRunOf } from '../src/data/brake-blend.ts';
import { brakeChassis, stopRunOf } from '../src/data/brake-stops.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import type { BodyCarId } from '../src/data/ids.ts';

// Whole stops on ice at 3000 steps a second.
vi.setConfig({ testTimeout: 60_000 });

const LINES = readFileSync(join(import.meta.dirname, '../docs/brake-model.md'), 'utf8').split('\n');
const number = (cell: string): number => Number.parseFloat(cell.replace(',', '.'));

/** Rows of the table whose header has these words, an empty first cell filled from above. */
function table(...words: string[]): string[][] {
  const at = LINES.findIndex((line) => line.startsWith('|') && words.every((w) => line.includes(w)));
  expect(at, `a table with ${words.join(', ')}`).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let k = at + 2; LINES[k]?.startsWith('|'); k++) {
    const cells = LINES[k]!.split('|').slice(1, -1).map((c) => c.trim());
    if (!cells[0]) cells[0] = rows.at(-1)![0]!;
    rows.push(cells);
  }
  return rows;
}
const within = (cell: string, now: number, what: string): void => expect(Math.abs(number(cell) / now - 1), `${what}: the document says ${cell}, the run ${now.toFixed(1)}`).toBeLessThan(0.02);

const CARS: ReadonlyArray<readonly [string, string, TyreId]> = [
  ['GT4', 'porsche-718-cayman-gt4', 'semi'],
  ['E30', 'bmw-m3-e30', 'street'],
  ['Tesla', 'tesla-model-3-lr-awd', 'street'],
];

describe('the tables of docs/brake-model.md', () => {
  it('say what the stops from 100 km/h give', () => {
    const rows = table('ABS, м', 'Ідеальна ABS, м', 'Заблоковані, м');
    const roads: ReadonlyArray<readonly [string, SurfaceId]> = [['сухо', 'dry'], ['лід', 'ice']];
    for (const [name, car, tyre] of CARS) {
      for (const [word, surface] of roads) {
        const row = rows.find((r) => r[0]!.startsWith(name) && r[1] === word)!;
        const request = { car: car as BodyCarId, tyre, surface, fromKmh: Kmh(100) };
        within(row[2]!, stopRunOf(request).finish().result.brakingM, `${name}, ${word}`);
        const mu = new Float64Array(4).fill(roadShare(tyre, surface));
        within(row[3]!, idealStopM({ chassis: brakeChassis(car, tyre), fromMs: Ms(100 / 3.6), surfaceMu: mu })!, `${name}, ${word}, ideal`);
      }
    }
  });

  it('say how far the car turns on a split road under the usual control', () => {
    const rows = table('Select-low', 'GMA немає');
    for (const [name, car, tyre] of CARS) {
      const row = rows.find((r) => r[0]!.startsWith(name) && r[1] === 'водій' && r[2] === 'так')!;
      const [metres, yaw] = row[4]!.split(/ м, /) as [string, string];
      const run = stopRunOf({ car: car as BodyCarId, tyre, fromKmh: Kmh(100), surface: ['ice', 'dry', 'ice', 'dry'], sides: { selectLow: true, yawDelayS: S(1) }, hands: DEFAULT_HANDS });
      const { brakingM, maxYaw } = run.finish().result;
      within(metres, brakingM, name);
      expect(Math.abs(number(yaw) - (maxYaw * 180) / Math.PI), name).toBeLessThan(0.3);
    }
  });

  it('say how far the Tesla goes with its motors, on a dry road and on ice', () => {
    const rows = table('Педаль', 'Мотори, кДж');
    const way = (surface: SurfaceId): number => blendRunOf({ car: 'tesla-model-3-lr-awd', fromKmh: Kmh(100), askG: 0.2, surface }).finish().result.metres;
    within(rows.find((r) => r[0] === 'звичайна батарея' && r[1] === 'акселератор')![2]!, way('dry'), 'dry');
    within(rows.find((r) => r[0] === 'лід' && r[1] === 'акселератор')![2]!, way('ice'), 'ice');
  });
});
