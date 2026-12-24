// One engine in one car of the site, lap after lap on tyres that warm (src/tyres/attack.ts): the car, the track and the
// powertrain are those of the canonical lap (scenario.ts), so a run whose rubber never changes gives that very lap. The
// caller brings the record and lapPowertrain's answer: a core looks nothing up.

import type { BarGauge, Celsius } from '../shared/units.ts';
import { gripChassisFor } from '../suspension/lap.ts';
import type { AttackPace, AttackSpec } from '../tyres/attack.ts';
import { heatedTyre } from '../tyres/rubber.ts';
import type { AxleSizes } from '../vehicle/car-tyre.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { Powertrain } from '../vehicle/powertrain.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { TYRES, type TyreId, type VehicleSpec } from '../vehicle/vehicle.ts';
import { testTrack } from './scenario.ts';

export interface AttackChoice {
  readonly tyre: TyreId;
  /** In place of the record's own; null for an axle, or for both, that keeps them. */
  readonly sizes: AxleSizes | null;
  /** Front and rear, set cold. */
  readonly pressures: readonly [BarGauge, BarGauge];
  readonly air: Celsius;
  readonly road: Celsius;
  readonly laps: number;
  readonly pace: AttackPace;
  readonly resetAfter: number | null;
}

/** The run of the car of `record` with `powertrain` in it; `vehicle` is that car on the lap. */
export function attackSpec(record: CarRecord, vehicle: VehicleSpec, powertrain: Powertrain, choice: AttackChoice): AttackSpec {
  const { tyre: id, sizes, pressures, ...rest } = choice;
  const own = [record.tyre.size, record.tyre.sizeRear ?? record.tyre.size].map(parseTyreSize);
  const tyre = TYRES[id];
  const on = (axle: 0 | 1) => heatedTyre(id, sizes?.[axle] ?? own[axle]!, pressures[axle]);
  return {
    car: { track: testTrack(), vehicle, tyre, powertrain, chassis: gripChassisFor(record, tyre, record, sizes ?? undefined) },
    tyres: [on(0), on(1)],
    ...rest,
  };
}
