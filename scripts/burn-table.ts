// The designer's burn against the cylinder model at the same air: peak pressure, the retard knock asks for, and what a late
// or early spark costs. Run after changing src/designer/burn.ts or src/combustion/:
//   node scripts/burn-table.ts [engine id...]

import { runCycle } from '../src/combustion/cycle.ts';
import { findMbt, knockLimit } from '../src/combustion/mbt.ts';
import { FULL_THROTTLE, SANDIA, sandiaAt } from '../src/combustion/reference.ts';
import { engineById } from '../src/data/engines.ts';
import { timingKept } from '../src/designer/burn.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { FUELS } from '../src/designer/fuels.ts';
import { evaluate, Model } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { chargedWith, cylinderOf, airPerCylinder } from '../src/engine/cylinder-of.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { CrankDegrees, CrankRpm, KelvinAbsolute, Pascals } from '../src/shared/units.ts';

const ids = process.argv.slice(2);
const f = (v: number | undefined | null, w: number, d = 0): string => (v == null ? '-' : v.toFixed(d)).padStart(w);

console.log('Knock in the cylinder model against the engine it was measured on (Sandia: CR 12, RON 98, 1400 rpm; CA50 at the limit)');
for (const { pressure, ca50 } of SANDIA) console.log(`  ${f(pressure * 100, 4)} kPa  model ${f(knockLimit(sandiaAt(pressure).cylinder, sandiaAt(pressure).operating, 98)?.record.sums.ca50, 5, 1)}°  measured ${ca50}°`);

console.log('\nengine                          rpm   CR  fuel   air |  peak, bar        | retard            | 6°, 16° late, 10° early lose, %');
console.log('                                                    | model  cycle  /   | model  cycle      | model              cycle');
let sum = 0;
let count = 0;
for (const id of ids.length ? ids : ['i1', 'v6-90', 'i8', 'v8-cross', 'i4/corolla-18-2zr-fe', 'v10/dodge-viper-84', 'v12', 'b6', 'i4', 'i6', 'b4', 'i4/civic-type-r-k20c1', 'i3/fiesta-10-ecoboost', 'w16']) {
  const spec = engineById(id)!;
  // Without its phaser: the cylinder reads the parked cams of an engine and the model the middle of their travel.
  const design = resolveDesign({ ...designFromSpec(spec), factory: null, camPhaser: 'none' });
  const engine = buildEngine(designToSpec(design, evaluate(design)));
  const cylinder = cylinderOf(engine);
  const model = new Model(design);
  const fuel = FUELS[design.fuel];
  if (fuel.diesel) continue;
  for (const share of [0.22, 0.45, 0.9]) {
    const rpm = Math.round((design.rpmLimit * share) / 100) * 100;
    const p = model.at(CrankRpm(rpm), { throttle: 1, lambda: design.lambda, noBoost: false });
    // The air's temperature at the valve is the model's own: outside air through the charger and its cooler, cooled by the fuel.
    const density = (p.fillRatio / p.volumetricEfficiency) * (101300 / (287 * 298));
    const intake = (p.boostBar * 1e5 + 101300) / (287 * density);
    const start = { ...FULL_THROTTLE, speed: CrankRpm(rpm), lambda: design.lambda, spark: CrankDegrees(-20), intakeTemperature: KelvinAbsolute(intake), intakePressure: Pascals(p.boostBar * 1e5 + 101300), exhaustPressure: Pascals(p.backpressureBar * 1e5 + 101300) };
    const operating = chargedWith(cylinder, start, airPerCylinder(engine, p.fillRatio));
    const limit = knockLimit(cylinder, operating, fuel.octane);
    const { spark, record } = findMbt(cylinder, operating);
    const lost = (late: number): string => f(100 * (1 - runCycle(cylinder, { ...operating, spark: CrankDegrees(spark + late) }).sums.netWork / record.sums.netWork), 5, 1);
    const peak = (limit?.record.sums.peakPressure ?? 0) / 1e5;
    // Both at the model's own timing: the peaks compare only there.
    const same = runCycle(cylinder, { ...operating, spark: CrankDegrees(spark + p.knockRetard) }).sums.peakPressure / 1e5;
    sum += p.peakPressureBar / same;
    count++;
    console.log(`${id.padEnd(28)} ${f(rpm, 6)} ${f(design.compression, 4, 1)}  ${design.fuel.padEnd(5)} ${f(p.fillRatio, 4, 2)} | ${f(p.peakPressureBar, 5)} ${f(same, 6)} ${f(p.peakPressureBar / same, 5, 2)} | ${f(p.knockRetard, 5)} ${limit ? f(limit.retard, 6, 1) : '   >40'} ${f(peak, 5)} | ${[6, 16, -10].map((l) => f(100 * (1 - timingKept(CrankDegrees(l), model.burnDegrees(CrankRpm(rpm)))), 5, 1)).join(' ')}  ${[6, 16, -10].map(lost).join(' ')}`);
  }
}
console.log(`mean peak, model over cycle: ${(sum / count).toFixed(3)}`);
