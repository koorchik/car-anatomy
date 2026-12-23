// Where the heat of a set of tyres came from and where it went, for tests and tables: no joule may get lost. It hangs on
// a TyreHeat from outside, because the audio thread has no use for it and pays for every byte.

import type { Joules } from '../shared/units.ts';
import { GAS_AND_RIM, type TyreHeat } from './thermal.ts';

/** Joules a wheel since the account was opened. */
export interface HeatAccount {
  /** The slip's whole work, the road's share of it as well. */
  readonly slipJ: Float64Array;
  readonly rollingJ: Float64Array;
  /** What the road took, its own share of the slip in it. */
  readonly roadJ: Float64Array;
  readonly airJ: Float64Array;
}

/** Opens an account of `heat`, in place of the one it had. */
export function openAccount(heat: TyreHeat): HeatAccount {
  const none = (): Float64Array => new Float64Array(heat.tyres.length);
  const a: HeatAccount = { slipJ: none(), rollingJ: none(), roadJ: none(), airJ: none() };
  heat.account = (wheel, slip, rolling, road, air) => {
    a.slipJ[wheel]! += slip;
    a.rollingJ[wheel]! += rolling;
    a.roadJ[wheel]! += road;
    a.airJ[wheel]! += air;
  };
  return a;
}

/** Heat in the nodes of a wheel over that at the air's temperature. */
export const storedJ = (heat: TyreHeat, wheel: number): Joules =>
  (heat.skinJPerK[wheel]! * (heat.surface[wheel]! - heat.air) +
    heat.bulkJPerK[wheel]! * (heat.bulk[wheel]! - heat.air) +
    GAS_AND_RIM * (heat.gas[wheel]! - heat.air)) as Joules;
