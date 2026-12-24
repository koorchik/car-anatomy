// What a visitor sets on the page «Inside the cylinder» of a diesel. Pure; setup.ts is the petrol engine's.

import type { Engine } from '../../engine/kinematics.ts';
import type { FuelSystem } from '../../engine/systems-spec.ts';
import { dieselStart } from '../../systems/diesel-start.ts';
import type { CrankDegrees, CrankRpm, KelvinAbsolute } from '../../shared/units.ts';
import type { PageSetup } from './kind.ts';
import { holding, rpmRange, RPM_STEP, within } from './setup.ts';

export interface DieselSetup extends PageSetup {
  /** Of the main injection; 'own' follows the revs and the fuel, as in the engine itself (systems/diesel-start.ts). */
  start: CrankDegrees | 'own';
  pilot: boolean;
}

/** The sliders: the start in whole degrees from firing TDC, the fuel by its λ. */
export const START = { from: -30, to: 10, step: 1 } as const;
export const DIESEL_COMPRESSION = { from: 13, to: 24, step: 0.1 } as const;
export const dieselCompressionRange = (engine: Engine): { from: number; to: number; step: number } => holding(DIESEL_COMPRESSION, engine.spec.compression);
export const DIESEL_LAMBDA = { from: 1.1, to: 6, step: 0.05 } as const;
/** Down to the engine's own where a designer has it smoking. */
export const dieselLambdaRange = (engine: Engine): { from: number; to: number; step: number } => holding(DIESEL_LAMBDA, engine.spec.systems?.lambda ?? DIESEL_LAMBDA.from);

/** Behind the charger's cooler, or warmed under the bonnet: about the same [estimate]. */
export const DIESEL_AIR = 320 as KelvinAbsolute;

/** What the rule needs of the engine: DieselRun has both. */
interface Fed {
  readonly engine: Engine;
  readonly factory: DieselSetup;
  readonly fuelSystem: FuelSystem;
}

/** When the engine itself starts its main injection at these revs and this fuel, whole degrees. A pilot taken away leaves it where it was. */
export const ownStart = ({ engine, factory, fuelSystem }: Fed, setup: DieselSetup): CrankDegrees =>
  (0 - Math.round(dieselStart(setup.rpm / engine.spec.redlineRpm, factory.lambda / setup.lambda, fuelSystem))) as CrankDegrees;

export const startOf = (engine: Fed, setup: DieselSetup): CrankDegrees => (setup.start === 'own' ? ownStart(engine, setup) : setup.start);

export function clampDiesel(s: DieselSetup, engine: Engine): DieselSetup {
  const rpm = rpmRange(engine);
  const squeeze = dieselCompressionRange(engine);
  const fed = dieselLambdaRange(engine);
  return {
    rpm: within(Math.round(s.rpm / RPM_STEP) * RPM_STEP, rpm.from, rpm.to) as CrankRpm,
    compression: Math.round(within(s.compression, squeeze.from, squeeze.to) * 10) / 10,
    lambda: Math.round(within(s.lambda, fed.from, fed.to) * 20) / 20,
    start: typeof s.start === 'number' ? (within(Math.round(s.start), START.from, START.to) as CrankDegrees) : 'own',
    pilot: s.pilot === true,
  };
}
