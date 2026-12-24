// What is left to shake the engine once its balance shafts have done their work: the table the 3D model moves by and
// the four figures of the article's chart. kinematics.ts counts the crank and its counterweights alone; the shafts are
// weights of their own and live in balance-forces.ts, so both are joined here.

import { CrankDegrees } from '../shared/units.ts';
import { BalanceForces, ALL_LAYERS, massesOf, type ForceSum } from './balance-forces.ts';
import { balance, vibrationTable, type BalanceReport, type Engine, type VibrationTable } from './kinematics.ts';

/** Accelerations over one crank turn in units of one piston's first order, as vibrationTable gives them, shafts included. */
export function shakeTable(engine: Engine): VibrationTable {
  const table = vibrationTable(engine);
  const forces = new BalanceForces(engine, massesOf(engine.spec));
  if (forces.shafts.length === 0) return table;
  const { primary, lever } = forces;
  const sum: ForceSum = { fx: 0, fy: 0, mx: 0, my: 0 };
  for (let i = 0; i < table.fx.length; i++) {
    forces.at(CrankDegrees(i)).sum(ALL_LAYERS, sum);
    // The arrows are forces on the engine, the table holds the accelerations that make them: opposite signs.
    table.fx[i] = -sum.fx / primary;
    table.fy[i] = -sum.fy / primary;
    table.pitch[i] = sum.mx / (primary * lever);
    table.yaw[i] = -sum.my / (primary * lever);
  }
  return table;
}

/** balance() with the engine's balance shafts at work. */
export function balanceLeft(engine: Engine): BalanceReport {
  const forces = new BalanceForces(engine, massesOf(engine.spec));
  if (forces.shafts.length === 0) return balance(engine);
  const { primary, lever } = forces;
  const { force1, force2, couple1, couple2 } = forces.residual();
  return { force1: force1 / primary, force2: force2 / primary, couple1: couple1 / (primary * lever), couple2: couple2 / (primary * lever) };
}
