// The cars of the braking and acceleration scene (stage P9). Besides the page's own car the scene sets two rear-driven
// cars with a V8 in front side by side at the start (steps 6 and 7; build order, A1): the Ford Mustang GT (S197) on its
// live axle, which the live-axle page holds (src/data/suspensions/live-axle.ts), and the Chevrolet Camaro SS of the
// sixth generation with an independent rear, which no suspension page holds, so its design is here.
//
// The Camaro is the shared record of the oil page (src/data/cars/chevrolet-camaro-ss-gen6.ts: mass, weight split,
// wheelbase, tracks, tyres, road load, and what of them is unverified). Its layouts: «multi-link MacPherson struts in
// front» (Wikipedia, «Chevrolet Camaro (sixth generation)») and «5-link rear» (J.D. Power's preview of the 2016 Camaro,
// a secondary source; Chevrolet's own pages did not open). The double-pivot lower arm of the strut is not modelled: the
// design has the plain strut and the multilink on their typical geometry, as every page car without measured points.
// The final drive is the 3.73 of the EPA test car the record's road load comes from (the propshaft torque of step 7).

import type { CarRecord } from '../vehicle/car.ts';
import { CARS } from '../data/cars.ts';
import { figuresDesign, recordFigures } from './page-cars.ts';
import { axleOf, isDriven, isSolid, withAxle, type ChassisDesign } from './design.ts';
import { resolveChassis } from './constraints.ts';

export const PITCH_CAMARO_ID = 'chevrolet-camaro-ss-gen6';

/** The EPA test car's axle ratio (the record's roadLoad.source). */
const CAMARO_FINAL_DRIVE = 3.73;

const camaroRecord = (): CarRecord => CARS[PITCH_CAMARO_ID]!;

let camaro: ChassisDesign | null = null;

/** The Camaro SS as a design: its record on the plain strut and the typical multilink (see the header). */
export function pitchCamaro(): ChassisDesign {
  return (camaro ??= Object.freeze({ ...figuresDesign(recordFigures(camaroRecord(), ['macpherson', 'multilink'])), finalDrive: CAMARO_FINAL_DRIVE }));
}

/** What the Camaro's design takes from sources: the layouts' sources and the record's own unverified figures. */
export const PITCH_CAMARO_SOURCES: readonly string[] = [
  'https://en.wikipedia.org/wiki/Chevrolet_Camaro_(sixth_generation)',
  'https://www.jdpower.com/cars/new-car-previews/2016-chevrolet-camaro-preview',
];

/** Whether the scene can put the rear brakes by the differential: only a driven rear has one (to-spec.ts). */
export const canInboardRear = (design: ChassisDesign): boolean => isDriven(design.drive, 'R');

/** Rear-driven cars of the suspension pages with the engine by the driven axle, so no propshaft runs along the car:
 *  the 911 GT3 (rear), the Corvette C8 (mid, its record's mount), the Corvair, the Beetle and the Fortwo (rear, as
 *  their pages say) and the Formula 1 car (mid). Their engine and final drive react inside one unit (step 7 without a
 *  shaft). The typical cars of the swing-axle page (rear-engined, TYPICAL_REAR_ENGINE) and of the pushrod page (the
 *  designer's mid-engined racer) are the same. */
const ENGINE_AT_DRIVEN_AXLE_CARS: ReadonlySet<string> = new Set([
  'porsche-911-gt3-992', 'chevrolet-corvette-z06-c8', 'chevrolet-corvair', 'vw-beetle', 'smart-fortwo-451', 'formula-1-2022',
]);
const ENGINE_AT_DRIVEN_AXLE_PAGES: ReadonlySet<string> = new Set(['swing-axle', 'pushrod']);

/** Whether a rear-driven car of the scene has a propshaft: a page's car by its id, a page's typical car by the page. */
export function hasPropshaft(design: ChassisDesign, carId: string | null, typicalOfPage: string | null): boolean {
  if (!isDriven(design.drive, 'R') || isDriven(design.drive, 'F')) return false;
  if (carId) return !ENGINE_AT_DRIVEN_AXLE_CARS.has(carId);
  return !(typicalOfPage && ENGINE_AT_DRIVEN_AXLE_PAGES.has(typicalOfPage));
}

/** Whether the rear is a live axle, whose differential (and brakes on it) turn with the axle. */
export const liveRear = (design: ChassisDesign): boolean => {
  const a = axleOf(design, 'R');
  return isSolid(a.layout) && a.layout === 'live-axle';
};

/** Whether the car itself has its rear brakes by the differential (the Alfa Romeo 75): where the scene starts. */
export const ownInboardRear = (design: ChassisDesign): boolean => canInboardRear(design) && axleOf(design, 'R').brakeInboard;

/** The design with the rear brakes in the wheels or by the differential. */
export function withRearBrakes(design: ChassisDesign, inboard: boolean): ChassisDesign {
  if (axleOf(design, 'R').brakeInboard === inboard) return design;
  return resolveChassis(withAxle(design, 'R', { brakeInboard: inboard }));
}
