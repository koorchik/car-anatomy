// What each type of tyre does on every surface: friction at the conditions it was measured in, how temperature changes
// it, how far the brands of the type spread, and the tread that water and wear work on. Types are modelled, never
// brands. Every number says where it comes from; the sources are in docs/research/tyres.md (§5, §6, §8), and
// docs/tyre-model.md says what was solved from what. src/tyres/grip.ts evaluates this table.
//
// Plain data with no page, no records and no text: the audio worklet, the lap's workers and Node run this folder.

import { Celsius, FrictionCoefficient, KelvinDifference, Millimetres } from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import { TYRE_MU } from '../vehicle/tyre-data.ts';
import type { TyreId } from '../vehicle/vehicle.ts';

/** Measured: a primary source that was read. Secondary: someone's account of one, or an excerpt. Estimate: ours. */
export type FigureStatus = 'measured' | 'secondary' | 'estimate';

export interface Figure<T> {
  readonly value: T;
  readonly status: FigureStatus;
}

/** Friction over temperature is a parabola: 1 at the optimum and nothing `halfWidth` away from it (grip.ts has the floor). */
export interface GripWindow {
  readonly optimum: Celsius;
  readonly halfWidth: KelvinDifference;
}

export interface SurfaceFriction {
  /** Mean friction of a whole car's stop at the reference temperature. */
  readonly mu: Figure<FrictionCoefficient>;
  /** The tread's temperature `mu` belongs to. */
  readonly reference: Celsius;
  /** Null where friction does not change with temperature, or nobody has published how. */
  readonly window: Figure<GripWindow | null>;
  /** Half the spread between the brands of the type, as a share of `mu`. */
  readonly band: Figure<number>;
}

/** On ice every type is a fixed share of the studless ice tyre, whose own friction rises as the ice gets colder (iceFriction in grip.ts). */
export interface IceFriction {
  readonly ofNordic: Figure<number>;
  /** Studs add their own hold on ice near its melting point. */
  readonly studs: boolean;
  readonly band: Figure<number>;
}

/** Class of rolling resistance on the EU label (Regulation 2020/740, class C1). */
export type RollingClass = 'A' | 'B' | 'C' | 'D' | 'E';

/**
 * Rolling resistance over the load: the middle of a class, and of the two open ones a little inside their limit [estimate].
 * @source tyres/rolling-classes
 */
export const ROLLING_RESISTANCE: Readonly<Record<RollingClass, number>> = { A: 0.006, B: 0.0072, C: 0.0084, D: 0.0098, E: 0.011 };

export interface TyreType {
  readonly id: TyreId;
  /** Dry friction as a share of the street tyre's. */
  readonly dryShare: Figure<number>;
  readonly dry: SurfaceFriction;
  readonly wet: SurfaceFriction;
  readonly snow: SurfaceFriction;
  readonly ice: IceFriction;
  /** Loose stones; what a locked wheel ploughs up comes on top (SURFACE_PLOUGH, surface.ts). */
  readonly gravel: SurfaceFriction;
  /** Tread of a new tyre. */
  readonly tread: Figure<Millimetres>;
  /** φ: the share of its tread depth that takes water out of the patch. */
  readonly grooves: Figure<number>;
  readonly rolling: Figure<RollingClass>;
}

/**
 * What the friction of the table belongs to on each surface but the dry one, where it is the type's own.
 * @source tyres/type-table
 */
export const REFERENCE: Readonly<Record<Exclude<SurfaceId, 'dry'>, Celsius>> = { wet: Celsius(16), snow: Celsius(-3), ice: Celsius(-5), gravel: Celsius(16) };
/**
 * The tread of a road tyre in a test on a warm day: asphalt of 30 °C and the 20 K of treadTemperature.
 * @source tyres/tread-rise
 */
const ROAD_TREAD = Celsius(50);

const measured = <T>(value: T): Figure<T> => ({ value, status: 'measured' });
const secondary = <T>(value: T): Figure<T> => ({ value, status: 'secondary' });
const estimate = <T>(value: T): Figure<T> => ({ value, status: 'estimate' });

const windowOf = (optimum: number, halfWidth: number): GripWindow => ({ optimum: Celsius(optimum), halfWidth: KelvinDifference(halfWidth) });

/**
 * Where nobody compared the brands of a type: the spread of the types somebody did compare (±7 % dry, 8–23 % wet, 5–7 % on snow, 14–16 % on ice).
 * @source tyres/type-table
 */
const UNKNOWN_BAND = { dry: estimate(0.07), wet: estimate(0.12), snow: estimate(0.1), ice: estimate(0.2) } as const;

// Every window has a number nobody measured, so none is 'measured', not even one drawn through measurements: what was
// measured is a row of src/data/tyre-tests.ts, and a curve is ours between and beyond the rows.
//
// Dry windows (research §5). Street: the 10 % a high-performance summer tyre lost from cold to hot on the Flat-Trac,
// with 50 and 90 °C put to those words by us. Slick: laid along the quadratic of the FSAE tyre from 20 to 100 °C; that
// curve itself peaks at 112 °C and is 170 wide. The rest keep the order of the tests on hot and on cold asphalt.
// @source tyres/dry-window
const STREET_DRY = windowOf(50, 130);
/** @source tyres/dry-window */
const TOURING_DRY = windowOf(45, 160);
/** @source tyres/dry-window */
const ALLSEASON_DRY = windowOf(40, 150);
// A winter compound is at its best in the cold of the winter road (Goodyear): the optimum there is ours, and the width
// leaves a hot tread as much as before, so the summer tyre stays ahead on a dry road in any frost. @source tyres/dry-window
const WINTER_DRY = windowOf(10, 200);
/** @source tyres/dry-window */
const TRACK200_DRY = windowOf(70, 150);
/** @source tyres/dry-window */
const SEMI_DRY = windowOf(85, 190);
/** @source tyres/dry-window */
const SLICK_DRY = windowOf(95, 130);

// Wet windows: a compound holds best near the temperature it is made for. UN Regulation 117 corrects the wet grip of a
// summer tyre to 20 °C and of a snow tyre to 10 °C, and by its table the first falls by a tenth from 16 to 7 °C while the
// second rises; the summer tyre's best is at 25 °C there. The widths are solved from two stops of the TCS on wet asphalt
// of 7 and of 16 °C, which give one ratio; the winter tyre's optimum is ours, and colder its curve is that choice.
// @source tyres/wet-window
const SUMMER_WET = windowOf(25, 46.1);
/** @source tyres/wet-window */
const WINTER_WET = windowOf(2, 38.6);

const dry = (id: TyreId, status: FigureStatus, window: Figure<GripWindow>, reference: Celsius, band: Figure<number> = UNKNOWN_BAND.dry): SurfaceFriction => ({
  mu: { value: FrictionCoefficient(TYRE_MU[id]), status }, reference, window, band,
});
const wet = (mu: Figure<number>, window: Figure<GripWindow | null>, band: Figure<number> = UNKNOWN_BAND.wet): SurfaceFriction => ({
  mu: { value: FrictionCoefficient(mu.value), status: mu.status }, reference: REFERENCE.wet, window, band,
});
/** No test gives snow friction at two temperatures, so it stays as it is. */
const snow = (mu: Figure<number>, band: Figure<number> = UNKNOWN_BAND.snow): SurfaceFriction => ({
  mu: { value: FrictionCoefficient(mu.value), status: mu.status }, reference: REFERENCE.snow, window: estimate(null), band,
});
const ice = (ofNordic: Figure<number>, band: Figure<number> = UNKNOWN_BAND.ice, studs = false): IceFriction => ({ ofNordic, studs, band });
const mm = (depth: Figure<number>): Figure<Millimetres> => ({ value: Millimetres(depth.value), status: depth.status });

/** On loose stones it is they that give way, so every type has one friction there, at no particular temperature
 *  [estimate]: the middle of nine cars that stopped with their anti-lock, 0.46 to 0.36 (NHTSA). @source tyres/gravel */
export const GRAVEL: SurfaceFriction = {
  mu: measured(FrictionCoefficient(0.41)), reference: REFERENCE.gravel, window: estimate(null), band: measured(0.12),
};

/**
 * φ of a tread with a road pattern and of a semi-slick's few grooves (research §7), fitted with the water law.
 * @source tyres/spin-up
 */
const ROAD_GROOVES = estimate(0.4);
/** @source tyres/spin-up */
const FEW_GROOVES = estimate(0.2);

type Entry = Omit<TyreType, 'id' | 'dryShare' | 'tread' | 'gravel'> & { readonly tread: Figure<number> };
const type = (id: TyreId, entry: Entry): TyreType => ({
  id,
  dryShare: { value: TYRE_MU[id] / TYRE_MU.street, status: entry.dry.mu.status },
  ...entry,
  tread: mm(entry.tread),
  gravel: GRAVEL,
});

/** @source tyres/type-table */
export const TYRE_TYPES: Readonly<Record<TyreId, TyreType>> = {
  touring: type('touring', {
    dry: dry('touring', 'estimate', estimate(TOURING_DRY), ROAD_TREAD, measured(0.07)),
    // Three fields of summer tyres on the ADAC's track and the TCS's own pair: 0.65 to 0.80, each by its middle.
    wet: wet(measured(0.7), estimate(SUMMER_WET), measured(0.15)),
    snow: snow(measured(0.16)),
    ice: ice(measured(0.65)),
    tread: measured(8),
    grooves: ROAD_GROOVES,
    rolling: estimate('B'),
  }),
  street: type('street', {
    dry: dry('street', 'secondary', estimate(STREET_DRY), ROAD_TREAD, measured(0.07)),
    // The middle of a whole field, not its best tyre: twenty of one size stopped on 0.89 to 0.56.
    wet: wet(measured(0.72), estimate(SUMMER_WET), measured(0.23)),
    snow: snow(estimate(0.15)),
    // On ice the only summer tyre ever compared with a Nordic one is not named.
    ice: ice(estimate(0.65)),
    tread: measured(8),
    grooves: ROAD_GROOVES,
    rolling: estimate('C'),
  }),
  track200: type('track200', {
    // From lap times of one car on both types, by the lap's own answer to friction (research §8).
    dry: dry('track200', 'estimate', estimate(TRACK200_DRY), TRACK200_DRY.optimum, estimate(0.02)),
    // 1.11 of what four semi-slicks of one test held.
    wet: wet(secondary(0.69), estimate(SUMMER_WET)),
    snow: snow(estimate(0.12)),
    ice: ice(estimate(0.4)),
    tread: estimate(7),
    grooves: estimate(0.3),
    rolling: estimate('D'),
  }),
  semi: type('semi', {
    dry: dry('semi', 'secondary', estimate(SEMI_DRY), SEMI_DRY.optimum),
    wet: wet(measured(0.62), estimate(SUMMER_WET), measured(0.08)),
    snow: snow(estimate(0.1)),
    ice: ice(estimate(0.4)),
    tread: estimate(6),
    grooves: FEW_GROOVES,
    rolling: estimate('D'),
  }),
  slick: type('slick', {
    dry: dry('slick', 'estimate', estimate(SLICK_DRY), SLICK_DRY.optimum),
    // 0.46 of what four semi-slicks of the same test held.
    wet: wet(secondary(0.29), estimate(SUMMER_WET)),
    snow: snow(estimate(0.08)),
    ice: ice(estimate(0.3)),
    tread: estimate(5),
    grooves: measured(0),
    rolling: estimate('E'),
  }),
  // Nobody has published a test of one. On snow and ice, where the research has not even an estimate, the model needs
  // some number and takes the semi-slick's.
  rain: type('rain', {
    dry: dry('rain', 'estimate', estimate(STREET_DRY), ROAD_TREAD),
    wet: wet(estimate(0.95), estimate(SUMMER_WET)),
    snow: snow(estimate(0.1)),
    ice: ice(estimate(0.4)),
    tread: estimate(8),
    grooves: ROAD_GROOVES,
    rolling: estimate('E'),
  }),
  allseason: type('allseason', {
    dry: dry('allseason', 'measured', estimate(ALLSEASON_DRY), ROAD_TREAD, measured(0.07)),
    // The same stops at 7 and at 16 °C, both by the best and by the worst of the test.
    wet: wet(measured(0.67), measured(null), measured(0.12)),
    snow: snow(measured(0.31), measured(0.07)),
    ice: ice(measured(0.68), measured(0.14)),
    tread: measured(8),
    grooves: ROAD_GROOVES,
    rolling: measured('C'),
  }),
  winter: type('winter', {
    dry: dry('winter', 'measured', estimate(WINTER_DRY), ROAD_TREAD, estimate(0.07)),
    wet: wet(measured(0.61), estimate(WINTER_WET), measured(0.2)),
    snow: snow(measured(0.34), measured(0.05)),
    ice: ice(measured(0.75), measured(0.16)),
    tread: measured(9),
    grooves: ROAD_GROOVES,
    rolling: estimate('C'),
  }),
  nordic: type('nordic', {
    dry: dry('nordic', 'measured', estimate(WINTER_DRY), ROAD_TREAD),
    // 0.83 of the summer tyre beside it at the VTI, 0.70 of the one of its own brand.
    wet: wet(measured(0.55), estimate(WINTER_WET)),
    snow: snow(measured(0.35)),
    ice: ice(measured(1), estimate(0.18)),
    tread: estimate(9),
    grooves: ROAD_GROOVES,
    rolling: estimate('D'),
  }),
  studded: type('studded', {
    dry: dry('studded', 'measured', estimate(WINTER_DRY), ROAD_TREAD),
    wet: wet(measured(0.55), estimate(WINTER_WET)),
    snow: snow(measured(0.36)),
    ice: ice(measured(1), estimate(0.18), true),
    tread: estimate(9),
    grooves: ROAD_GROOVES,
    rolling: estimate('E'),
  }),
  offroad: type('offroad', {
    dry: dry('offroad', 'measured', estimate(TOURING_DRY), ROAD_TREAD),
    wet: wet(measured(0.55), estimate(SUMMER_WET), measured(0.1)),
    snow: snow(measured(0.28)),
    ice: ice(estimate(0.6)),
    tread: measured(10),
    grooves: ROAD_GROOVES,
    rolling: estimate('D'),
  }),
  classic: type('classic', {
    dry: dry('classic', 'estimate', estimate(STREET_DRY), ROAD_TREAD),
    wet: wet(estimate(0.5), estimate(SUMMER_WET)),
    snow: snow(estimate(0.14)),
    ice: ice(estimate(0.5)),
    tread: estimate(8),
    grooves: ROAD_GROOVES,
    rolling: estimate('E'),
  }),
};
