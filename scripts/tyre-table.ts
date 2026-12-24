// The types of tyre against every published test of src/data/tyre-tests.ts: the figure as printed, the friction it
// means, the model's own and whether it falls inside the type's band.
// node scripts/tyre-table.ts   What the rows mean: docs/tyre-model.md.
//
// The last table puts other tyres on the front of one car, wider, narrower and at other pressures (src/tyres/size.ts,
// water.ts): the patch, the peak, the speed it floats up at.
//
// A comparison ("so much longer than the summer tyre") is held as a ratio of friction, a lap as per cent of its time.
// A row whose model a later stage brings says which.

import { engineById, engineFacts } from '../src/data/engines.ts';
import { brakeChassis, chassisCars } from '../src/data/brake-stops.ts';
import { CARS } from '../src/data/cars.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { checkTest, laterStage } from '../src/data/tyre-check.ts';
import { TYRE_SOURCES, TYRE_TESTS, type Change, type TyreFigure, type TyreTest } from '../src/data/tyre-tests.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { surfaceGrip, treadTemperature } from '../src/tyres/grip.ts';
import { fitTyre, sizeFactors } from '../src/tyres/size.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { spinUpSpeed } from '../src/tyres/water.ts';
import { BarGauge, Celsius, G, Millimetres, mpsToKmh, Newtons } from '../src/shared/units.ts';
import { antiLockLonger } from '../src/suspension/brake-turn.ts';
import { gripChassisFor, steadyLimits } from '../src/suspension/lap.ts';
import { drivingMassKg } from '../src/vehicle/mass.ts';
import { lateralPeakN } from '../src/vehicle/tyre.ts';
import { patchLengthM } from '../src/vehicle/patch-length.ts';
import { tyreVertical, verticalStiffness } from '../src/vehicle/tyre-data.ts';
import { sizedVertical } from '../src/vehicle/tyre-rating.ts';
import { outerDiameterM, parseTyreSize } from '../src/vehicle/tyre-size.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import type { CarId } from '../src/data/ids.ts';

/** The hot hatch of the lap stands in for the cars of the lap tests: a lap answers friction alike in every car. */
const LAP_CAR = SUMP_CARS.find((c) => c.vehicle.carId === 'civic-type-r-fk8')!;
const lapDesign = designFromSpec(engineById(LAP_CAR.engineId)!);
const lapTime = (type: TyreId): number => lapFor(lapDesign, engineFacts(LAP_CAR.engineId) ?? null, LAP_CAR.vehicle, type).lapTime;

/** Each car on its own tyres: what its tyre holds hardly moves which way of stopping wins. */
const antiLock = (surface: SurfaceId): number => {
  const longer = chassisCars().flatMap((id) => antiLockLonger(brakeChassis(id), surface) ?? []);
  return longer.reduce((sum, share) => sum + share, 0) / longer.length;
};

const span = ([a, b]: readonly [number, number], digits: number): string => (a === b ? a.toFixed(digits) : `${a.toFixed(digits)}–${b.toFixed(digits)}`);
const changedBy = (by: Change): string => Object.entries(by).map(([what, v]) => (v === true ? what : `${what} ${Array.isArray(v) ? v.join(' → ') : v}`)).join();

function printed(figure: TyreFigure): string {
  switch (figure.kind) {
    case 'stop': return `${figure.fromKmh.toFixed(0)}–0: ${span(figure.metres, 1)} m`;
    case 'stopBeside': return `${span(figure.metres, 1)} m, ${figure.other} ${figure.otherMetres} m`;
    case 'stopLonger': return `${figure.fromKmh}–0: ${figure.byMetres > 0 ? '+' : ''}${figure.byMetres} m to ${figure.than}`;
    case 'stopLongerBy': return `+${span(figure.percent, 0)} % to ${figure.than}`;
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
    const check = checkTest(t, lapTime, antiLock);
    if (!check) {
      console.log(`${at} ${'—'.padStart(8)} ${'—'.padStart(7)}         ${laterStage(t) === 'T1d' ? 'stage T1d' : 'not modelled'}`);
      continue;
    }
    checked++;
    if (check.inside) inside++;
    const digits = check.as === 'lap' || check.as === 'speed' ? 1 : 3;
    console.log(`${at} ${check.measured.toFixed(digits).padStart(8)} ${check.model.toFixed(digits).padStart(7)} ±${check.band.toFixed(digits).padEnd(6)} ${check.inside ? 'inside' : `OUT, ${(100 * (check.model / check.measured - 1)).toFixed(0)} %`}${check.as === 'friction' ? '' : `  (${check.as})`}`);
  }
  console.log(`${inside} of ${checked} inside the band of their type; ${tests.length - checked} without an answer`);
}

console.log('\nTests that were read');
table(TYRE_TESTS.filter((t) => t.status === 'measured'));
console.log('\nExcerpts nobody has checked: not shown on the site');
table(TYRE_TESTS.filter((t) => t.status === 'unchecked'));

const ROADS: Readonly<Record<SurfaceId, readonly number[]>> = { dry: [-20, -4, 7, 20, 33, 45], wet: [2, 7, 16, 30], snow: [-3], ice: [0, -5, -14], gravel: [16] };
console.log('\nThe model: friction by the temperature of the road, °C (dry: without a heat model the tread stands 20 K above it)');
console.log(`${''.padEnd(10)}${Object.entries(ROADS).flatMap(([s, ts]) => ts.map((t) => `${s} ${t}`.padStart(9))).join('')}`);
for (const id of Object.keys(TYRE_TYPES) as TyreId[]) {
  const cells = (Object.keys(ROADS) as SurfaceId[]).flatMap((s) => ROADS[s].map((t) => surfaceGrip(id, s, treadTemperature(s, Celsius(t))).toFixed(3).padStart(9)));
  console.log(`${id.padEnd(10)}${cells.join('')}`);
}

/** Water of the tests that name its depth. */
const DEEP_WATER = Millimetres(8);
const signed = (x: number, digits = 1): string => `${x >= 0 ? '+' : ''}${x.toFixed(digits)}`;

/** Other tyres on the front axle, each next to the factory one under the same static load. */
function frontTyres(carId: CarId, type: TyreId): void {
  const car = CARS[carId];
  const factory = parseTyreSize(car.tyre.size);
  const vertical = sizedVertical(type, factory);
  const bar = tyreVertical(type).nominalBar;
  const load = (drivingMassKg(car) * G * car.body.frontShare) / 2;
  const stock = gripChassisFor(car, TYRES[type]);
  const limits = steadyLimits(stock);
  const length = 1000 * patchLengthM(outerDiameterM(factory) / 2, load / verticalStiffness(vertical, bar));
  const { tread, grooves } = TYRE_TYPES[type];
  const peak = (gc: typeof stock): number => lateralPeakN(gc.tyres[0].set, Newtons(load)) / load;
  console.log(`\n${car.name}, front ${car.tyre.size}, ${type}, ${load.toFixed(0)} N on the wheel, ${bar} bar [estimate]; pressure moves no peak, and the skidpad moves only while the front axle is the one at its limit`);
  console.log(`${'width'.padStart(6)} ${'bar'.padStart(5)} ${'patch, mm'.padStart(10)} ${'peak μ'.padStart(7)} ${'%'.padStart(6)} ${'skidpad %'.padStart(10)} ${'K_y %'.padStart(7)} ${'K_z %'.padStart(7)} ${'V_a, 8 mm'.padStart(10)}`);
  for (const [widerBy, more] of [[0, 0], [-20, 0], [20, 0], [0, -0.3], [0, 0.3]] as const) {
    const size = { ...factory, widthMm: Millimetres(factory.widthMm + widerBy) };
    const pressure = BarGauge(bar + more);
    const f = sizeFactors(size, factory, pressure, bar);
    const gc = gripChassisFor(car, TYRES[type], car, [size, null]);
    const stiffer = (f.verticalStiffness * verticalStiffness(vertical, pressure)) / verticalStiffness(vertical, bar);
    const floats = mpsToKmh(spinUpSpeed({ width: size.widthMm, pressure, tread: tread.value, grooves: grooves.value }, DEEP_WATER));
    console.log([
      String(size.widthMm).padStart(6), pressure.toFixed(1).padStart(5), (length * f.patchLength).toFixed(0).padStart(10), peak(gc).toFixed(3).padStart(7), signed(100 * (peak(gc) / peak(stock) - 1)).padStart(6),
      signed(100 * (steadyLimits(gc).skidpad / limits.skidpad - 1)).padStart(10), signed(100 * (fitTyre(stock.tyres[0], f).set.PKY1 / stock.tyres[0].set.PKY1 - 1)).padStart(7), signed(100 * (stiffer - 1)).padStart(7), `${floats.toFixed(0)} km/h`.padStart(10),
    ].join(' '));
  }
}

console.log('\nWidth and pressure: the factory tyre of the car is the zero, for its width is in the friction of the lap already');
const GT4 = 'porsche-718-cayman-gt4';
for (const type of new Set<TyreId>([CARS[GT4].tyre.id, 'semi'])) frontTyres(GT4, type);

console.log('\nSources');
for (const [id, s] of Object.entries(TYRE_SOURCES)) console.log(`${id.padEnd(22)} ${s.title}, ${s.url}`);
