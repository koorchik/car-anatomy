// The most a drive of the drivetrain designer puts down, for the gearbox model of a build (stage V9c). What joins the
// axles bounds it: a coupling needs time to close and holds only its capacity, a viscous one its slip. The bounds are the
// designer's own (linkLawOf), so the build's 0–100 km/h and the designer's come from one description of the link.

import { linkLawOf, linkPartsOf } from '../drive-layout/designer/drive-law.ts';
import { mostThrustN } from '../drive-layout/designer/link-law.ts';
import { tyreTable } from '../drive-layout/designer/quasi-launch.ts';
import type { LinkGrip } from '../gearbox-designer/vehicle.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import { G, MetresPerS, Newtons, Seconds } from '../shared/units.ts';
import { drivingMassKg, tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { tyreFor } from '../vehicle/tyre.ts';

/** For the build's `car` on this driveline, both of its axles driven. */
export function linkGripOf(car: CarRecord, driveline: Driveline): LinkGrip {
  const parts = linkPartsOf(driveline, tyreRadiiM(car));
  const slip = tyreTable(tyreFor(car), Newtons((drivingMassKg(car) * G) / 4)).slipAt(1);
  return (frontN, rearN, { t, v }) => mostThrustN(linkLawOf(parts, { t: Seconds(t), v: MetresPerS(v), slip, locked: false, clutched: true }), Newtons(frontN), Newtons(rearN));
}
