// Ten laps from cold tyres on five types and three days: what docs/tyre-model.md prints. The road is 10 °C warmer than
// the air on a warm day and as cold as the air on a cold one.
// node scripts/attack-table.ts [car] [laps]

import { CARS } from '../src/data/cars.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { attackSpec } from '../src/lubrication/attack-scenario.ts';
import { lapFor, lapPowertrain } from '../src/lubrication/scenario.ts';
import { BarGauge, Celsius } from '../src/shared/units.ts';
import { AttackRun, bestLap } from '../src/tyres/attack.ts';
import { tyreVertical } from '../src/vehicle/tyre-data.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { RL, WHEELS } from '../src/vehicle/wheel-bus.ts';
import { askedRecordCar } from './asked-car.ts';

const [carId = 'porsche-718-cayman-gt4', laps = '10'] = process.argv.slice(2);
const scene = SUMP_CARS.find((c) => c.vehicle.carId === carId);
if (!scene) throw new Error(`${carId}: not a car of the oil page`);
const design = designFromSpec(engineById(scene.engineId)!);
const published = engineFacts(scene.engineId) ?? null;
const powertrain = lapPowertrain(design, published, scene.vehicle);

const TYPES: readonly TyreId[] = ['street', 'track200', 'semi', 'slick', 'winter'];
const DAYS = [[5, 5], [20, 30], [30, 40]] as const;

let passes = 0;
const before = process.cpuUsage();
for (const [air, road] of DAYS) {
  console.log(`\nair ${air} °C, road ${road} °C: seconds a lap; the hotter rear wheel after the last one, skin / bulk °C, bar`);
  for (const tyre of TYPES) {
    const bar = BarGauge(tyreVertical(tyre).nominalBar);
    const run = new AttackRun(attackSpec(CARS[askedRecordCar(carId)], scene.vehicle, powertrain, {
      tyre, sizes: null, pressures: [bar, bar], air: Celsius(air), road: Celsius(road), laps: +laps, pace: 'flat-out', resetAfter: null,
    }));
    while (!run.advance(1)) passes++;
    passes++;
    const last = run.laps.at(-1)!;
    const end = last.surface.length - WHEELS;
    const w = last.bulk[end + RL]! > last.bulk[end + RL + 1]! ? RL : RL + 1;
    const at = (a: Float32Array, digits = 0): string => a[end + w]!.toFixed(digits);
    const canonical = lapFor(design, published, scene.vehicle, tyre).lapTime;
    console.log(`${tyre.padEnd(9)} ${run.laps.map((lap) => lap.trace.lapTime.toFixed(1)).join('  ')}   best ${bestLap(run.laps)!.number}, without heat ${canonical.toFixed(1)}   ${at(last.surface)}/${at(last.bulk)} ${at(last.pressure, 2)}`);
  }
}
const { user, system } = process.cpuUsage(before);
console.log(`\n${((user + system) / 1000 / (passes / 2)).toFixed(0)} ms of CPU a lap of two passes`);
