// The drivetrains section's own registry: the pages of its layouts (stage V4a: the eleven of the plan's table, by the
// classes of SAE J1952), the real car that stands for each, the scenes and the pages each scene is on, and what the
// section needs to know of its cars beyond their records. The section lists its cars here; a car with a body elsewhere
// on the site does not enter it by itself.
//
// Decision 14 of the drivetrains plan: a height of the centre of mass is only ever shown with how it is known, best
// first: measured, from NHTSA's static stability factor, an estimate of the car's class (docs/research/drivetrains.md
// §3.5; docs/drivetrain-layout-model.md). The heights stay here and out of CarRecord, where they would move the
// other sections' laps, suspensions and snapshots.

import { t } from '../i18n/t.ts';
import type { LaunchSetup } from '../drive-layout/launch-car.ts';
import { CG_HEIGHT_ESTIMATE_M, drivingMassKg, type CarBody, type CarDimensions } from '../vehicle/car.ts';
import { drivelineById } from './drivelines.ts';

/** How a height of the centre of mass is known. */
export type CgMethod = 'measured' | 'ssf' | 'class';

export interface CgHeight {
  readonly m: number;
  readonly method: CgMethod;
  /** For 'ssf': NHTSA's static stability factor, t/(2·h), and the car it rated, when that is another of the same body. */
  readonly ssf?: { readonly factor: number; readonly ratedCar: string };
}

/** What the section needs of a car beyond its record. */
export interface LayoutCar {
  /** Power of the car's engine as the engine catalogue has it, metric hp: kept here so that the section's page need not
   *  fetch the whole catalogue; tests/drive-layouts.test.ts holds it to engineFacts(). A car with motors: the sum of
   *  their peak powers. */
  readonly powerHp: number;
  /** The record's own body.cgHeightM where it has one, which is then 'measured' ('ssf' where the record derives it). */
  readonly cgHeight: CgHeight;
  /** Raced on the comparison page (#/drivetrains). */
  readonly compared: boolean;
  /** What the model drives with in place of the car's own, for the page to say; absent: everything is the car's. */
  readonly note?: () => string;
  /** Its K2 runs stand on typical suspension (k2-chassis.ts, k2-electric.ts), which a page with such a run says. The table
   *  that knows is too heavy for a page: tests/drive-layout-launch-scene.test.ts holds the two together. */
  readonly standInChassis?: true;
  /** Its ramp travel index as made, by k2RampIndex (k2-car.ts): how far up a 20° ramp a front wheel gets before a wheel
   *  lifts, thousandths of the wheelbase. The run takes half a second, so the figure stands here and
   *  tests/drive-layout-ramp.test.ts holds it to the model. */
  readonly rti?: number;
}

export const LAYOUT_CARS: Readonly<Record<string, LayoutCar>> = {
  'civic-type-r-fk8': { powerHp: 320, cgHeight: { m: 0.52, method: 'class' }, compared: true },
  'bmw-m3-e30': { powerHp: 200, cgHeight: { m: 0.533, method: 'measured' }, compared: true },
  'porsche-718-cayman-gt4': { powerHp: 420, cgHeight: { m: 0.47, method: 'class' }, compared: true },
  'porsche-911-carrera-t-992': { powerHp: 385, cgHeight: { m: 0.47, method: 'class' }, compared: true },
  // NHTSA never rated a Land Cruiser 100 or a Lexus LX 470. 0.72 m gives it a factor of 1.12, among the ones NHTSA gives
  // Toyota's other body-on-frame cars: 4Runner 1.12-1.17, FJ Cruiser 1.10, Sequoia 1.20 (DOT HS 812 444, appendix).
  'toyota-land-cruiser-100': { powerHp: 205, cgHeight: { m: 0.72, method: 'class' }, compared: true, standInChassis: true, rti: 481 },
  // This generation's STI has no rating of its own; the 2020 WRX of the same body has a rollover risk of 10.1 %, which is
  // NHTSA's factor of 1.45. The WRX/STI of 2012-2014, the body before it, was rated at 10.3 %, a factor of 1.44.
  'subaru-wrx-sti-va': { powerHp: 309, cgHeight: { m: 0.53, method: 'ssf', ssf: { factor: 1.45, ratedCar: 'Subaru WRX 2020' } }, compared: true, rti: 300 },
  // The LuAZ's height was not published. 0.65 m is the class's (short off-roaders on independent suspension): a factor of
  // 1.02 on its narrow track, under the wider Land Cruiser's, and the low flat-floored body keeps it under that car's height.
  'luaz-969m': { powerHp: 40, cgHeight: { m: 0.65, method: 'class' }, compared: false, standInChassis: true },
  'toyota-gr-yaris': { powerHp: 261, cgHeight: { m: 0.5, method: 'class' }, compared: false, standInChassis: true, rti: 295 },
  'porsche-911-carrera-4-992': {
    powerHp: 385, cgHeight: { m: 0.47, method: 'class' }, compared: false,
    note: () =>
      t('Справжній Carrera 4 має восьмиступеневу коробку з двома зчепленнями (PDK). Крізь які шестерні вона крутить передню вісь, у технічних даних Porsche не сказано, тому в моделі авто їде з семиступеневою механікою Carrera T: таку саму Porsche ставила з повним приводом у Carrera 4S і Carrera 4 GTS. Механіка на кожному перемиканні розриває тягу, тож розгін моделі повільніший за заводський.'),
  },
  'ford-focus-rs-mk3': { powerHp: 350, cgHeight: { m: 0.52, method: 'class' }, compared: false },
  // 137 + 180 kW. NHTSA rated the Model 3 of 2018-2023 at a rollover risk of 6.6 %, which is its factor of 1.71 or 1.72
  // on the curve of the WRX's; either one makes 0.46 m.
  'tesla-model-3-lr-awd': { powerHp: 431, cgHeight: { m: 0.46, method: 'ssf', ssf: { factor: 1.71, ratedCar: 'Tesla Model 3 2018' } }, compared: false, standInChassis: true },
  // NHTSA prints the factor of both Q5 bodies: 1.27 for the model years 2009-2017 and 1.24 for 2018-2025.
  'audi-q5-8r': { powerHp: 211, cgHeight: { m: 0.636, method: 'ssf', ssf: { factor: 1.27, ratedCar: 'Audi Q5 2009' } }, compared: false, standInChassis: true },
  'audi-q5-fy': { powerHp: 265, cgHeight: { m: 0.65, method: 'ssf', ssf: { factor: 1.24, ratedCar: 'Audi Q5 2018' } }, compared: false, standInChassis: true },
  // NHTSA never rated a Macan. 0.62 m gives it 1.33, between the Q5s and a car: it stands 4 cm lower than the newer Q5 on a wider track.
  'porsche-macan-95b': { powerHp: 265, cgHeight: { m: 0.62, method: 'class' }, compared: false, standInChassis: true },
};

export type DriveLayoutId =
  | 'fwd' | 'fr' | 'mr' | 'rr'
  | 'part-time' | 'full-time' | 'centre-lsd' | 'hang-on' | 'hang-on-rear' | 'vectoring' | 'electric';

/** The two groups the section's navigation shows: one driven axle, and both. */
export type DriveLayoutGroup = 'one-axle' | 'awd';

/** A four-wheel drive's class by SAE J1952, which goes by the hardware and not by its control. */
export interface J1952 {
  readonly cls: 'part-time' | 'full-time' | 'on-demand';
  readonly kind?: 'fixed' | 'variable' | 'active' | 'independent';
}

/** A page's own article, written by the stage that makes the page: src/data/drive-layouts/<page>.ts, with its English in
 *  src/i18n/en/drivetrains-<page>.ts. The page fetches it (src/ui/drivetrains/pages.ts), so the section's other pages
 *  do not carry it. */
export interface LayoutArticle {
  /** The layout in two sentences. */
  readonly lead: () => string;
  /** How it is built, and why so. */
  readonly how: () => string;
  readonly why: () => string;
  /** What this very car does with it, by the maker's own words, and what nobody published. */
  readonly car: () => string;
  readonly verify: () => string;
  readonly pros: ReadonlyArray<() => string>;
  readonly cons: ReadonlyArray<() => string>;
  /** How the device came to what it is, a line a generation. */
  readonly timeline?: { readonly title: () => string; readonly steps: ReadonlyArray<{ readonly year: number; readonly text: () => string }>; readonly note: () => string };
  /** Other cars of the kind, a line each, without a model. */
  readonly others: ReadonlyArray<() => string>;
  /** Neighbouring layouts, for the article's last section. */
  readonly seeAlso: readonly DriveLayoutId[];
  readonly sources: readonly string[];
}

export interface DriveLayoutPage {
  readonly id: DriveLayoutId;
  readonly group: DriveLayoutGroup;
  /** Null with one driven axle, which the standard does not class. */
  readonly j1952: J1952 | null;
  /** The car that stands for the layout: a record's id (src/data/cars.ts), or an electric car's. */
  readonly car: string;
  /** Other cars the page can show (#/drivetrains/<page>/<car>). */
  readonly variants: readonly string[];
  /** The car's record is still to come: such a page has nothing to show and stays closed. */
  readonly pending?: true;
}

/** The pages in the order the section walks them. */
export const LAYOUT_PAGES: readonly DriveLayoutPage[] = [
  { id: 'fwd', group: 'one-axle', j1952: null, car: 'civic-type-r-fk8', variants: [] },
  { id: 'fr', group: 'one-axle', j1952: null, car: 'bmw-m3-e30', variants: [] },
  { id: 'mr', group: 'one-axle', j1952: null, car: 'porsche-718-cayman-gt4', variants: [] },
  { id: 'rr', group: 'one-axle', j1952: null, car: 'porsche-911-carrera-t-992', variants: [] },
  { id: 'part-time', group: 'awd', j1952: { cls: 'part-time' }, car: 'luaz-969m', variants: [] },
  { id: 'full-time', group: 'awd', j1952: { cls: 'full-time', kind: 'fixed' }, car: 'toyota-land-cruiser-100', variants: [] },
  { id: 'centre-lsd', group: 'awd', j1952: { cls: 'full-time', kind: 'variable' }, car: 'subaru-wrx-sti-va', variants: [] },
  { id: 'hang-on', group: 'awd', j1952: { cls: 'on-demand' }, car: 'toyota-gr-yaris', variants: [] },
  { id: 'hang-on-rear', group: 'awd', j1952: { cls: 'on-demand' }, car: 'porsche-911-carrera-4-992', variants: [] },
  { id: 'vectoring', group: 'awd', j1952: { cls: 'on-demand', kind: 'active' }, car: 'ford-focus-rs-mk3', variants: [] },
  { id: 'electric', group: 'awd', j1952: { cls: 'on-demand', kind: 'independent' }, car: 'tesla-model-3-lr-awd', variants: [] },
];

export type SceneId = 'flow' | 'launch' | 'corner' | 'ice' | 'steer' | 'air' | 'split' | 'tight-turn' | 'low' | 'timeline' | 'vector';

export interface DriveScene {
  readonly id: SceneId;
  /** The pages the plan gives the scene to. */
  readonly pages: readonly DriveLayoutId[];
  /** Those of them that show it already: a stage that makes a scene, or a page, adds what it turned on. */
  readonly shown: readonly DriveLayoutId[];
}

const EVERY_PAGE = LAYOUT_PAGES.map((p) => p.id);

/** The scenes (`?s=`) in the order a page lists them; the first one a page shows is what it opens on. */
export const DRIVE_SCENES: readonly DriveScene[] = [
  { id: 'flow', pages: EVERY_PAGE, shown: ['fwd', 'fr', 'mr', 'rr', 'part-time', 'full-time', 'centre-lsd', 'hang-on', 'hang-on-rear', 'electric'] },
  // Not on the pages of a coupling, neither this nor the turn: the race holds the car's own split, and a coupling has
  // none (factorySplitOf gives it one axle alone); the turn has not been judged behind a coupling or a dog yet.
  { id: 'launch', pages: EVERY_PAGE, shown: ['fwd', 'fr', 'mr', 'rr', 'part-time', 'full-time', 'centre-lsd', 'electric'] },
  { id: 'corner', pages: EVERY_PAGE, shown: ['fwd', 'fr', 'mr', 'rr', 'full-time', 'centre-lsd'] },
  { id: 'ice', pages: ['fwd', 'fr', 'mr', 'rr', 'full-time', 'centre-lsd', 'hang-on'], shown: ['fwd', 'fr', 'mr', 'rr', 'full-time', 'centre-lsd', 'hang-on'] },
  { id: 'steer', pages: ['fwd'], shown: ['fwd'] },
  { id: 'air', pages: ['part-time', 'full-time', 'centre-lsd', 'hang-on'], shown: ['full-time', 'centre-lsd', 'hang-on'] },
  { id: 'split', pages: ['centre-lsd'], shown: ['centre-lsd'] },
  { id: 'tight-turn', pages: ['part-time', 'full-time'], shown: ['part-time', 'full-time'] },
  { id: 'low', pages: ['part-time', 'full-time'], shown: ['part-time', 'full-time'] },
  { id: 'timeline', pages: ['hang-on', 'hang-on-rear', 'electric'], shown: ['hang-on', 'hang-on-rear', 'electric'] },
  { id: 'vector', pages: ['mr', 'vectoring'], shown: [] },
];

/** The scenes a page shows now. */
export const scenesOf = (page: DriveLayoutId): readonly SceneId[] => DRIVE_SCENES.filter((s) => s.shown.includes(page)).map((s) => s.id);

export const layoutPage = (id: string): DriveLayoutPage | undefined => LAYOUT_PAGES.find((p) => p.id === id);
/** The page that shows a car, as its own or as a variant. */
export const pageOfCar = (car: string): DriveLayoutPage | undefined => LAYOUT_PAGES.find((p) => p.car === car || p.variants.includes(car));

/** A layout of the comparison page with its car's figures. */
export interface DriveLayoutRow extends LayoutCar {
  readonly id: DriveLayoutId;
  readonly car: string;
}

/** The layouts the comparison page races, in the order of the pages. */
export const DRIVE_LAYOUTS: readonly DriveLayoutRow[] = LAYOUT_PAGES.flatMap(({ id, car }) => (LAYOUT_CARS[car]?.compared ? [{ id, car, ...LAYOUT_CARS[car] }] : []));

const LAYOUT_LABELS: Readonly<Record<DriveLayoutId, () => string>> = {
  fwd: () => t('Передній привід'),
  fr: () => t('Двигун спереду, привід назад'),
  mr: () => t('Двигун у базі, привід назад'),
  rr: () => t('Двигун за задньою віссю'),
  'part-time': () => t('Повний привід, що підключає водій'),
  'full-time': () => t('Постійний повний привід'),
  'centre-lsd': () => t('Повний привід, самоблокувальний міжосьовий'),
  'hang-on': () => t('Повний привід, муфта до задньої осі'),
  'hang-on-rear': () => t('Повний привід, муфта до передньої осі'),
  vectoring: () => t('Векторизація моменту муфтами'),
  electric: () => t('Електричний повний привід'),
};

export const layoutLabel = (id: DriveLayoutId): string => LAYOUT_LABELS[id]();

export const layoutById = (id: string): DriveLayoutRow | undefined => DRIVE_LAYOUTS.find((r) => r.id === id);
export const layoutOfCar = (car: string): DriveLayoutRow | undefined => DRIVE_LAYOUTS.find((r) => r.car === car);

/** The height of a car's centre of mass for this section, with its method: the record's own figure first. */
export function cgHeightOf(car: CarBody): CgHeight {
  if (car.body.cgHeightM !== null && car.body.cgFromSsf) return { m: car.body.cgHeightM, method: 'ssf', ssf: car.body.cgFromSsf };
  if (car.body.cgHeightM !== null) return { m: car.body.cgHeightM, method: 'measured' };
  return LAYOUT_CARS[car.id]?.cgHeight ?? { m: CG_HEIGHT_ESTIMATE_M, method: 'class' };
}

/** What a drawing of the car from above needs. */
export type CarOutline = Pick<CarDimensions, 'lengthM' | 'widthM' | 'frontOverhangM'>;

/** The car from above; every car the section shows has its dimensions. */
export const outlineOf = (car: CarBody): CarOutline => car.dimensions!;

/**
 * Front share of the torque the car's own link gives while it slips freely: the centre gears' share, or all of it to the
 * axle driven directly ahead of a coupling or a dog. Null for a car with one driven axle or without a link.
 */
export function factorySplitOf(carId: string): number | null {
  const link = drivelineById(carId)?.link;
  if (!link || link.kind === 'none') return null;
  if (link.kind === 'centre') return link.centre.frontShare;
  return link.primary === 'front' ? 1 : 0;
}

/** The axle a part-time drive goes on alone on a road, its dog open; null for every other drive. */
export function roadAxleOf(carId: string): 'front' | 'rear' | null {
  const link = drivelineById(carId)?.link;
  return link?.kind === 'dog' ? link.primary : null;
}

/** The split a car with one driven axle gets in the fixed-split lane until the visitor moves it. */
const EVEN_SPLIT = 0.5;

/** The car as made, on a dry road: where the page's panel starts and 'Factory' returns to. */
export const factorySetup = (car: CarBody): LaunchSetup => ({
  surface: 'dry',
  massKg: drivingMassKg(car),
  frontShare: car.body.frontShare,
  cgHeightM: cgHeightOf(car).m,
  splitFront: factorySplitOf(car.id) ?? EVEN_SPLIT,
});
