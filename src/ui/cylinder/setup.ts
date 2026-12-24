// What a visitor sets on the page «Inside the cylinder», and what the core is given for it. Pure.

import type { Petrol } from '../../combustion/cylinder.ts';
import { FUELS, type FuelId } from '../../designer/fuels.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { CrankDegrees, CrankRpm, JoulesPerKg, KelvinAbsolute } from '../../shared/units.ts';

export type PetrolId = Exclude<FuelId, 'diesel'>;
/** In the order of what each stands before it knocks. */
export const PETROLS: readonly PetrolId[] = ['ai92', 'ai95', 'ai98', 'race', 'e85', 'methanol'];

/**
 * A spark of the visitor's own, or one the page keeps finding as the rest changes: 'best' gives the most work without
 * knock, as an engine's computer picks it, 'most' the most work whether it knocks or not.
 */
export type SparkChoice = CrankDegrees | 'best' | 'most';

export interface CylinderSetup {
  rpm: CrankRpm;
  compression: number;
  lambda: number;
  fuel: PetrolId;
  spark: SparkChoice;
}

/**
 * The sliders. The spark's is in whole degrees from firing TDC: boost and a poor fuel hold it back well past TDC, and the
 * widest bores of the catalogue have their best one 60° before it, with room for a spark that is too early still.
 */
export const SPARK_FROM = -80;
export const SPARK_TO = 30;
export const COMPRESSION = { from: 7, to: 16, step: 0.1 } as const;
export const LAMBDA = { from: 0.7, to: 1.4, step: 0.01 } as const;
export const RPM_STEP = 100;

/** Middling revs, kept inside what the engine turns: where the page opens. */
const PAGE_RPM = 3000;
export const pageRpm = (engine: Engine): CrankRpm =>
  (Math.round(Math.min(engine.spec.redlineRpm * 0.7, Math.max(engine.spec.idleRpm * 1.5, PAGE_RPM)) / RPM_STEP) * RPM_STEP) as CrankRpm;

/** From a little over idle to the red line. */
export function rpmRange(engine: Engine): { from: CrankRpm; to: CrankRpm } {
  const { idleRpm, redlineRpm } = engine.spec;
  const from = Math.min(Math.max(1000, Math.ceil((idleRpm * 1.2) / RPM_STEP) * RPM_STEP), pageRpm(engine));
  return { from: from as CrankRpm, to: Math.max(pageRpm(engine), Math.floor(redlineRpm / RPM_STEP) * RPM_STEP) as CrankRpm };
}

export const within = (v: number, from: number, to: number): number => Math.min(to, Math.max(from, v));

/** Kept on the slider. */
export const clampSpark = (spark: number): CrankDegrees => within(Math.round(spark), SPARK_FROM, SPARK_TO) as CrankDegrees;

export function clampSetup(s: CylinderSetup, engine: Engine): CylinderSetup {
  const rpm = rpmRange(engine);
  return {
    rpm: within(Math.round(s.rpm / RPM_STEP) * RPM_STEP, rpm.from, rpm.to) as CrankRpm,
    compression: Math.round(within(s.compression, COMPRESSION.from, COMPRESSION.to) * 10) / 10,
    lambda: Math.round(within(s.lambda, LAMBDA.from, LAMBDA.to) * 100) / 100,
    fuel: PETROLS.includes(s.fuel) ? s.fuel : 'ai95',
    spark: typeof s.spark === 'number' ? clampSpark(s.spark) : s.spark,
  };
}

/** Under the bonnet the air comes in warmer than outside [estimate]; petrol's vapour has cooled it already. */
export const INTAKE_AIR = 312;

/** A fuel of the designer's as the core takes it. Every vapour is petrol's: an alcohol's cooling is already net of the air its vapour pushes out. */
export function petrolOf(id: PetrolId): Petrol {
  const { afr, lhv, octane } = FUELS[id];
  return { airPerFuel: afr, heat: (lhv * 1e6) as JoulesPerKg, octane };
}

/** The charge in front of the valves: an alcohol's vapour cools it further than petrol's (FuelData.chargeCooling). */
export const chargeTemperature = (id: PetrolId): KelvinAbsolute => (INTAKE_AIR - (FUELS[id].chargeCooling - FUELS.ai95.chargeCooling)) as KelvinAbsolute;
