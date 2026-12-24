// The cycle of src/combustion/, petrol and diesel, against its sources, at every speed and not only where the tests hold it, and what a
// cycle costs. Codes of the sources as in docs/research/in-cylinder.md; docs/in-cylinder-model.md reads this table.
//
//   node scripts/cylinder-table.ts

import type { Operating } from '../src/combustion/cylinder.ts';
import { runCycle } from '../src/combustion/cycle.ts';
import { firstBurnRate, peakBurnRate, steepestRise } from '../src/combustion/diesel.ts';
import { knockOf } from '../src/combustion/knock.ts';
import { findMbt, knockLimitedSpark } from '../src/combustion/mbt.ts';
import { AJ133, AJ133_FIRED, F1A, F1A_PLAIN, F1A_POINTS, F1A_UNSEEN, FULL_THROTTLE, JETS_MEASURED, jetsAt, PART_THROTTLE, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import { FUELS } from '../src/designer/fuels.ts';
import { CrankDegrees, CrankRpm, kelvinToCelsius, Pascals, PA_PER_BAR, type JoulesPerKg, type KelvinAbsolute } from '../src/shared/units.ts';

const SPEEDS = [1000, 1500, 2000, 3000, 4500, 6000];
const cylinder = SQUARE_HALF_LITRE;
const at = (speed: number, rest: Partial<Operating> = {}): Operating => ({ ...FULL_THROTTLE, speed: CrankRpm(speed), ...rest });
const bar = (p: Pascals): number => p / PA_PER_BAR;
const cells = (...values: (string | number)[]): void => console.log(values.map((v, i) => (i ? String(v).padStart(13) : String(v).padEnd(12))).join(''));
const mark = (value: number, low: number, high: number, digits = 1): string => `${value.toFixed(digits)}${value < low || value > high ? ' !' : '  '}`;

console.log('A "!" marks a figure outside the band its source allows.\n');

console.log('AJ133, 1500 rpm, 1.0 bar and 309 K at inlet closing (Conway, table 3.6, figure 4.25)');
const motored = runCycle(AJ133, { ...AJ133_FIRED, fire: false }).sums;
const fired = runCycle(AJ133, AJ133_FIRED).sums;
console.log(`  without fire       ${mark(bar(motored.peakPressure), 22.5, 24.5)}bar      measured 23.5 ± 1`);
console.log(`  spark 7° before    ${mark(bar(fired.peakPressure), 40.75, 50.75)}bar      measured 45.75 ± 5`);
console.log(`  at                 ${mark(fired.peakAngle, 22, 32)}° ATDC   measured 27 ± 5\n`);

console.log('Burning at 1500 rpm and part throttle, 0.38 bar (MIT-9: about 15, 25 and 35°)');
{
  const { spark, record } = findMbt(cylinder, PART_THROTTLE);
  const s = record.sums;
  const parts = [s.ca10!, s.ca50!, s.ca90!].map((a, i) => mark(a - spark, [11, 21, 31][i]!, [19, 29, 39][i]!));
  console.log(`  0-10 %, 0-50 %, 0-90 %: ${parts.join(' ')}; pumping ${bar(s.pumpingPressure).toFixed(2)} bar\n`);
}

console.log('The best spark and what a late one loses, full throttle, λ = 1 (peak 12-18°; 6° late 0.5-2 %, 16° late 6-11 %)');
cells('rpm', 'spark', 'peak, bar', 'at', 'CA50', '0-90 %', '6° late', '16° late', 'exhaust, C');
for (const speed of SPEEDS) {
  const { spark, record } = findMbt(cylinder, at(speed));
  const s = record.sums;
  const loss = (late: number): number => 100 * (1 - runCycle(cylinder, at(speed, { spark: CrankDegrees(spark + late) })).sums.netWork / s.netWork);
  cells(speed, spark.toFixed(1), bar(s.peakPressure).toFixed(1), mark(s.peakAngle, 12, 18), s.ca50!.toFixed(1), (s.ca90! - spark).toFixed(1),
    mark(loss(6), 0.5, 2, 2), mark(loss(16), 6, 11, 2), kelvinToCelsius(s.exhaustTemperature).toFixed(0));
}

console.log('\nThe mixture of the most work at the best spark (0.85-0.95), and of the hottest exhaust (0.95-1.05)');
cells('rpm', 'best λ', 'λ = 1 loses', 'hottest λ');
for (const speed of SPEEDS) {
  const lambdas = Array.from({ length: 31 }, (_, i) => 0.8 + i / 100);
  const sums = lambdas.map((lambda) => findMbt(cylinder, at(speed, { lambda })).record.sums);
  const top = (of: number[]): number => lambdas[of.indexOf(Math.max(...of))]!;
  const work = sums.map((s) => s.netWork);
  cells(speed, mark(top(work), 0.85 - 1e-9, 0.95 + 1e-9, 2), `${(100 * (1 - work[20]! / Math.max(...work))).toFixed(2)} %`,
    mark(top(sums.map((s) => s.exhaustTemperature)), 0.95 - 1e-9, 1.05 + 1e-9, 2));
}

console.log('\nThe earliest spark without knock at compression 12.5, λ = 1, an alcohol\'s charge cooled by its vapour; the best spark beside it');
{
  const squeezed = { ...cylinder, compression: 12.5 };
  const speeds = [1500, 3000, 6000];
  cells('fuel', ...speeds.flatMap((n) => [`${n}: limit`, 'best']), 'share', 'at', 'ring, kHz');
  for (const id of ['ai92', 'ai95', 'ai98', 'race', 'e85', 'methanol'] as const) {
    const { octane, afr, lhv, chargeCooling } = FUELS[id];
    const burning = (n: number): Operating => at(n, { fuel: { airPerFuel: afr, heat: (lhv * 1e6) as JoulesPerKg, octane }, intakeTemperature: (FULL_THROTTLE.intakeTemperature - (chargeCooling - FUELS.ai95.chargeCooling)) as KelvinAbsolute });
    const pairs = speeds.map((n) => {
      const { spark, record } = findMbt(squeezed, burning(n));
      return { spark, limit: knockLimitedSpark(squeezed, { ...burning(n), spark }, record.sums.next), knock: knockOf(record) };
    });
    // The knock of the best spark at the first of the speeds.
    const { knock } = pairs[0]!;
    cells(id, ...pairs.flatMap((p) => [p.limit === null ? 'none' : p.limit.toFixed(1), p.spark.toFixed(1)]), ...(knock ? [`${(100 * knock.share).toFixed(0)} %`, knock.angle.toFixed(1), (knock.frequency / 1e3).toFixed(2)] : ['-', '-', '-']));
  }
}

console.log('\nA pre-chamber\'s burn over a plug\'s, 1500 rpm and 3.3 bar (MAHLE, US 8857405, figures 9B and 9C, ± 0.07)');
cells('λ', '0-10 %', 'measured', '10-90 %', 'measured');
for (const { lambda, plug, jets } of JETS_MEASURED) {
  const [a, b] = [false, true].map((prechamber) => {
    const { spark, record: { sums } } = findMbt(cylinder, { ...jetsAt(lambda), prechamber });
    return [sums.ca10! - spark, sums.ca90! - sums.ca10!];
  });
  const over = [0, 1].flatMap((i) => {
    const measured = jets[i]! / plug[i]!;
    return [mark(b![i]! / a![i]!, measured - 0.07, measured + 0.07, 2), measured.toFixed(2)];
  });
  cells(lambda, ...over);
}

console.log('\nThe first law and the processor time of a cycle, 3000 rpm (limits: 1 % at 1°, 0.6 % at 0.5°; 6 ms at 0.5°)');
cells('step', 'left over', 'ms a cycle');
for (const step of [1, 0.5, 0.25]) {
  let error = 0;
  let best = Infinity;
  for (let round = 0; round < 4; round++) {
    const start = process.cpuUsage().user;
    let cycles = 0;
    for (let i = 0; i < 25; i++) {
      const { sums } = runCycle(cylinder, at(3000, { step: CrankDegrees(step), spark: CrankDegrees(-15 - i) }));
      cycles += sums.cycles;
      error = Math.max(error, Math.abs(sums.energyError));
    }
    best = Math.min(best, (process.cpuUsage().user - start) / 1000 / cycles);
  }
  cells(`${step}°`, `${(100 * error).toFixed(3)} %`, best.toFixed(2));
}

console.log('\nDiesel F1A against Politecnico di Torino, with a pilot (burn rate ± 30 %, angle ± 1.5°; the last two were never fitted)');
cells('rpm', 'load', 'burn, %/°', 'measured', 'peak at', 'measured', 'peak, bar', 'delay, ms', 'main lit', 'left over');
for (const { name, burnRate, peakAngle, operating } of [...F1A_POINTS, ...F1A_UNSEEN]) {
  const r = runCycle(F1A, { ...operating, step: CrankDegrees(1) });
  const rate = peakBurnRate(r).rate;
  cells(operating.speed, name.split(', ')[1]!, mark(100 * rate, 70 * burnRate, 130 * burnRate), (100 * burnRate).toFixed(1),
    mark(r.sums.peakAngle, peakAngle - 1.5, peakAngle + 1.5), peakAngle, bar(r.sums.peakPressure).toFixed(0),
    r.diesel!.delay!.toFixed(2), r.diesel!.mainIgnition!.toFixed(1), `${(100 * Math.abs(r.sums.energyError)).toFixed(3)} %`);
}

const plain = (title: string, rows: [string, typeof F1A, Operating][]): void => {
  console.log(title);
  cells('', 'delay, ms', 'first burn', 'rise, bar/°', 'peak, bar', 'at', 'burnt, %', 'exhaust, C', 'efficiency');
  for (const [name, c, o] of rows) {
    const r = runCycle(c, o);
    const { sums } = r;
    cells(name, r.diesel!.delay!.toFixed(2), (100 * firstBurnRate(r)).toFixed(1), (steepestRise(r) / PA_PER_BAR).toFixed(1), bar(sums.peakPressure).toFixed(1),
      sums.peakAngle.toFixed(1), (100 * sums.burnt).toFixed(1), kelvinToCelsius(sums.exhaustTemperature).toFixed(0), sums.efficiency.toFixed(3));
  }
};
const { injection } = F1A_PLAIN;
plain('\nCompression: the F1A at 2000 rpm, no boost, no pilot, 20° of injection from 10° before TDC, λ 1.5\n(first burn: right after the ignition, %/°)',
  [12, 13.5, 15, 16.5, 18, 19.5, 21].map((compression) => [String(compression), { ...F1A, compression }, F1A_PLAIN]));
plain('\nLess fuel into the same air: the injector stays open shorter',
  [1.45, 2, 3, 4, 5].map((lambda) => [`λ ${lambda}`, F1A, { ...F1A_PLAIN, lambda, injection: { ...injection!, duration: CrankDegrees(30 / lambda) } }]));
plain('\nA pilot, 1.5° of injection from 18° before TDC, ahead of the main one from 6° before TDC',
  [0, 0.05, 0.1].map((share) => [`${100 * share} %`, F1A,
    { ...F1A_PLAIN, injection: { ...injection!, start: CrankDegrees(-6), pilot: { start: CrankDegrees(-18), duration: CrankDegrees(1.5), share } } }]));
