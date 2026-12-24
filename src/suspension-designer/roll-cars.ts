// The cars the roll scene turns (stage P7): a suspension page's real car is its own design (page-cars.ts); a page's own
// corner stands on a typical car of its kind, the hot hatch of the research for the strut and the typical rear-driven
// car for the double wishbone and the multilink. The scene changes only the anti-roll bars (none, the car's own, a thick
// one, or a diameter), so a car keeps its axles' tables between them, and the whole car gets its VehicleBody from NHTSA
// where NHTSA measured it.
//
// The hot hatch (docs/research/suspensions.md, 13.2; the designer's preset): 1250 kg, 62 % in front, centre of mass at
// 0.55 m, the JTEKT strut in front with a 20 mm bar, the typical twist beam at the rear with no bar of its own beside the
// beam's torsion (stage P6a draws it); every number an estimate.

import { KGF_N, KilogramSquareMetres, Millimetres } from '../shared/units.ts';
import type { Chassis } from '../suspension/chassis.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { ChassisAxle } from '../suspension/chassis-axle.ts';
import type { AnyAxleLinkage, AxleSpec, ChassisSpec, SwayBarSpec } from '../suspension/spec.ts';
import { NHTSA_CARS } from '../vehicle/body-estimate.ts';
import { catalogueChassis } from './catalogue.ts';
import { resolveChassis } from './constraints.ts';
import { carParams } from './defaults.ts';
import { typicalAxleWith } from './tyre-fit.ts';
import { axleOf, designOf, isSolid, withAxle, type AxleEnd, type ChassisDesign } from './design.ts';
import { designCorner, TYPICAL_RWD, type PageCar, type SuspensionPage } from './page-cars.ts';
import type { SuspensionCarId } from '../data/suspension-links.ts';

/** A bar as the scene offers it: none, the car's own, a thick one (THICK_BAR_MM or more), or a diameter in mm. */
export type BarChoice = 'none' | 'factory' | 'thick' | number;

/** The thick bar: 26 mm, the size the chassis tests and the research's hot hatch use (docs/suspension-model.md). A car
 *  whose own bar comes near it or passes it (Mustang GT 34 mm, Civic Type R 29) gets one THICKER_MM over its own.
 *  @source suspension/typical-bars */
export const THICK_BAR_MM = 26;
/** @source suspension/typical-bars */
const THICKER_MM = 4;
/** Diameters the number field takes, mm: the designer's range (constraints.ts), 0 for none.
 *  @source suspension/typical-bars */
export const BAR_RANGE_MM: readonly [number, number] = [10, 40];

/** The research's hot hatch (see the header). @source suspension/typical-chassis */
export const ROLL_HOT_HATCH: ChassisDesign = Object.freeze(
  resolveChassis(
    designOf(
      carParams({ massKg: 1250, frontShare: 0.62, cgHeightMm: 550, wheelbaseMm: 2500, drive: 'fwd' }),
      typicalAxleWith('macpherson', 'F', { trackMm: 1460, tyreWidthMm: 225, tyreAspect: 40, rimIn: 18, barMm: 20, damper: 'sport', camberDeg: -1 }),
      typicalAxleWith('twist-beam', 'R', { trackMm: 1440, tyreWidthMm: 225, tyreAspect: 40, rimIn: 18, barMm: 0, damper: 'sport', camberDeg: -1.5 }),
    ),
  ),
);

/** The car of a page's own corner in the roll and pitch scenes: the page's own typical car where it has one (the pivot,
 *  pushrod, twist-beam and solid-axle pages), else the hot hatch for the strut and the typical rear-driven car. */
export const rollBaseDesign = (page: SuspensionPage): ChassisDesign =>
  page.base.design ? page.base.design() : page.id === 'macpherson' ? ROLL_HOT_HATCH : TYPICAL_RWD;

/** The hot hatch as the handling scene's free car takes it: that car draws independent corners only, so the twist
 *  beam gives way to a typical multilink on the same track and tyres, with no bar. @source suspension/typical-chassis */
export const HANDLING_HOT_HATCH: ChassisDesign = Object.freeze(
  resolveChassis(
    withAxle(ROLL_HOT_HATCH, 'R', typicalAxleWith('multilink', 'R', { trackMm: 1440, tyreWidthMm: 225, tyreAspect: 40, rimIn: 18, barMm: 0, damper: 'sport', camberDeg: -1.5 })),
  ),
);

/** The typical car of the handling scene for a page: the page's own typical design where it has one, the roll scene's
 *  otherwise, with the hot hatch's beam swapped for corners (HANDLING_HOT_HATCH). */
export const handlingBaseDesign = (page: SuspensionPage): ChassisDesign =>
  page.base.design?.() ?? (page.id === 'macpherson' ? HANDLING_HOT_HATCH : rollBaseDesign(page));

/** The design the scene turns for a page and car, before its bars change. */
export const rollDesignOf = (page: SuspensionPage, car: PageCar | null): ChassisDesign => (car ? car.design : rollBaseDesign(page));

/** How each end of a design can be drawn: as an independent corner, as a solid axle (stage P6b), as a twist beam
 *  (stage P6a), or not at all (a beam on a transverse leaf, as the Tatra 11's front). */
type EndDrawing = 'corner' | 'solid' | 'beam' | 'none';

function endDrawing(design: ChassisDesign, end: AxleEnd): EndDrawing {
  const layout = axleOf(design, end).layout;
  if (isSolid(layout)) return 'solid';
  if (layout === 'twist-beam') return 'beam';
  try {
    designCorner(design, end);
    return 'corner';
  } catch {
    return 'none';
  }
}

/**
 * Whether a whole-chassis 3D draws both axles of a design. The roll scene's model (roll-model.ts) takes independent
 * corners, twist beams and solid axles (`solid`: the axles drawn whole); the handling scene's free car takes
 * independent corners only. A beam on a transverse leaf (the Tatra 11's front) has no model in either yet.
 */
export function drawsBothAxles(design: ChassisDesign, solid = false): boolean {
  let ends = DRAWS.get(design);
  if (ends === undefined) {
    ends = [endDrawing(design, 'F'), endDrawing(design, 'R')];
    DRAWS.set(design, ends);
  }
  return ends.every((e) => e === 'corner' || (solid && (e === 'solid' || e === 'beam')));
}

/** How the ends draw, by design (the page cars' designs are frozen objects; building their corners takes a few ms). */
const DRAWS = new WeakMap<ChassisDesign, readonly EndDrawing[]>();

/** The car a whole-chassis scene shows for a page and car: the car itself when the 3D draws it (solid axles too, with
 *  `solid`), otherwise `typical` in its place (and `substituted` names the car left out, for the caption). */
export function sceneCarOf(
  page: SuspensionPage,
  car: PageCar | null,
  typical: ChassisDesign = rollBaseDesign(page),
  solid = false,
): { design: ChassisDesign; car: PageCar | null; substituted: PageCar | null } {
  if (car && drawsBothAxles(car.design, solid)) return { design: car.design, car, substituted: null };
  return { design: typical, car: null, substituted: car };
}

/** The diameter a choice gives on one end of a design, mm (0: none). */
export function barMmOf(design: ChassisDesign, end: AxleEnd, choice: BarChoice): number {
  if (choice === 'factory') return axleOf(design, end).barMm;
  if (choice === 'none') return 0;
  if (choice === 'thick') return Math.min(BAR_RANGE_MM[1], Math.max(THICK_BAR_MM, axleOf(design, end).barMm + THICKER_MM));
  return choice < BAR_RANGE_MM[0] / 2 ? 0 : Math.min(BAR_RANGE_MM[1], Math.max(BAR_RANGE_MM[0], Math.round(choice)));
}

/** Whether both bars of a page's car are its own by a document, and not typical ones. */
export const barsStated = (car: PageCar): boolean => !car.unverified.some((p) => p === 'design.barMmF' || p === 'design.barMmR');

/** The design with the bars the scene chose. */
export function withBars(design: ChassisDesign, front: BarChoice, rear: BarChoice): ChassisDesign {
  const f = barMmOf(design, 'F', front);
  const r = barMmOf(design, 'R', rear);
  if (f === axleOf(design, 'F').barMm && r === axleOf(design, 'R').barMm) return design;
  return withAxle(withAxle(design, 'F', { barMm: Millimetres(f) }), 'R', { barMm: Millimetres(r) });
}

/** NHTSA rows of the scene's cars that NHTSA measured (body-estimate.ts): the 190 of 1987 is the W201. */
const NHTSA_ROW: Partial<Record<SuspensionCarId, string>> = { 'mercedes-190-w201': '1987 Mercedes 190 (V158)' };

/** Where the whole car's inertias come from in the scene. */
export type InertiaSource = 'nhtsa' | 'maker' | 'estimate';

/** The chassis spec of a design for the scene: the catalogue's, with NHTSA's inertias where NHTSA measured the car
 *  (scaled to the design's mass, as to-spec.ts scales a record's). @source suspension/typical-chassis */
export function rollSpec(design: ChassisDesign, carId: SuspensionCarId | null): ChassisSpec {
  const spec = catalogueChassis(design);
  const row = carId ? NHTSA_CARS.find((r) => r.car === NHTSA_ROW[carId]) : undefined;
  if (!row) return spec;
  const k = design.massKg / (row.weightN / KGF_N);
  return { ...spec, body: { ...spec.body, inertia: { ixx: KilogramSquareMetres(row.ixx * k), iyy: KilogramSquareMetres(row.iyy * k), izz: KilogramSquareMetres(row.izz * k), source: 'nhtsa' } } };
}

export const inertiaSource = (spec: ChassisSpec): InertiaSource => spec.body.inertia?.source ?? 'estimate';

/** Axles already tabulated, by their geometry and where their bar links sit: a bar's diameter is not in the tables. */
const AXLES = new Map<string, ChassisAxle>();
/** @source suspension/numerics */
const AXLE_CACHE_MAX = 24;

function cachedAxle(axle: AxleSpec<AnyAxleLinkage>, bar: SwayBarSpec | null): ChassisAxle {
  const key = JSON.stringify([axle, bar ? [bar.link, bar.on ?? null] : null]);
  let out = AXLES.get(key);
  if (!out) {
    out = new ChassisAxle(axle, bar);
    if (AXLES.size >= AXLE_CACHE_MAX) AXLES.delete(AXLES.keys().next().value!);
    AXLES.set(key, out);
  } else if (out.bar !== bar) {
    // The same tables with this bar's own spec, so the axle reports the bar it has.
    out = Object.assign(Object.create(Object.getPrototypeOf(out) as object) as ChassisAxle, out, { bar });
  }
  return out;
}

/** The chassis of a spec, its axles' tables shared with every earlier chassis of the same geometry. */
export const rollChassis = (spec: ChassisSpec): Chassis => buildChassis(spec, { axle: cachedAxle });
