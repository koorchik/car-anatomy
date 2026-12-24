// The heat runs of a car's brakes, printed: the row of stops, the descent and the laps of src/brakes/runs/.
// node scripts/brake-heat.ts [car=porsche-718-cayman-gt4] [option=…] [tyre=semi] [surface=wet] [run=stops|descent|laps]
//   [gear=3] [grade=8] [speed=60] [stops=10] [laps=8] [pace=0.7] [ducts=1] [water=0.035] [stand=1800]
// Without `run` all three. Gears count from 1; without one the clutch is open.

import { newHeatMoment, sampleHeat } from '../src/brakes/runs/heat-record.ts';
import type { HeatRunOptions } from '../src/brakes/runs/heat-run.ts';
import { DUCT_FACTOR } from '../src/brakes/thermal.ts';
import { Ms, S } from '../src/brakes/units.ts';
import { heatRunOf, type HeatRequest } from '../src/data/brake-heat.ts';
import { carById } from '../src/data/cars.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { askedCar } from './asked-car.ts';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=') as [string, string]));
const num = (key: string): number | undefined => (args[key] === undefined ? undefined : Number(args[key]));
/** Only what was given: what is left out keeps the protocol's own value. */
const given = <T extends object>(fields: { [K in keyof T]: T[K] | undefined }): Partial<T> =>
  Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Partial<T>;

const car = askedCar(args.car ?? 'porsche-718-cayman-gt4');
const gear = args.gear === undefined ? undefined : Number(args.gear) - 1;
const speed = args.speed === undefined ? undefined : Ms(Number(args.speed) / 3.6);
const heat = given<HeatRunOptions>({ airflow: args.ducts ? DUCT_FACTOR : undefined, water: num('water'), stand: args.stand === undefined ? undefined : S(Number(args.stand)) });
const runs: Readonly<Record<string, HeatRequest['run']>> = {
  stops: { kind: 'stops', ...given({ stops: num('stops'), from: speed, gear }) },
  descent: { kind: 'descent', ...given({ grade: args.grade === undefined ? undefined : Number(args.grade) / 100, speed, gear }) },
  ...(carById(car) ? { laps: { kind: 'laps', ...given({ laps: num('laps'), pace: num('pace') }) } } : {}),
};

const table = (rows: ReadonlyArray<readonly string[]>): void => {
  const wide = rows[0]!.map((_, c) => Math.max(...rows.map((r) => r[c]!.length)));
  for (const r of rows) console.log(`  ${r.map((x, c) => x.padStart(wide[c]!)).join('  ')}`);
};
const pair = (of: readonly number[]): string => of.map((x) => x.toFixed(0)).join(' / ');

for (const [name, run] of Object.entries(runs)) {
  if (args.run && args.run !== name) continue;
  const record = heatRunOf({
    car, option: args.option ?? null, run, heat,
    ...given<Pick<HeatRequest, 'tyre' | 'surface'>>({ tyre: args.tyre as TyreId | undefined, surface: args.surface as SurfaceId | undefined }),
  }).finish();
  const { stops, laps, energy, fluidMax, fluidAt, lostAt, standsAt } = record.result;
  console.log(`\n${car}, ${name}: °C of a front / a rear disc or drum`);
  if (stops.length) table([['stop', 'm', 's', 'pedal N', 'before', 'after', 'face'], ...stops.map((s, i) => [`${i + 1}`, s.metres.toFixed(1), s.seconds.toFixed(2), s.pedalN.toFixed(0), pair(s.before), pair(s.after), pair(s.face)])]);
  if (laps.length) table([['lap', 's', 'pedal N', 'coldest', 'hottest', 'short of, m/s²'], ...laps.map((l, i) => [`${i + 1}`, l.seconds.toFixed(1), l.pedalN.toFixed(0), pair(l.coldest), pair(l.hottest), l.missing.toFixed(1)])]);
  if (name === 'descent') {
    const m = newHeatMoment();
    const rows = [['min', 'km/h', 'pedal N', 'brakes kW', 'engine kW', 'disc', 'fluid']];
    // The descent's last moment is also the first of the stop at its foot, so look just before each.
    for (let min = 0; min <= 20; min += 4) {
      sampleHeat(record, min * 60 - 0.5, m);
      rows.push([`${min}`, (m.v * 3.6).toFixed(0), m.pedalN.toFixed(0), (m.powerW.reduce((a, b) => a + b, 0) / 1000).toFixed(1), ((m.engineN * m.v) / 1000).toFixed(1), pair([m.bulk[0]!, m.bulk[2]!]), pair([m.fluid[0]!, m.fluid[2]!])]);
    }
    table(rows);
    if (lostAt !== null) console.log(`  the brakes lost the car after ${lostAt.toFixed(0)} s`);
  }
  const mj = (x: number): string => (x / 1e6).toFixed(2);
  console.log(`  MJ: ${mj(energy.kinetic)} of speed + ${mj(energy.grade)} of slope = ${mj(energy.brakes)} brakes + ${mj(energy.tyres)} tyres + ${mj(energy.drag)} air and rolling + ${mj(energy.engine)} engine`);
  console.log(`  fluid: ${fluidMax.toFixed(0)} °C at most${standsAt !== null && fluidAt > standsAt ? `, ${((fluidAt - standsAt) / 60).toFixed(0)} min after stopping` : ''}`);
}
