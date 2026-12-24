// A chassis design under a build's car. The car owns its mass, its weight's place and its tyres; the chassis brings the
// rest. Tyres go on both axles: a suspension taken from another car comes without that car's wheels, or the change its
// figures show would partly be of tyres nobody chose.

import { Millimetres, NewtonsPerMm } from '../shared/units.ts';
import { axleOf, withAxle, type AxleEnd, type ChassisDesign } from '../suspension-designer/design.ts';
import { springRateNm } from '../suspension-designer/to-spec.ts';
import { onTyre, type TyreFields } from '../suspension-designer/tyre-fit.ts';
import { cgHeightM, drivingMassKg, type CarRecord } from '../vehicle/car.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';

const ENDS: readonly AxleEnd[] = ['F', 'R'];

/** The design on tyres of these sizes, its hardpoints up or down with the hubs, and the springs pinned to the rate they
 *  had in the car the chassis came from. */
export function chassisOnTyres(d: ChassisDesign, sizes: Record<AxleEnd, TyreFields>): ChassisDesign {
  let out: ChassisDesign = d;
  for (const end of ENDS) {
    if (axleOf(d, end).springNmm === null) out = withAxle(out, end, { springNmm: NewtonsPerMm(springRateNm(d, end) / 1000) });
    out = withAxle(out, end, onTyre(axleOf(out, end), sizes[end]));
  }
  return out;
}

/** The chassis with the car's mass, split, centre of mass, wheelbase, drive and tyres (`car` is the build's: place()). */
export function chassisInCar(d: ChassisDesign, car: CarRecord): ChassisDesign {
  const size = (text: string) => {
    const s = parseTyreSize(text);
    return { tyreWidthMm: s.widthMm, tyreAspect: s.aspect, rimIn: s.rimIn };
  };
  return {
    ...chassisOnTyres(d, { F: size(car.tyre.size), R: size(car.tyre.sizeRear ?? car.tyre.size) }),
    car: car.id,
    massKg: drivingMassKg(car),
    frontShare: car.body.frontShare,
    cgHeightMm: Millimetres(Math.round(cgHeightM(car) * 1e6) / 1e3),
    wheelbaseMm: Millimetres(Math.round(car.body.wheelbaseM * 1e6) / 1e3),
    drive: car.drive,
    tyre: car.tyre.id,
  };
}
