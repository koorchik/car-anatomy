// The suspension pages' cars as designs (build order, the rule on the suspension catalogue and the designer): a page's
// real car is a ChassisDesign, so it opens in the designer as it is and its corner comes the one way every design's
// does, catalogueChassis = chassisToSpec(resolveChassis(design)). The page shows one axle of it, the one with the page's
// layout; that axle's left corner, with the masses over it, is the CornerSpec the scenes take.
//
// What a car's record gives is written once as CarFigures (src/data/suspensions/<page>.ts); what no maker publishes
// stays typical, as catalogue.ts has it: the hardpoints (the templates' typical geometry on the car's track and tyres),
// the springs (the typical ride frequency), the dampers («comfort»), the bars (BAR_TYPICAL_MM) and the unsprung masses.

import { Degrees, Kilograms, Millimetres, type Plain } from '../shared/units.ts';
import type { AxleSpec, ChassisSpec, CornerSpec, KnuckleKind, SolidAxleLinkage } from '../suspension/spec.ts';
import { SPLIT_KNUCKLE_DEFAULTS } from '../suspension/templates/macpherson.ts';
import { asLinksCorner } from '../suspension/pivot-links.ts';
import { drivingMassKg, type CarBody } from '../vehicle/car.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import type { EngineMount } from '../vehicle/vehicle.ts';
import { carById } from '../data/cars.ts';
import { BAR_TYPICAL_MM } from '../suspension/car-chassis.ts';
import { catalogueChassis } from './catalogue.ts';
import { heaveTwin } from './beam-page.ts';
import { cornerSprungKg, resolveChassis } from './constraints.ts';
import { carParams, DEFAULT_CAR, typicalAxle } from './defaults.ts';
import { typicalCamberDeg } from '../suspension/templates/static-camber.ts';
import type { TyreChoice } from '../vehicle/tyre-data.ts';
import { onTyre } from './tyre-fit.ts';
import type { SuspensionCarId, SuspensionCarLink, SuspensionPageId } from '../data/suspension-links.ts';
import { axleOf, designOf, isDriven, isSolid, withAxle, type AxleEnd, type AxleParams, type ChassisDesign, type DesignLayout, type Drive } from './design.ts';
import type { Stated } from '../shared/stated.ts';
import { isCarId } from '../data/ids.ts';

/** A car whose first year is before this one wears the site's tyre of the 1980s ('classic'), a later one a modern
 *  summer tyre: 'street', the sports one, or 'touring' where the car is an ordinary one [our rule].
 *  @source suspension/classic-tyre-year */
export const CLASSIC_UNTIL = 1995;

/** A real car as the suspension pages know it: what its maker or a measurement gives, and what is typical. */
export interface CarFigures {
  /** The shared car id (src/data/cars.ts when the car has a record there). */
  car: SuspensionCarId;
  /** Mass on the road with a driver, kg; share of it on the front axle; centre of mass above the road, mm. One
   *  nobody measured is its class's (CG_CLASS_M) or NHTSA's stability factor's (ssfHeightM), as sources/ says. */
  massKg: number;
  frontShare: number;
  cgHeightMm: number;
  wheelbaseMm: number;
  trackMm: readonly [number, number];
  drive: Drive;
  /** Final drive ratio where the maker gives it; the typical one when left out. */
  finalDrive?: number;
  /** Tyre sizes front and rear, '225/45 R17'. */
  tyres: readonly [string, string];
  /** What kind of tyre the car wore: 'classic' for a car designed before CLASSIC_UNTIL, 'touring' for a later
   *  everyday car, 'street' when left out. */
  tyre?: TyreChoice;
  /** Static camber front and rear, degrees; the typical one of the layouts (static-camber.ts) when left out. */
  camberDeg?: readonly [number, number];
  layouts: readonly [DesignLayout, DesignLayout];
  /** A strut's knuckle in front; plain when left out. */
  knuckle?: KnuckleKind;
  /** Which axles carry an anti-roll bar (the typical size when the maker gives none); both when left out. */
  bars?: readonly [boolean, boolean];
  /** What the maker gives of an axle beyond the layout, front and rear: a solid axle's locator, a bar's own size. */
  axles?: readonly [Partial<Plain<AxleParams>>, Partial<Plain<AxleParams>>];
}

/** One axle of the figures: the layout's typical geometry on the car's track and tyres. */
function figureAxle(f: CarFigures, end: AxleEnd): AxleParams {
  const i = end === 'F' ? 0 : 1;
  const size = parseTyreSize(f.tyres[i]);
  let a: AxleParams = {
    ...onTyre(typicalAxle(f.layouts[i], end), { tyreWidthMm: size.widthMm, tyreAspect: size.aspect, rimIn: size.rimIn }),
    trackMm: Millimetres(f.trackMm[i]),
    barMm: Millimetres((f.bars?.[i] ?? true) ? BAR_TYPICAL_MM[end === 'F' ? 'front' : 'rear'] : 0),
    camberDeg: Degrees(f.camberDeg?.[i] ?? typicalCamberDeg(f.layouts[i], end)),
  };
  const knuckle = end === 'F' ? (f.knuckle ?? 'plain') : 'plain';
  if (a.layout === 'macpherson' && knuckle !== 'plain') {
    const split = SPLIT_KNUCKLE_DEFAULTS[knuckle];
    a = { ...a, knuckle, kingpinOffsetMm: Millimetres(Math.round(split.kingpinOffsetM * 1e6) / 1e3), kpiDeg: split.kpiDeg };
  }
  return { ...a, ...(f.axles?.[i] as Partial<AxleParams> | undefined) };
}

/** The design of a car's figures. Its `car` names the shared record when there is one (it keeps that car's road load,
 *  to-spec.ts); a car with no record yet is a design with `car: null`, as resolveChassis would make it. */
export function figuresDesign(f: CarFigures): ChassisDesign {
  // Resolved here, so the design the page holds is the one the designer opens (a small wheel moves the ball joints).
  return resolveChassis(designOf(
    carParams({ car: isCarId(f.car) ? f.car : null, massKg: f.massKg, frontShare: f.frontShare, cgHeightMm: f.cgHeightMm, wheelbaseMm: f.wheelbaseMm, drive: f.drive, ...(f.finalDrive ? { finalDrive: f.finalDrive } : {}), ...(f.tyre ? { tyre: f.tyre } : {}) }),
    figureAxle(f, 'F'),
    figureAxle(f, 'R'),
  ));
}

/** The figures of a car, with the layouts its record does not hold. */
export function recordFigures(car: CarBody, layouts: CarFigures['layouts'], extra: Partial<CarFigures> = {}): CarFigures {
  return {
    car: car.id,
    massKg: drivingMassKg(car),
    frontShare: car.body.frontShare,
    cgHeightMm: Math.round(car.body.cgHeightM * 1e6) / 1e3,
    wheelbaseMm: car.body.wheelbaseM * 1000,
    trackMm: [car.body.trackFrontM * 1000, car.body.trackRearM * 1000],
    drive: car.drive,
    tyres: [car.tyre.size, car.tyre.sizeRear ?? car.tyre.size],
    tyre: car.tyre.id,
    layouts,
    ...extra,
  };
}

/** The left corner of one axle of a design, with the sprung and unsprung masses over it. */
export function designCorner(design: ChassisDesign, end: AxleEnd): CornerSpec {
  return specCorner(design, catalogueChassis(design), end);
}

/** The left corner of one axle of a design's ChassisSpec, with the masses over it. */
export function specCorner(design: ChassisDesign, spec: ChassisSpec, end: AxleEnd): CornerSpec {
  const axle = end === 'F' ? spec.front : spec.rear;
  const link = axle.axle.linkage;
  if (link.kind !== 'links' && link.kind !== 'pivot') throw new Error(`The ${end} axle of ${design.car ?? 'the design'} is not an independent corner`);
  return {
    // A single pivot arm goes as the same arm written as links (pivot-links.ts): the scenes and the 3D take links.
    axle: asLinksCorner({ ...axle.axle, linkage: link }),
    sprungKg: cornerSprungKg(design, end),
    unsprungKg: axle.unsprungKg,
    tyre: design.tyre,
    tyreRadiusM: axle.tyreRadiusM,
    tyreSize: axle.tyreSize,
  };
}

/** Whether the design drives the wheels of `end`: they then have halfshafts. */
export const drivesEnd = (design: ChassisDesign, end: AxleEnd): boolean => isDriven(design.drive, end);

/** A real car on a suspension page. What it says of its sources comes from the register (src/data/stated/suspensions.ts):
 *  `unverified` has every figure without a document, as paths ('design.trackMmF', 'kerbMassKg'). */
export interface PageCar extends Stated {
  /** Its line in src/data/suspension-links.ts: id, name, years, the axle shown, the engine on this site. */
  link: SuspensionCarLink;
  design: ChassisDesign;
  /** What the record says of the car's suspension, for the article: visitor text, one fact a line. */
  facts: string[];
  /** The design's front axle stands in for one the designer cannot build (the 2CV's leading arms, the Beetle's
   *  trailing arms): the page shows the rear, and the steering scene says its front is not the car's. */
  frontStandIn?: true;
  /** What a document prints of the whole steering: steering-wheel angle over the road wheels', and turns from lock to
   *  lock. The steering scene tells them, and a rack that stands in for the car's own gear is set to them. */
  steering?: { ratio: number; turns: number };
  /** Where the engine sits, for a rear-driven car without a record of its own (src/data/cars.ts); a car with one has
   *  it there (enginePosition). Tells the braking and acceleration scene whether a propshaft runs along the car. */
  engineAt?: EngineMount['position'];
}

/**
 * A page's car whose design is worked out when it is first read: resolving one takes milliseconds, the pages list a
 * score of them, and the section's catalogue, which other pages count and name the cars from, needs none.
 */
export function pageCar({ design, ...car }: Omit<PageCar, 'design'> & { design: () => ChassisDesign }): PageCar {
  let made: ChassisDesign | null = null;
  return {
    ...car,
    get design() {
      return (made ??= design());
    },
  };
}

/** Where a page car's engine sits: its record's mount, else what its page says; null when neither says. */
export const enginePosition = (car: Pick<PageCar, 'link' | 'engineAt'>): EngineMount['position'] | null => carById(car.link.car)?.mount.position ?? car.engineAt ?? null;

/** A suspension page: its own corner (typical geometry, or the JTEKT's measured one) and its real cars. */
export interface SuspensionPage {
  id: SuspensionPageId;
  /** The axle the page's own corner stands for, and the corner; a function, so the page builds it only when shown. */
  base: {
    end: AxleEnd;
    corner: () => CornerSpec;
    geometry: 'measured' | 'typical';
    /** The design the page's own corner comes from: the pivot pages' sweep slider and the designer link read it. */
    design?: () => ChassisDesign;
  };
  cars: readonly PageCar[];
  /** A twist-beam page (stage P6a): the axle shown is its design's twist beam (beam-page.ts), and the corner scenes give
   *  way to the beam's own travel scene and the roll scene. */
  beam?: true;
  /** A solid-axle page (live axle, de Dion; stage P6b): the axle shown is its design's solid one, and the corner
   *  scenes give way to the solid axle's rig (src/ui/suspensions/solid-scene.ts). */
  solid?: true;
}

/** The corner a page shows: its own, or the axle of one of its cars. A twist-beam page's corner is the beam's heave
 *  twin, the same car on trailing arms with the beam's bushes (beam-page.ts). A solid-axle page has no corner of its
 *  own: the corner it gives is its comparison, the same car on a typical independent axle (independentTwin). */
export function pageCorner(page: SuspensionPage, car: PageCar | null): CornerSpec {
  if (car && page.beam) return designCorner(heaveTwin(car.design, car.link.end), car.link.end);
  if (car && page.solid) return designCorner(independentTwin(car.design, car.link.end), car.link.end);
  return car ? designCorner(car.design, car.link.end) : page.base.corner();
}

/** The name a page's car shows to the visitor: its link's (src/data/suspension-links.ts). */
export const carName = (car: PageCar): string => car.link.name;

/**
 * The same car with its solid axle at `end` swapped for the typical independent one of that end (a multilink at the
 * rear, double wishbones in front) on the same track, tyres and bar, with a typical independent corner's unsprung mass
 * (40 kg, not the axle's half): what the solid-axle pages set beside the axle, so the difference is the layout alone. A
 * design whose axle is independent comes back as it is.
 * @source suspension/typical-corner
 */
export function independentTwin(design: ChassisDesign, end: AxleEnd): ChassisDesign {
  const a = axleOf(design, end);
  if (!isSolid(a.layout)) return design;
  const layout: DesignLayout = end === 'R' ? 'multilink' : 'double-wishbone';
  const keep = { trackMm: a.trackMm, barMm: a.barMm, barWallMm: a.barWallMm, unsprungKg: Kilograms(40) };
  return resolveChassis(withAxle(design, end, { ...onTyre(typicalAxle(layout, end), a), ...keep }));
}

/** The solid axle at one end of a design, as the catalogue builds it. Throws when that axle is independent. */
export function solidSpec(design: ChassisDesign, end: AxleEnd): AxleSpec<SolidAxleLinkage> {
  const spec = catalogueChassis(design);
  const axle = (end === 'F' ? spec.front : spec.rear).axle;
  if (axle.linkage.kind !== 'solid') throw new Error(`The ${end} axle of ${design.car ?? 'the design'} is not a solid axle`);
  return axle as AxleSpec<SolidAxleLinkage>;
}

/** Whether the brakes of a design's axle at `end` sit by the differential, as the catalogue's spec has it (only a
 *  driven axle's can). */
export const brakeInboardAt = (design: ChassisDesign, end: AxleEnd): boolean => catalogueChassis(design).longitudinal.brakeInboard[end === 'F' ? 0 : 1];

/** The design a page or one of its cars stands for: the car's, or the page's own typical car. */
export const choiceDesign = (page: SuspensionPage, car: PageCar | null): ChassisDesign | null => car?.design ?? page.base.design?.() ?? null;

/** The typical car of the double wishbone and multilink pages: the default design driven at the rear, with a double
 *  wishbone in front and a multilink at the back, and a little more of its weight at the rear. Estimates throughout.
 *  @source suspension/typical-chassis */
export const TYPICAL_RWD: ChassisDesign = Object.freeze(
  designOf(carParams({ drive: 'rwd', frontShare: 0.52 }), typicalAxle('double-wishbone', 'F'), typicalAxle('multilink', 'R')),
);

/** The typical car of the trailing-arm page: the default compact front-driven car on trailing arms at the rear. */
export const TYPICAL_FWD_TRAILING: ChassisDesign = Object.freeze(designOf(DEFAULT_CAR, typicalAxle('macpherson', 'F'), typicalAxle('trailing-arm', 'R')));

/** The typical car of the semi-trailing page: the default design driven at the rear on semi-trailing arms.
 *  @source suspension/typical-chassis */
export const TYPICAL_RWD_SEMI: ChassisDesign = Object.freeze(
  designOf(carParams({ drive: 'rwd', frontShare: 0.52 }), typicalAxle('macpherson', 'F'), typicalAxle('semi-trailing', 'R')),
);

/** The typical car of the swing-axle page: a small car with its engine at the back over a driven swing axle, most of
 *  its weight on the rear wheels. Estimates throughout. @source suspension/typical-chassis */
export const TYPICAL_REAR_ENGINE: ChassisDesign = Object.freeze(
  designOf(carParams({ massKg: 1000, drive: 'rwd', frontShare: 0.42 }), typicalAxle('macpherson', 'F'), typicalAxle('swing-axle', 'R')),
);

/** The typical car of the twist-beam page: the default compact front-driven car on a twist beam at the rear, with a bar
 *  inside the beam. Estimates throughout. */
export const TYPICAL_FWD_TWIST: ChassisDesign = Object.freeze(designOf(DEFAULT_CAR, typicalAxle('macpherson', 'F'), typicalAxle('twist-beam', 'R')));

/** The typical car of the live-axle page: the default rear-driven car with a live axle on four parallel links and a
 *  Panhard rod (the template's typical intent), a strut in front. Estimates throughout.
 *  @source suspension/typical-chassis */
export const TYPICAL_LIVE_AXLE: ChassisDesign = Object.freeze(
  resolveChassis(designOf(carParams({ drive: 'rwd', frontShare: 0.53 }), typicalAxle('macpherson', 'F'), typicalAxle('live-axle', 'R'))),
);

/** The typical car of the de Dion page: the same car with a de Dion tube on Watt's linkage and the differential on the
 *  body. Estimates throughout. @source suspension/typical-chassis */
export const TYPICAL_DE_DION: ChassisDesign = Object.freeze(
  resolveChassis(designOf(carParams({ drive: 'rwd', frontShare: 0.52 }), typicalAxle('macpherson', 'F'), typicalAxle('de-dion', 'R'))),
);
