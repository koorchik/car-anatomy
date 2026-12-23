// The heat of the tyres over ten canonical laps, for the fit of src/tyres/thermal.ts: every lap is the same cold-blooded
// one (no friction changes with the temperature, that is the attack's business), so what moves is the heat alone.
// node scripts/tyre-heat-table.ts [car] [air, °C] [road, °C] [laps]   What the figures mean: docs/tyre-model.md.

import { engineById, engineFacts } from '../src/data/engines.ts';
import { CARS } from '../src/data/cars.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { BarGauge, Celsius, Metres, Millimetres, type MetresPerS, type Newtons, type Seconds, type Watts } from '../src/shared/units.ts';
import { lapSlipPower } from '../src/suspension/lap-slip.ts';
import { newWheelGrip } from '../src/suspension/lap-wheels.ts';
import { gripChassisFor } from '../src/suspension/lap.ts';
import { surfaceShare } from '../src/tyres/grip.ts';
import { openAccount } from '../src/tyres/heat-account.ts';
import { rubberOf } from '../src/tyres/rubber.ts';
import { TyreHeat, type HeatedTyre } from '../src/tyres/thermal.ts';
import { sampleDt } from '../src/vehicle/lap.ts';
import { outerDiameterM, parseTyreSize } from '../src/vehicle/tyre-size.ts';
import { tyreVertical } from '../src/vehicle/tyre-data.ts';
import { RL, WHEELS } from '../src/vehicle/wheel-bus.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const [carId = 'porsche-718-cayman-gt4', air = '20', road = '30', laps = '10'] = process.argv.slice(2);
const scene = SUMP_CARS.find((c) => c.vehicle.carId === carId);
const car = CARS[carId];
if (!scene || !car) throw new Error(`${carId}: not a car of the oil page`);
const design = designFromSpec(engineById(scene.engineId)!);

const TYPES: readonly TyreId[] = ['touring', 'street', 'track200', 'semi', 'slick', 'winter'];
console.log(`${car.name}, air ${air} °C, road ${road} °C, ${laps} canonical laps; skin / bulk / gas °C, bar, share of the reference friction; rear wheels, the hotter one`);
for (const type of TYPES) {
  const gc = gripChassisFor(car, TYRES[type]);
  const trace = lapFor(design, engineFacts(scene.engineId) ?? null, scene.vehicle, type);
  const bar = BarGauge(tyreVertical(type).nominalBar);
  const tyre = (size: string): HeatedTyre => {
    const s = parseTyreSize(size);
    return { rubber: rubberOf(type), width: Millimetres(s.widthMm), radius: Metres(outerDiameterM(s) / 2), pressure: bar };
  };
  const [front, rear] = [tyre(car.tyre.size), tyre(car.tyre.sizeRear ?? car.tyre.size)];
  const heat = new TyreHeat([front, front, rear, rear], Celsius(+air), Celsius(+road));
  const { slipJ } = openAccount(heat);
  const power = new Float64Array(WHEELS);
  const grip = newWheelGrip();
  const cells: string[] = [];
  for (let lap = 1; lap <= +laps; lap++) {
    for (let i = 0; i < trace.t.length; i++) {
      lapSlipPower(gc, trace, i, power, grip);
      const v = trace.v[i]! as MetresPerS;
      for (let w = 0; w < WHEELS; w++) heat.step(sampleDt(trace, i) as Seconds, w, power[w]! as Watts, grip.fz[w]! as Newtons, v, v, 'dry');
    }
    if (![1, 3, +laps].includes(lap)) continue;
    const at = (w: number): string => `${heat.surface[w]!.toFixed(0)}/${heat.bulk[w]!.toFixed(0)}/${heat.gas[w]!.toFixed(0)} ${heat.pressure(w).toFixed(2)} ${surfaceShare(type, 'dry', heat.gripTemperature(w, 'dry')).toFixed(3)}`;
    const hotter = (l: number): number => (heat.bulk[l]! > heat.bulk[l + 1]! ? l : l + 1);
    cells.push(`lap ${lap}: front ${at(hotter(0))}  rear ${at(hotter(RL))}`);
  }
  const kw = (w: number): string => (slipJ[w]! / (+laps * trace.lapTime) / 1000).toFixed(1);
  console.log(`${type.padEnd(9)} ${trace.lapTime.toFixed(1)} s  slip ${[0, 1, 2, 3].map(kw).join(' ')} kW\n    ${cells.join('\n    ')}`);
}
