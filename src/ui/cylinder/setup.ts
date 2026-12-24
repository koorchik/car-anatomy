// What a visitor sets on the page «Inside the cylinder», and what the core is given for it. Pure.

import type { Petrol } from '../../combustion/cylinder.ts';
import { EVAPORATES, type Evaporation } from '../../combustion/evaporation.ts';
import { freshMixture, heatCapacity, PETROL_VAPOUR_R } from '../../combustion/gas.ts';
import { FUELS, type FuelId } from '../../designer/fuels.ts';
import { T_ATM } from '../../designer/physics.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { BarGauge, CrankDegrees, CrankRpm, JoulesPerKg, KelvinAbsolute, Millimetres } from '../../shared/units.ts';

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
  /** The fuel is sprayed into the cylinder, not into the port. */
  direct: boolean;
  /** Jets out of a small chamber round the plug light the charge. */
  prechamber: boolean;
  spark: SparkChoice;
  /** Pressure in front of the intake valves over the one with the throttle open: 1 is open. */
  throttle: number;
  /** What a charger adds to the outside's pressure; null leaves it as the engine has it at these revs. */
  boost: BarGauge | null;
  /** The valve events from firing TDC, as in src/engine/kinematics.ts, and the lifts of the valves. */
  exhaustOpens: CrankDegrees;
  exhaustCloses: CrankDegrees;
  intakeOpens: CrankDegrees;
  intakeCloses: CrankDegrees;
  exhaustLift: Millimetres;
  intakeLift: Millimetres;
}

export type ValveKey = 'exhaustOpens' | 'exhaustCloses' | 'intakeOpens' | 'intakeCloses';
export type LiftKey = 'exhaustLift' | 'intakeLift';

/**
 * The sliders. The spark's is in whole degrees from firing TDC: boost and a poor fuel hold it back well past TDC, and the
 * widest bores of the catalogue have their best one 60° before it, with room for a spark that is too early still.
 */
export const SPARK_FROM = -80;
export const SPARK_TO = 30;
export const COMPRESSION = { from: 7, to: 16, step: 0.1 } as const;
/** A slider as wide as it is for most engines, or up to the engine's own value where that lies past an end: a pre-war eight squeezes 5 : 1. */
export function holding<R extends { from: number; to: number; step: number }>(range: R, own: number): { from: number; to: number; step: number } {
  const tidy = (steps: number): number => Math.round(steps * range.step * 1e6) / 1e6;
  return { from: Math.min(range.from, tidy(Math.floor(own / range.step + 1e-6))), to: Math.max(range.to, tidy(Math.ceil(own / range.step - 1e-6))), step: range.step };
}
export const compressionRange = (engine: Engine): { from: number; to: number; step: number } => holding(COMPRESSION, engine.spec.compression);
export const LAMBDA = { from: 0.7, to: 1.4, step: 0.01 } as const;
/** The mixture of the engine's own: a designer's may be as rich or as lean as still burns (combustion/burn.ts has the same ends). */
export const lambdaRange = (engine: Engine): { from: number; to: number; step: number } => holding(LAMBDA, engine.spec.systems?.lambda ?? 1);
export const RPM_STEP = 100;
/** The core stands less, but there the charge is mostly old gas and the flame dies. */
export const THROTTLE = { from: 0.1, to: 1, step: 0.01 } as const;
export const BOOST = { from: 0, to: 2, step: 0.05 } as const;
/** Every engine of the catalogue has its events well inside, and each pair stays in its order. */
export const EVENTS: Readonly<Record<ValveKey, { from: number; to: number }>> = {
  exhaustOpens: { from: 70, to: 190 },
  exhaustCloses: { from: 320, to: 400 },
  intakeOpens: { from: 290, to: 400 },
  intakeCloses: { from: 430, to: 680 },
};
export const LIFT = { from: 1, to: 25, step: 0.1 } as const;
/** An opening shorter than this no cam gives [estimate]. */
const SHORTEST_OPENING = 50;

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

const round = (v: number, step: number): number => Math.round(v / step) / Math.round(1 / step);
const event = (s: CylinderSetup, key: ValveKey): CrankDegrees => within(Math.round(s[key]), EVENTS[key].from, EVENTS[key].to) as CrankDegrees;
const lift = (mm: number): Millimetres => round(within(mm, LIFT.from, LIFT.to), LIFT.step) as Millimetres;

export function clampSetup(s: CylinderSetup, engine: Engine): CylinderSetup {
  const rpm = rpmRange(engine);
  const squeeze = compressionRange(engine);
  const mixture = lambdaRange(engine);
  const intakeOpens = event(s, 'intakeOpens');
  return {
    rpm: within(Math.round(s.rpm / RPM_STEP) * RPM_STEP, rpm.from, rpm.to) as CrankRpm,
    compression: Math.round(within(s.compression, squeeze.from, squeeze.to) * 10) / 10,
    lambda: Math.round(within(s.lambda, mixture.from, mixture.to) * 100) / 100,
    fuel: PETROLS.includes(s.fuel) ? s.fuel : 'ai95',
    direct: s.direct === true,
    prechamber: s.prechamber === true,
    spark: typeof s.spark === 'number' ? clampSpark(s.spark) : s.spark,
    throttle: round(within(s.throttle, THROTTLE.from, THROTTLE.to), THROTTLE.step),
    boost: s.boost === null ? null : (round(within(s.boost, BOOST.from, BOOST.to), BOOST.step) as BarGauge),
    exhaustOpens: event(s, 'exhaustOpens'),
    exhaustCloses: event(s, 'exhaustCloses'),
    intakeOpens,
    intakeCloses: Math.max(event(s, 'intakeCloses'), intakeOpens + SHORTEST_OPENING) as CrankDegrees,
    exhaustLift: lift(s.exhaustLift),
    intakeLift: lift(s.intakeLift),
  };
}

/** Every key but the spark's: two setups with these alike have the same sparks to choose from. */
const POINT_KEYS = ['rpm', 'compression', 'lambda', 'fuel', 'direct', 'prechamber', 'throttle', 'boost', 'exhaustOpens', 'exhaustCloses', 'intakeOpens', 'intakeCloses', 'exhaustLift', 'intakeLift'] as const satisfies ReadonlyArray<Exclude<keyof CylinderSetup, 'spark'>>;
export const samePoint = (a: CylinderSetup, b: CylinderSetup): boolean => POINT_KEYS.every((key) => a[key] === b[key]);

/** Under the bonnet the air comes in warmer than outside [estimate]; petrol's vapour has cooled it already. */
export const INTAKE_AIR = 312;

/** A fuel of the designer's as the core takes it. Every vapour is petrol's: an alcohol's cooling is already net of the air its vapour pushes out. */
export function petrolOf(id: PetrolId): Petrol {
  const { afr, lhv, octane } = FUELS[id];
  return { airPerFuel: afr, heat: (lhv * 1e6) as JoulesPerKg, octane };
}

/**
 * The charge in front of the valves: an alcohol's vapour cools it further than petrol's (FuelData.chargeCooling). What a
 * charger's cooler leaves of its heat counts where it is more than the bonnet gives an engine without one.
 */
export const chargeTemperature = (id: PetrolId, behindCooler: number = T_ATM): KelvinAbsolute =>
  (Math.max(INTAKE_AIR, behindCooler - FUELS.ai95.chargeCooling) - (FUELS[id].chargeCooling - FUELS.ai95.chargeCooling)) as KelvinAbsolute;

/** About what the charge has while it comes in: for the heat capacity alone. */
const DRAWN_IN = 330;
/**
 * What a fuel sprayed into the cylinder takes from the gas there, by the designer's own number: a charge of λ 1 is cooler
 * by FuelData.directCooling than with the same fuel through the port. A richer one brings more fuel, and more cold.
 */
export function evaporationOf(id: PetrolId): Evaporation {
  const { afr, directCooling } = FUELS[id];
  const cold = directCooling * heatCapacity(freshMixture(1 / afr, PETROL_VAPOUR_R), DRAWN_IN) * (afr + 1);
  return { heat: cold as JoulesPerKg, ...EVAPORATES };
}
