// The types of tyre against every published test of src/data/tyre-tests.ts: the figure as printed, the friction it
// means, the model's own and whether it falls inside the type's band.
// node scripts/tyre-table.ts   What the rows mean: docs/tyre-model.md.
//
// A comparison ("so much longer than the summer tyre") is held as a ratio of friction, a lap as per cent of its time.
// A row whose model a later stage brings says which.

import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { checkTest, laterStage } from '../src/data/tyre-check.ts';
import { TYRE_SOURCES, TYRE_TESTS, type Change, type TyreFigure, type TyreTest } from '../src/data/tyre-tests.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { surfaceGrip, treadTemperature } from '../src/tyres/grip.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { Celsius } from '../src/shared/units.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';

/** The hot hatch of the lap stands in for the cars of the lap tests: a lap answers friction alike in every car. */
const LAP_CAR = SUMP_CARS.find((c) => c.vehicle.carId === 'civic-type-r-fk8')!;
const lapDesign = designFromSpec(engineById(LAP_CAR.engineId)!);
const lapTime = (type: TyreId): number => lapFor(lapDesign, engineFacts(LAP_CAR.engineId) ?? null, LAP_CAR.vehicle, type).lapTime;

const span = ([a, b]: readonly [number, number], digits: number): string => (a === b ? a.toFixed(digits) : `${a.toFixed(digits)}–${b.toFixed(digits)}`);
const changedBy = (by: Change): string => Object.entries(by).map(([what, v]) => (v === true ? what : `${what} ${Array.isArray(v) ? v.join(' → ') : v}`)).join();

function printed(figure: TyreFigure): string {
  switch (figure.kind) {
    case 'stop': return `${figure.fromKmh.toFixed(0)}–0: ${span(figure.metres, 1)} m`;
    case 'stopBeside': return `${span(figure.metres, 1)} m, ${figure.other} ${figure.otherMetres} m`;
    case 'stopLonger': return `${figure.fromKmh}–0: ${figure.byMetres > 0 ? '+' : ''}${figure.byMetres} m to ${figure.than}`;
    case 'stillAt': return `${figure.fromKmh}–0: at ${figure.kmh} km/h when ${figure.when} stands`;
    case 'friction': return `μ ${span(figure.mu, 2)}`;
    case 'skidpad': return `${span(figure.g, 2)} g`;
    case 'lapGain': return `lap −${span(figure.percent, 1)} % to ${figure.than}`;
    case 'warmUp': return `lap ${figure.first} s, best ${figure.best} s`;
    case 'aquaplaning': return `floats at ${span(figure.kmh, 0)} km/h`;
    case 'change': return `${figure.of} ${span(figure.percent, 1)} % (${changedBy(figure.by)})`;
    case 'life': return `${span(figure.km, 0)} km`;
  }
}

const road = (t: TyreTest): string => (t.road ? `${span(t.road, 0)} °C` : '—');

function table(tests: readonly TyreTest[]): void {
  console.log(`${'test'.padEnd(26)} ${'type'.padEnd(9)} ${'road'.padEnd(6)} ${'at'.padEnd(10)} ${'published'.padEnd(46)} ${'measured'.padStart(8)} ${'model'.padStart(7)}  band   verdict`);
  let inside = 0;
  let checked = 0;
  for (const t of tests) {
    const at = `${t.id.padEnd(26)} ${t.type.padEnd(9)} ${t.surface.padEnd(6)} ${road(t).padEnd(10)} ${printed(t.figure).padEnd(46)}`;
    const check = checkTest(t, lapTime);
    if (!check) {
      console.log(`${at} ${'—'.padStart(8)} ${'—'.padStart(7)}         stage ${laterStage(t)}`);
      continue;
    }
    checked++;
    if (check.inside) inside++;
    const digits = check.as === 'lap' ? 1 : 3;
    console.log(`${at} ${check.measured.toFixed(digits).padStart(8)} ${check.model.toFixed(digits).padStart(7)} ±${check.band.toFixed(digits).padEnd(6)} ${check.inside ? 'inside' : `OUT, ${(100 * (check.model / check.measured - 1)).toFixed(0)} %`}${check.as === 'friction' ? '' : `  (${check.as})`}`);
  }
  console.log(`${inside} of ${checked} inside the band of their type; ${tests.length - checked} wait for a later stage`);
}

console.log('\nTests that were read');
table(TYRE_TESTS.filter((t) => t.status === 'measured'));
console.log('\nExcerpts nobody has checked: not shown on the site');
table(TYRE_TESTS.filter((t) => t.status === 'unchecked'));

const ROADS: Readonly<Record<SurfaceId, readonly number[]>> = { dry: [-20, -4, 7, 20, 33, 45], wet: [2, 7, 16, 30], snow: [-3], ice: [0, -5, -14] };
console.log('\nThe model: friction by the temperature of the road, °C (dry: without a heat model the tread stands 20 K above it)');
console.log(`${''.padEnd(10)}${Object.entries(ROADS).flatMap(([s, ts]) => ts.map((t) => `${s} ${t}`.padStart(9))).join('')}`);
for (const id of Object.keys(TYRE_TYPES) as TyreId[]) {
  const cells = (Object.keys(ROADS) as SurfaceId[]).flatMap((s) => ROADS[s].map((t) => surfaceGrip(id, s, treadTemperature(s, Celsius(t))).toFixed(3).padStart(9)));
  console.log(`${id.padEnd(10)}${cells.join('')}`);
}

console.log('\nSources');
for (const [id, s] of Object.entries(TYRE_SOURCES)) console.log(`${id.padEnd(22)} ${s.title}${s.url ? `, ${s.url}` : ''}`);
