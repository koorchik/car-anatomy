// The brakes section against what was measured: every row of the plan's validation table, with its
// source, whether the model was fitted on it or only checked, and the model's own figure.
// node scripts/brake-table.ts   What each row means: docs/brake-model.md.
//
// A row whose model comes with a later stage says which; that stage puts the figure in. Exit code 1 when a computed
// figure is out of its band.

import { BOILING, boilingPoint } from '../src/brakes/fluid.ts';
import { COLD_MU, WheelFriction } from '../src/brakes/friction.ts';
import { ALPINE_DESCENT, DESCENT_DISC, runDescent, runTenStops, TEN_STOPS_KERB, TEN_STOPS_MEASURED, vaneShare, type Reading } from '../src/brakes/heat-benchmarks.ts';
import type { BrakeSpec } from '../src/brakes/spec.ts';
import { DISC_LIMITS, DUCT_FACTOR, FITTED, heatBody } from '../src/brakes/thermal.ts';
import { Kmh, Nm, PA_PER_BAR } from '../src/brakes/units.ts';
import { heatRunOf } from '../src/data/brake-heat.ts';
import { idealFrontShare } from '../src/brakes/balance.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { brakingDistance } from '../src/suspension/brake-turn.ts';
import { catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { G } from '../src/vehicle/constants.ts';
import { drivingMassKg } from '../src/vehicle/mass.ts';
import { parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { blendTables } from './brake-table-blend.ts';
import { espFigures, espTables } from './brake-table-esp.ts';
import { splitTables } from './brake-table-split.ts';
import { tractionTables } from './brake-table-traction.ts';
import { stopTables } from './brake-table-stops.ts';

/** Fit: a constant was set by it. Check: none was. Later: its model is not built yet. None: nothing to hold it against. */
type Status = 'fit' | 'check' | 'later' | 'none';

interface Row {
  what: string;
  source: string;
  status: Status;
  target: string;
  model: string;
  ok?: boolean;
}
const rows: Row[] = [];

/** A row with one figure and its band. */
function figure(what: string, source: string, status: Status, value: number, from: number, to: number, unit: string, digits = 0): void {
  rows.push({ what, source, status, target: `${from.toFixed(digits)}–${to.toFixed(digits)} ${unit}`, model: `${value.toFixed(digits)} ${unit}`, ok: value >= from && value <= to });
}
const around = (what: string, source: string, status: Status, value: number, target: number, share: number, unit: string, digits = 0): void =>
  figure(what, source, status, value, target * (1 - share), target * (1 + share), unit, digits);
const later = (what: string, source: string, target: string, stage: string): void => void rows.push({ what, source, status: 'later', target, model: `stage ${stage}` });

const GT4 = 'porsche-718-cayman-gt4';
const E30 = 'bmw-m3-e30';

/** The stop from 100 km/h with every brake beyond the tyres and the ideal anti-lock: cold brakes, as the first stop is. */
function firstStop(car: string, tyre: TyreId): number {
  const spec = rollSpec(catalogueEntry(car)!.design, car);
  return brakingDistance(rollChassis({ ...spec, tyre }), 100 / 3.6)!;
}
const gt4Stop = firstStop(GT4, 'semi');
around('GT4 100–0, semi', 'auto motor und sport, 34.4 m', 'check', gt4Stop, 34.4, 0.1, 'm', 1);
around('GT4 100–0, semi', 'Auto Zeitung, cold, 33.9 m', 'check', gt4Stop, 33.9, 0.1, 'm', 1);
around('GT4 100–0, semi', 'Auto Zeitung, warm, 32.2 m', 'check', gt4Stop, 32.2, 0.1, 'm', 1);
around('E30 100–0, street', 'auto motor und sport 2022, 39.5 m', 'check', firstStop(E30, 'street'), 39.5, 0.15, 'm', 1);
later('Tesla 60–0 mph, street', 'Consumer Reports, 46.3 m', '39.4–53.2 m', 'B6a');
rows.push({ what: 'LuAZ 80–0, 1360 kg', source: 'owner’s manual, 1989', status: 'none', target: '≤ 50.7 m', model: 'a norm, not a measurement; the model stops the car with its driver alone' });
later('Ideal split, formula against FreeCar', 'the axle loads of the settled car', '1 %', 'B1a');

// With the split the GT3's ideal curve gives at 1.25 g, the GT4 crosses its own at β − share over h/L.
{
  const car = carById(GT4)!;
  const critical = (idealFrontShare(brakeCarOf(carById('porsche-911-gt3-991-2')!), 1.25) - car.body.frontShare!) / (cgHeightOf(car).m / car.body.wheelbaseM);
  figure("GT4 with the GT3's split, where the rear locks first", 'docs/research/brakes.md, 2', 'check', critical, 1.03, 1.07, 'g', 2);
}

const at = new Map<number, { surface: number; fluid: number }>();
let vanes = 0;
let pads = 0;
runDescent(DESCENT_DISC, (s, brake) => {
  at.set(s, { surface: brake.surface, fluid: brake.fluid });
  if (s === ALPINE_DESCENT.stopsAt) {
    vanes = vaneShare(brake.flows);
    pads = brake.flows.pads / ALPINE_DESCENT.power;
  }
});
const VOLVO = 'Volvo, Alpine Descent, 2018';
const series = (what: string, of: 'surface' | 'fluid', readings: readonly Reading[], band: number): void => {
  for (const [s, measured] of readings) {
    const value = at.get(s)![of];
    rows.push({ what: `${what}, ${s} s${s > ALPINE_DESCENT.stopsAt ? ', standing' : ''}`, source: VOLVO, status: 'fit', target: `${measured} ± ${band} °C`, model: `${value.toFixed(0)} °C`, ok: Math.abs(value - measured) <= band });
  }
};
series('Disc', 'surface', ALPINE_DESCENT.disc, 30);
series('Fluid', 'fluid', ALPINE_DESCENT.fluid, 10);
{
  let peak = 0;
  for (const [s, t] of at) if (t.fluid > at.get(peak || 1)!.fluid) peak = s;
  rows.push({ what: 'Fluid, hottest', source: VOLVO, status: 'fit', target: 'after the stop, 1410 s', model: `at ${peak} s`, ok: peak > ALPINE_DESCENT.stopsAt });
}

{
  let blocked = 0;
  runDescent(DESCENT_DISC, (s, brake) => void (s === ALPINE_DESCENT.stopsAt && (blocked = brake.surface)), { blockedVanes: true });
  around('Disc with its vanes stopped up, hotter by', `${VOLVO}, simulated`, 'check', blocked - at.get(ALPINE_DESCENT.stopsAt)!.surface, ALPINE_DESCENT.blockedHotter, 0.3, 'K');
}

const ten = runTenStops();
const end = ten[ten.length - 1]!;
const AMS = 'auto motor und sport, by US 6247560';
const { ends } = TEN_STOPS_MEASURED;
figure('Ten stops of a light car, loaded, the end', AMS, 'check', end.after, ends.min, ends.max, '°C');
rows.push({ what: 'The same at the kerb mass', source: 'the patent does not say the load', status: 'none', target: '–', model: `${runTenStops(undefined, { mass: TEN_STOPS_KERB })[9]!.after.toFixed(0)} °C` });
figure('Ten stops, lost before the last', AMS, 'check', ten[ten.length - 2]!.after - end.before, 20, 40, 'K');
{
  // The window is of iron, so the car has its iron discs, standard or not.
  const { spec, options } = brakesOf(GT4)!;
  const iron = (b: BrakeSpec): boolean => b.front.kind === 'disc' && b.front.material === 'iron';
  const option = iron(spec) ? null : options.find((o) => iron(o.spec))!.id;
  const last = (pace: number, airflow: number): number => heatRunOf({ car: GT4, option, tyre: 'semi', run: { kind: 'laps', laps: 8, pace }, heat: { airflow } }).finish().result.laps[7]!.hottest[0];
  const { window, paint } = DISC_LIMITS;
  figure('GT4 iron, 8 laps, ducts, 70 % of the limit', 'AP Racing, window of an iron disc', 'check', last(0.7, DUCT_FACTOR), window.from, window.to, '°C');
  const limit = last(1, 1);
  rows.push({ what: 'GT4 iron, 8 laps, no ducts, at the limit', source: 'AP Racing, red paint', status: 'check', target: `over ${paint.red} °C`, model: `${limit.toFixed(0)} °C`, ok: limit > paint.red });
}

{
  const car = carById(E30)!;
  const front = car.body.frontShare! + cgHeightOf(car).m / car.body.wheelbaseM;
  const torque = Nm((drivingMassKg(car) * G * front * rollingRadiusM(parseTyreSize(car.tyre.size))) / 2);
  around('E30 pressure at 1 g', 'docs/research/brakes.md, 1', 'check', new WheelFriction(brakesOf(E30)!.spec.front).pressureFor(torque, COLD_MU.street, true) / PA_PER_BAR, 65, 0.1, 'bar');
}
for (const surface of ['dry', 'wet'] as const) {
  const cycles = (car: string, tyre: TyreId): Float64Array => stopRunOf({ car, tyre, surface, fromKmh: Kmh(100) }).finish().result.cyclesPerS;
  figure(`ABS cycles, GT4, ${surface}, front`, 'BMW, Fundamentals of ABS', 'check', cycles(GT4, 'semi')[0]!, 2, 15, 'Hz', 1);
  figure(`ABS cycles, E30, ${surface}, the busiest wheel`, 'BMW, Fundamentals of ABS', 'check', Math.max(...cycles(E30, 'street')), 2, 15, 'Hz', 1);
}
for (const { car, first, second, aside } of espFigures()) {
  figure(`${car}, ESP, sine with dwell, yaw after 1 s`, 'FMVSS 126, S5.2.1', 'check', first * 100, 0, 35, '%', 1);
  figure(`${car}, ESP, sine with dwell, yaw after 1.75 s`, 'FMVSS 126, S5.2.2', 'check', second * 100, 0, 20, '%', 1);
  rows.push({ what: `${car}, ESP, sine with dwell, way aside`, source: 'FMVSS 126, S5.2.3', status: 'check', target: 'over 1.83 m', model: `${aside.toFixed(2)} m`, ok: aside >= 1.83 });
}
figure('Share of the pads in the heat', VOLVO, 'fit', pads * 100, 4.5, 8.5, '%', 1);
figure('Share of the vanes in the convection', VOLVO, 'fit', vanes * 100, 45, 61, '%');

const widths = (['what', 'source', 'status', 'target', 'model'] as const).map((k) => Math.max(...rows.map((r) => r[k].length), k.length));
const line = (r: Record<'what' | 'source' | 'status' | 'target' | 'model', string>, mark: string): string =>
  [r.what, r.source, r.status, r.target, r.model].map((text, i) => text.padEnd(widths[i]!)).join('  ') + mark;
console.log(line({ what: 'what', source: 'source', status: 'status', target: 'target', model: 'model' }, ''));
for (const r of rows) console.log(line(r, r.ok === undefined ? '' : r.ok ? '  ok' : '  OUT'));

console.log(`\nFitted on the descent: ${Object.entries(FITTED).map(([k, v]) => `${k} ${v}`).join(', ')}; the test car's ring ${heatBody(DESCENT_DISC).mass.toFixed(1)} kg.`);
console.log(`Boiling, dry / wet (FMVSS 116): ${(Object.keys(BOILING) as (keyof typeof BOILING)[]).map((kind) => `${kind} ${boilingPoint({ kind, water: 0 }).toFixed(0)} / ${boilingPoint({ kind, water: 0.037 }).toFixed(0)} °C`).join(', ')}.`);

stopTables();
splitTables();
blendTables();
espTables();
tractionTables();
if (rows.some((r) => r.ok === false)) process.exitCode = 1;
