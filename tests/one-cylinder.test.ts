// One cylinder for the whole site (in-cylinder plan, stage Z6): the designer's closed forms (src/designer/physics.ts, burn.ts)
// against the cylinder model of src/combustion/ in every piston engine of the catalogue, on the same air at two speeds.
// The designer stays a few formulas, for it runs thousands of points; here is how far they may stand from the cycle.
//
// Where a closed form cannot follow an engine, that engine is in OUTSIDE with the reason, and the bound stays the same for the
// others. An engine that comes back inside must leave the list. Node scripts/burn-table.ts prints more speeds.

import { describe, expect, it } from 'vitest';
import type { Operating } from '../src/combustion/cylinder.ts';
import { runCycle } from '../src/combustion/cycle.ts';
import { DIESEL, injectionOf } from '../src/combustion/injector.ts';
import { findMbt, knockLimit } from '../src/combustion/mbt.ts';
import { FULL_THROTTLE } from '../src/combustion/reference.ts';
import { ENGINES, engineById } from '../src/data/engines.ts';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { timingKept } from '../src/designer/burn.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import type { Design } from '../src/designer/design.ts';
import { FUELS, type FuelId } from '../src/designer/fuels.ts';
import { evaluate, Model, valveExhaustK } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { airPerCylinder, chargedWith, cylinderOf } from '../src/engine/cylinder-of.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { opensTwice } from '../src/engine/systems-spec.ts';
import { dieselLasts, dieselStart } from '../src/systems/diesel-start.ts';
import { CrankDegrees, CrankRpm, type Degrees, KelvinAbsolute, type Kilograms, type Metres, type Pascals } from '../src/shared/units.ts';

/** Of the rev limit: about where the torque and where the power is greatest. */
const SPEEDS = [0.4, 0.85];

interface Compared {
  id: string;
  rpm: number;
  /** Designer over cylinder. */
  peak: number;
  /** Work lost to a spark 10° late, designer over cylinder; null for a diesel. */
  late: number | null;
  /** Exhaust at the valve, designer less cylinder, K. */
  exhaust: number;
}

/** An engine at one speed in both models: the design without its phaser, for the cylinder reads the parked cams. */
function bench(design: Design, share: number) {
  const model = new Model(design);
  const engine = buildEngine(designToSpec(design, evaluate(design)));
  const { diesel } = FUELS[design.fuel];
  const own = cylinderOf(engine);
  // As the page «Inside the cylinder» has a diesel: a flat head with the injector in the middle.
  const cylinder = diesel ? { ...own, roof: 0 as Degrees, plugOffset: 0 as Metres } : own;
  const rpm = Math.round((design.rpmLimit * share) / 100) * 100;
  const point = model.at(CrankRpm(rpm), { throttle: 1, lambda: design.lambda, noBoost: false });
  // The air's temperature at the valve is the model's own: outside air through the charger, its cooler and the fuel.
  const density = (point.fillRatio / point.volumetricEfficiency) * (101300 / (287 * 298));
  const intakeK = (point.boostBar * 1e5 + 101300) / (287 * density);
  const start: Operating = {
    ...FULL_THROTTLE, speed: rpm as CrankRpm, lambda: design.lambda, spark: -20 as CrankDegrees, intakeTemperature: intakeK as KelvinAbsolute,
    intakePressure: (point.boostBar * 1e5 + 101300) as Pascals, exhaustPressure: (point.backpressureBar * 1e5 + 101300) as Pascals,
  };
  return { model, engine, cylinder, rpm, point, intakeK, start, diesel, air: airPerCylinder(engine, point.fillRatio) };
}

function compare(id: string, share: number): Compared {
  const design = resolveDesign({ ...designFromSpec(engineById(id)!), factory: null, camPhaser: 'none' });
  const { model, engine, cylinder, rpm, point, intakeK, start, diesel, air } = bench(design, share);
  const against = (sums: { peakPressure: number; exhaustTemperature: number }, late: number | null): Compared => ({
    id, rpm, late, peak: (point.peakPressureBar * 1e5) / sums.peakPressure, exhaust: valveExhaustK(point.egtC, KelvinAbsolute(intakeK)) - sums.exhaustTemperature,
  });
  if (diesel) {
    const fuel = (air / (DIESEL.airPerFuel * design.lambda)) as Kilograms;
    const system = engine.spec.systems?.fuelSystem ?? 'diesel-pump';
    const revs = rpm / engine.spec.redlineRpm;
    const injection = injectionOf(fuel, fuel, -dieselStart(revs, 1, system) as CrankDegrees, opensTwice(system), (part) => dieselLasts(revs, part, system));
    const operating = { ...start, fuel: DIESEL, injection };
    return against(runCycle(cylinder, chargedWith(cylinder, operating, air)).sums, null);
  }
  const operating = chargedWith(cylinder, start, air);
  const { spark, record } = findMbt(cylinder, operating);
  const best = record.sums.netWork;
  const at = (late: number) => runCycle(cylinder, { ...operating, spark: (spark + late) as CrankDegrees }).sums;
  // Both at the designer's own timing: the peaks and the exhaust compare only there.
  const same = at(point.knockRetard - design.ignitionOffset);
  return against(same, (1 - timingKept(CrankDegrees(10), model.burnDegrees(CrankRpm(rpm)))) / (1 - at(10).netWork / best));
}

const piston = ENGINES.filter((e) => e.layout.kind !== 'wankel');
const all = piston.flatMap((e) => SPEEDS.map((share) => compare(e.id, share)));

/** Every figure stays inside its bound, but for the engines listed, and each of those is outside at one speed at least. */
function hold(of: (c: Compared) => number | null, inside: (v: number) => boolean, outside: Record<string, string>): void {
  const strays = all.filter((c) => of(c) !== null && !inside(of(c)!));
  expect(strays.filter((c) => !(c.id in outside)).map((c) => `${c.id} at ${c.rpm}: ${of(c)!.toFixed(2)}`)).toEqual([]);
  expect(Object.keys(outside).filter((id) => !strays.some((c) => c.id === id))).toEqual([]);
}

describe('the designer beside the cylinder model', () => {
  it('stands every piston engine of the catalogue on the bench', () => {
    expect(piston.length).toBeGreaterThan(15);
    for (const c of all) for (const v of [c.peak, c.exhaust, c.late ?? 0]) expect(Number.isFinite(v), c.id).toBe(true);
  });

  it('has the peak pressure within 15 %', () => {
    // The designer's burn takes its time from the bore and the piston's speed alone, so it peaks as high whatever the shape.
    hold((c) => c.peak, (v) => v > 0.85 && v < 1.15, {
      'v8-cross': 'two valves put the plug beside the middle of a 103 mm bore: the cycle burns a third longer and peaks lower',
      'v6-90': 'the same with 97 mm, at high speed',
      b6: '13.3 : 1 on a 102 mm bore leaves a chamber 7 mm high: a flame that flat has little front, and the cycle burns longer',
    });
  });

  it('has the same of every diesel with injection into the cylinder, the variants of the pages too', () => {
    const ids = Object.entries(ENGINE_VARIANTS).flatMap(([page, { variants }]) => variants.map((v) => `${page}/${v.id}`));
    const direct = ids.filter((id) => engineById(id)!.fuel === 'diesel' && engineById(id)!.systems?.fuelSystem !== 'diesel-idi');
    expect(direct).toContain('i4d/vw-20-tdi-ea288');
    for (const { id, rpm, peak } of direct.flatMap((id) => SPEEDS.map((share) => compare(id, share)))) {
      // A lorry's red line is 1800 rpm: by its share of that the fuel starts as early as a car's at 3700, and has twice the time to burn.
      const least = id === 'i6d/mercedes-actros-om471' ? 0.8 : 0.85;
      expect(peak, `${id} at ${rpm}`).toBeGreaterThan(least);
      expect(peak, `${id} at ${rpm}`).toBeLessThan(1.15);
    }
  });

  it('loses as much torque to a spark 10° late, within a factor of 1.5', () => {
    hold((c) => c.late, (v) => v > 1 / 1.5 && v < 1.5, {
      'v8-cross': 'near the limiter its burn takes 39° and the best timing is a plateau: 10° move the work by less than a hundredth',
    });
  });

  it('has the exhaust at the valve within 80 K', () => {
    // WALL_UNITS is held to published exhaust temperatures, a little cooler than the cycle everywhere: 45 K on the mean.
    hold((c) => c.exhaust, (v) => Math.abs(v) < 80, {
      b2: 'the smallest chamber but the triple\'s, 74 by 70 mm: the designer\'s wall law takes twice what the cycle\'s walls do',
      f12: 'the next smallest, 82 by 78 mm, at low speed for the same reason',
    });
  });

  it('ranks the petrols the same: the less octane, the later the spark', () => {
    const fuels: FuelId[] = ['ai92', 'ai95', 'ai98', 'race'];
    for (const id of ['i3', 'i6', 'b6']) {
      const base = designFromSpec(ENGINES.find((e) => e.id === id)!);
      const retards = fuels.map((fuel) => {
        const design = resolveDesign({ ...base, fuel, factory: null, camPhaser: 'none' });
        const { cylinder, point, start, air } = bench(design, 0.25);
        return { designer: point.knockRetard, cylinder: knockLimit(cylinder, chargedWith(cylinder, start, air), FUELS[fuel].octane)?.retard ?? 40 };
      });
      for (let i = 1; i < fuels.length; i++) {
        for (const model of ['designer', 'cylinder'] as const) expect(retards[i]![model], `${id} on ${fuels[i]}, ${model}`).toBeLessThanOrEqual(retards[i - 1]![model]);
      }
      for (const model of ['designer', 'cylinder'] as const) expect(retards[0]![model], `${id}, ${model}`).toBeGreaterThan(retards.at(-1)![model]);
    }
  }, 60000);
});
