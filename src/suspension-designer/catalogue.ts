// The catalogue as designs (suspensions plan, the designer's chain; build order, the rule on the
// suspension catalogue and the designer). A catalogue chassis is a design, and its ChassisSpec comes the one way every design's does:
// catalogueChassis = chassisToSpec(resolveChassis(design)). So a car of the catalogue opens in the designer as it is,
// and a new parameter of the designer reaches the catalogue at once. Suspension pages merged after this stage write
// their cars as designs and take their specs from catalogueChassis.
//
// The real cars come from the shared records: src/data/cars/<id>.ts gives the mass, centre of mass, wheelbase,
// tracks, drive and tyres, src/data/chassis/<id>.ts the layouts, the knuckle and which axles carry an anti-roll bar,
// the car's DriveCar its final drive and the half-shafts' inner joints. The steering ratio is the maker's where a
// sheet gives it (car-steering.ts), the lock follows from the published turning circle. What no maker publishes
// stays typical and is marked so: the hardpoints (the templates' typical geometry), the springs (the typical ride
// frequency; a stiffer one for a car made on semi-slicks), the static camber (static-camber.ts), the brakes' split (brake-share.ts), the dampers (the «comfort» preset), the bars' sizes where
// the chassis has none (BAR_TYPICAL_MM) and the unsprung masses (40 kg a corner, as car-chassis.ts has).

import { CARS } from '../data/cars.ts';
import { CHASSIS_CARS } from '../data/chassis.ts';
import { driveCarById } from '../data/drive-cars.ts';
import type { DriveCar } from '../drivetrain/drive-car.ts';
import { Hertz, Kilograms, Millimetres, NewtonsPerMm } from '../shared/units.ts';
import type { AxleChoice, ChassisCar } from '../suspension/car-chassis.ts';
import { barOf, UNSPRUNG_KG } from '../suspension/car-chassis.ts';
import type { ChassisSpec } from '../suspension/spec.ts';
import { typicalCamberDeg } from '../suspension/templates/static-camber.ts';
import { SPLIT_KNUCKLE_DEFAULTS } from '../suspension/templates/macpherson.ts';
import { cgHeightM, drivingMassKg, type CarRecord } from '../vehicle/car.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { cornerSprungKg, resolveChassis, springForRideHz } from './constraints.ts';
import { carParams, typicalAxle } from './defaults.ts';
import { designOf, type AxleEnd, type AxleParams, type ChassisDesign } from './design.ts';
import { axleGeometry, axleStiffnessNm, wheelCentreZM } from './geometry.ts';
import { chassisToSpec } from './to-spec.ts';
import { onTyre } from './tyre-fit.ts';
import { publishedRack } from './car-steering.ts';

/** A chassis of the catalogue: its id (the shared car id for a real car) and its design. */
export interface ChassisCatalogueEntry {
  id: string;
  design: ChassisDesign;
}

const mm = (m: number): number => Math.round(m * 1e6) / 1e3;

/** A car's bar on one axle of the design (barOf). */
function bar(chassis: ChassisCar, end: AxleEnd): Pick<AxleParams, 'barMm' | 'barWallMm'> {
  const { mm: barMm, wallMm: barWallMm } = barOf(chassis, end === 'F' ? 'front' : 'rear');
  return { barMm, barWallMm };
}

/**
 * Body ride frequencies of a car its maker sells on semi-slicks, Hz [estimate]: such a car is sprung for the grip of its
 * tyres, about 2 Hz for sports cars against 1.2–1.5 for road ones (docs/suspension-research/metrics_scenarios.md). On the
 * road car's springs it leans so far at 1.25 g that the struts jack it up until it goes over, which no such car does. @source suspension/semi-slick-springs
 */
export const SEMI_SLICK_RIDE_HZ: Record<AxleEnd, Hertz> = { F: Hertz(1.8), R: Hertz(2) };

/** The springs and dampers of a car made on semi-slicks. */
function stifflySprung(design: ChassisDesign): ChassisDesign {
  const rate = (end: AxleEnd): number =>
    Math.round(springForRideHz(cornerSprungKg(design, end), axleStiffnessNm(design, end), axleGeometry(design, end).mrSpring, SEMI_SLICK_RIDE_HZ[end])) / 1000;
  return { ...design, springNmmF: NewtonsPerMm(rate('F')), springNmmR: NewtonsPerMm(rate('R')), damperF: 'sport', damperR: 'sport' };
}

/** One axle of a real car. */
function carAxle(car: CarRecord, chassis: ChassisCar, drive: DriveCar | undefined, end: AxleEnd): AxleParams {
  const choice: AxleChoice = end === 'F' ? chassis.front : chassis.rear;
  const front = end === 'F';
  const size = parseTyreSize(front ? car.tyre.size : (car.tyre.sizeRear ?? car.tyre.size));
  let a: AxleParams = {
    ...onTyre(typicalAxle(choice.layout, end), { tyreWidthMm: size.widthMm, tyreAspect: size.aspect, rimIn: size.rimIn }),
    trackMm: Millimetres(mm(front ? car.body.trackFrontM : car.body.trackRearM)),
    ...bar(chassis, end),
    unsprungKg: Kilograms(UNSPRUNG_KG),
    camberDeg: typicalCamberDeg(choice.layout, end),
  };
  if (choice.layout === 'macpherson') {
    a = { ...a, knuckle: choice.knuckle, strutDamper: choice.damper ?? 'conventional' };
    if (choice.knuckle !== 'plain') {
      const split = SPLIT_KNUCKLE_DEFAULTS[choice.knuckle];
      a = { ...a, kingpinOffsetMm: Millimetres(mm(split.kingpinOffsetM)), kpiDeg: split.kpiDeg };
    }
  }
  // The rack its published ratio or turns ask for; the lock follows from the car's turning circle (to-spec.ts).
  if (front) a = { ...a, ...publishedRack(car.id), ...(chassis.assist ? { assist: chassis.assist } : {}) };
  // The inner joint where the gearbox's stub ends (DriveCar.driveline.diffOutputs, front-axle frame).
  const joint = drive?.driveline.diffOutputs[front ? 'front' : 'rear'];
  if (joint) a = { ...a, diffOutputYMm: Millimetres(mm(joint[1])), diffOutputDzMm: Millimetres(mm(joint[2] - wheelCentreZM(a))) };
  return a;
}

/** A real car's chassis as a design. */
export function designFromCar(car: CarRecord, chassis: ChassisCar, drive?: DriveCar): ChassisDesign {
  if (chassis.car !== car.id) throw new Error(`The chassis of ${chassis.car} is not ${car.id}'s`);
  if (drive && drive.car !== car.id) throw new Error(`The drivetrain of ${drive.car} is not ${car.id}'s`);
  const design = designOf(
    carParams({
      car: car.id,
      massKg: drivingMassKg(car),
      frontShare: car.body.frontShare,
      cgHeightMm: mm(cgHeightM(car)),
      wheelbaseMm: mm(car.body.wheelbaseM),
      drive: car.drive,
      ...(drive ? { finalDrive: drive.finalDrive.ratio } : {}),
      tyre: car.tyre.id,
    }),
    carAxle(car, chassis, drive, 'F'),
    carAxle(car, chassis, drive, 'R'),
  );
  return car.tyre.id === 'semi' ? stifflySprung(design) : design;
}

/** The real cars of the catalogue, by shared car id: every car with a chassis (src/data/chassis.ts). */
export const CHASSIS_CATALOGUE: readonly ChassisCatalogueEntry[] = Object.values(CHASSIS_CARS).map((chassis) => {
  const car = CARS[chassis.car];
  if (!car) throw new Error(`The chassis of ${chassis.car} has no car record`);
  return { id: car.id, design: designFromCar(car, chassis, driveCarById(car.id)) };
});

/** A catalogue entry by id, or undefined. */
export const catalogueEntry = (id: string): ChassisCatalogueEntry | undefined => CHASSIS_CATALOGUE.find((e) => e.id === id);

/** The ChassisSpec of a catalogue design: the designer's own chain. */
export function catalogueChassis(entry: ChassisCatalogueEntry | ChassisDesign): ChassisSpec {
  const design = 'design' in entry ? entry.design : entry;
  return chassisToSpec(resolveChassis(design));
}

/**
 * The same on any type of tyre there is. The designer knows four of them (TYRES, design.ts) and takes any other for its
 * default, the street tyre, whose carcass and curve the rest are a share of (STREET_SHARE): so the type is put on the
 * finished chassis.
 */
export const shodChassis = (design: ChassisDesign, tyre: TyreId): ChassisSpec => ({ ...catalogueChassis({ ...design, tyre }), tyre });
