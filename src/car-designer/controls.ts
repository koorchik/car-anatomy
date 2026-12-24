// Every control of the car builder, for the "what this changes" checks now and the page's panel later (stage C5): what
// it changes, its options or range, and when it applies. A control that moves none of the quasi-static figures says
// what it moves instead (`only`), or tests/car-build "no control is dead" fails:
// - 'drive': the differential, which only the drive (stage C6a) feels;
// - 'oil': the oil on the lap, which the page works out after a pause (oilAndWear).
//
// Every change goes through editBuild, which knows what a change takes with it.

import { sameDesign, type BrakeDesign } from '../brake-designer/design.ts';
import { onDonor } from '../brake-designer/edit.ts';
import { brakePresets } from '../brake-designer/presets.ts';
import { brakesOf } from '../data/brake-records.ts';
import { CAR_LIST, carById } from '../data/cars.ts';
import { gearboxById } from '../data/gearboxes.ts';
import { TYRE_OPTIONS } from '../data/tyre-names.ts';
import { paramRange } from '../designer/constraints.ts';
import { effectiveOilL, effectiveSump, SUMP_NAMES } from '../designer/lubrication.ts';
import { CATALOGUE_CHOICES } from '../designer/presets.ts';
import { SUMP_KINDS, type SumpKind } from '../engine/systems-spec.ts';
import { DIFF_CHOICES, type DiffChoice } from '../gearbox-designer/design.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { BarGauge } from '../shared/units.ts';
import { CHASSIS_CATALOGUE } from '../suspension-designer/catalogue.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { donorById, DONORS, FINAL_DRIVE, FRONT_SHARE, IDEAL_DEFAULT, IDEAL_GEARS, IDEAL_SPREAD, type BuildTyre, type CarBuild } from './build.ts';
import { isFactory as isOwnDriveline, rangeOf, resolveDriveline } from '../drive-layout/designer/constraints.ts';
import { hasCentreGears } from '../drive-layout/designer/design.ts';
import { mainAxle } from '../gearbox-designer/line-car.ts';
import { designable, drivelineDesignOf, plainDesign } from './driveline.ts';
import { drivelineName } from './driveline-words.ts';
import { donorName as brakeDonorName, presetName } from '../data/brake-finding-words.ts';
import { hasMine, type MyUnits } from './mine.ts';
import { carOf, gearboxBase, lineOf, ownDiff } from './own.ts';
import { donorGearboxType, engineDesignOf, gearboxChoices, resolveBuild, withDesignTyres, withTyresKept } from './resolve.ts';
import { patchBuild, withUnit, type CarUnit } from './store.ts';
import { diameterBound, drivenTyreSize, PRESSURE_STEP, pressureRange, sameSize, sizesAlike, sizesAround, turnAlike, tyresOf, validSize } from './tyres.ts';
import { DIAMETER_WHY } from './diagnostics.ts';
import type { CarId } from '../data/ids.ts';
import { isCatalogueEngineId } from '../data/engines.ts';

export type ControlGroup = 'car' | 'engine' | 'gearbox' | 'driveline' | 'suspension' | 'brakes' | 'tyres';

export const CONTROL_GROUPS: ReadonlyArray<{ id: ControlGroup; label: string }> = [
  { id: 'car', label: t('Авто-донор') },
  { id: 'engine', label: t('Двигун') },
  { id: 'gearbox', label: t('Коробка передач') },
  { id: 'driveline', label: t('Привід') },
  { id: 'suspension', label: t('Підвіска') },
  { id: 'brakes', label: t('Гальма') },
  { id: 'tyres', label: t('Шини') },
];

interface ControlBase {
  id: string;
  group: ControlGroup;
  label: string;
  applies?: (b: CarBuild) => boolean;
  only?: 'drive' | 'oil';
  /** A line under the control, there all the time: why its list is what it is. */
  note?: string;
}

/** A value and its name; one that stands in a group of the list, or cannot be picked for this build, says so. */
export type ChoiceOption = [value: string, name: string, extra?: { group?: string; off?: boolean }];

export interface ChoiceControl extends ControlBase {
  kind: 'choice';
  options: (b: CarBuild) => ChoiceOption[];
  get: (b: CarBuild) => string;
  set: (b: CarBuild, value: string) => CarBuild;
}

export interface NumberControl extends ControlBase {
  kind: 'number';
  range: (b: CarBuild) => { min: number; max: number };
  step: number;
  /** After the number: a litre is not a level or a share. */
  unit?: string;
  get: (b: CarBuild) => number;
  set: (b: CarBuild, value: number) => CarBuild;
}

export type BuildControl = ChoiceControl | NumberControl;

/**
 * One change to a build, with what it takes along: another donor brings its own tyres and final drive, another engine
 * its own sump, another gearbox its own final drive and differential (patchBuild, shared with the designers'
 * "Put in the car"). The result is resolved.
 */
export function editBuild(b: CarBuild, patch: Partial<CarBuild>): CarBuild {
  return resolveBuild(withTyresKept(b, patchBuild(b, patch)));
}


/** Whether the axle the differential's control sets is the front one: on a car that drives both, the one always driven. */
const mainInFront = (b: CarBuild): boolean => {
  const line = lineOf(b);
  return !!line && mainAxle(line) === 'front';
};

const sameDrive = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Other driven axles that the builder offers at once, in the shape the drivetrain designer first gives them; a donor's
 *  own and those its engine cannot turn are not among them. */
const PLAIN = ['front', 'rear', 'both'] as const;
type Plain = (typeof PLAIN)[number];
function plainDrives(b: CarBuild): Plain[] {
  if (!designable(b.donor)) return [];
  const own = drivelineDesignOf({ donor: b.donor, driveline: null });
  return PLAIN.filter((driven) => driven !== own.driven && plainDesign(b.donor, driven).driven === driven);
}
const drivelineOption = (b: CarBuild): string => {
  if (!b.driveline) return 'donor';
  if (!('design' in b.driveline)) return 'design';
  const { design } = b.driveline;
  return plainDrives(b).find((driven) => sameDrive(design, plainDesign(b.donor, driven, design.centreSplit))) ?? 'design';
};
/** The split of a simple change of axles (an old link's), which has a wider range than a design's and stays one. */
const simpleSplit = ({ driveline }: CarBuild): number | null => (driveline && !('design' in driveline) && driveline.driven === 'both' ? driveline.frontShare : null);
const DRIVEN_NAMES: Record<Plain, string> = { front: t('Передні колеса'), rear: t('Задні колеса'), both: t('Усі колеса, вільний міжосьовий') };

/** The value of the visitor's own unit in the lists: the last design of its designer (mine.ts). */
export const MINE = 'mine';
const MINE_GROUP = { group: t('Мої') } as const;
const mineOption = (has: boolean, name: string, off = false): ChoiceOption[] => (has ? [[MINE, name, { ...MINE_GROUP, off }]] : []);
/** Two units of one name in a list: the one that stands in the build now says that it does. */
const inBuild = (name: string, mine: string | null): string => (name === mine ? t('{name} (зараз у збірці)', { name }) : name);
const take = (b: CarBuild, unit: CarUnit): CarBuild => {
  const next = withUnit(b, unit);
  return resolveBuild('suspension' in unit ? withDesignTyres(next) : withTyresKept(b, next));
};

const isIdeal = (b: CarBuild): boolean => !!b.gearbox && 'ideal' in b.gearbox;
const isPiston = (b: CarBuild): boolean => engineDesignOf(b.engine).layout !== 'rotary';
const ideal = (b: CarBuild) => (b.gearbox && 'ideal' in b.gearbox ? b.gearbox.ideal : IDEAL_DEFAULT);

function gearboxName(id: string): string {
  const g = gearboxById(id)!;
  const car = g.car ? carById(g.car) : undefined;
  return car ? `${g.name} · ${car.name}` : g.name;
}

/** The build's tyres said out, and with a change: what the change makes the same as the car's own is dropped (resolveTyre). */
const tyres = (b: CarBuild) => tyresOf(carOf(b), b.tyre);
const editTyre = (b: CarBuild, patch: Partial<BuildTyre>): CarBuild => editBuild(b, { tyre: { id: tyres(b).id, size: tyres(b).size, ...b.tyre, ...patch } });

/** Whether the axles have a size each, by the car's making or by the visitor's choice. */
const splitSizes = (b: CarBuild): boolean => !!carOf(b).tyre.sizeRear || !!b.tyre?.other;
const frontIsMain = (b: CarBuild): boolean => carOf(b).drive === 'fwd';

/** The sizes offered for an axle: those near its own and those of the site's cars, `now` among them; only what `fits`. */
function sizeOptions(made: string, now: string, fits: (size: string) => boolean = () => true): ChoiceOption[] {
  const near = sizesAround(made).filter(({ size }) => fits(size));
  const sizes: string[] = [];
  const add = (size: string): void => {
    if (![...near.map((n) => n.size), ...sizes].some((s) => sameSize(s, size))) sizes.push(size);
  };
  // The one that stands there keeps the way it was written.
  if (!near.some((n) => n.size === now)) {
    const same = near.findIndex((n) => sameSize(n.size, now));
    if (same >= 0) near[same] = { ...near[same]!, size: now };
    else sizes.push(now);
  }
  for (const { tyre } of CAR_LIST) for (const size of [tyre.size, tyre.sizeRear]) if (size && validSize(size) && fits(size)) add(size);
  return [
    ...near.map(({ size, change }): ChoiceOption => [size, change ? t('{size}, {n} мм', { size, n: (change > 0 ? '+' : '−') + Math.abs(change) }) : t('{size}, заводський', { size }), { group: t('Близькі до заводського') }]),
    ...sizes.sort().map((size): ChoiceOption => [size, size, { group: t('Інші розміри') }]),
  ];
}

/** The other axle's sizes; where gears tie it to the driven one, only those that roll as its tyres do. */
function otherOptions(b: CarBuild): ChoiceOption[] {
  const car = carOf(b);
  const { size, other } = tyres(b);
  const bound = diameterBound(b);
  const made = car.tyre.sizeRear ? (frontIsMain(b) ? car.tyre.sizeRear : car.tyre.size) : drivenTyreSize(car);
  if (!bound) return sizeOptions(made, other);
  const fits = (s: string): boolean => turnAlike(car, size, s, bound);
  const list = sizeOptions(made, other, fits);
  const more = sizesAlike(made, fits).filter((s) => !list.some(([v]) => sameSize(v, s)));
  return [...list, ...more.map((s): ChoiceOption => [s, s, { group: t('Інші розміри') }])];
}
const lubeOf = (b: CarBuild): { sump: SumpKind; oilL: number } => {
  if (b.lubrication) return b.lubrication;
  const d = engineDesignOf(b.engine);
  return { sump: effectiveSump(d), oilL: Math.round(effectiveOilL(d) * 10) / 10 };
};

/** Brakes that somebody's car came with, on this donor's rims: those of the records, and the donor's own options. */
interface BrakeStart {
  id: string;
  name: string;
  design: BrakeDesign;
}
const brakeLists = new Map<string, readonly BrakeStart[]>();
function brakeStarts(donor: CarId): readonly BrakeStart[] {
  let list = brakeLists.get(donor);
  if (!list) {
    list = brakePresets()
      .filter((p) => p.kind === 'factory' && p.id !== donor)
      .map((p) => ({ id: p.id, name: presetName(p), design: p.car === donor ? p.design : onDonor(p.design, donor) }));
    brakeLists.set(donor, list);
  }
  return list;
}
const startOf = ({ donor, brakes }: CarBuild): string | undefined => (brakes ? brakeStarts(donor).find(({ design }) => sameDesign(design, brakes.design))?.id : undefined);

/** The controls of a build; with the visitor's own units (myUnits), each unit's list starts with "Mine". @source vehicle/build-bounds */
export function buildControls(b: CarBuild, my: MyUnits = {}): BuildControl[] {
  const engineName = (d: { name: string }): string => d.name || t('Двигун із конструктора');
  const boxName = (d: { name: string }): string => d.name || t('Коробка з конструктора');
  const bound = diameterBound(b);
  const list: BuildControl[] = [
    {
      kind: 'choice', id: 'donor', group: 'car', label: t('Донор'),
      note: t('Донорами можуть бути {n} з {all} авто: лише для них є кузов, моторний відсік і привід.', { n: DONORS.length, all: CAR_LIST.length }),
      options: () => DONORS.map((c) => [c.id, c.name]),
      get: (x) => x.donor,
      set: (x, v) => editBuild(x, { donor: donorById(v)?.id ?? x.donor }),
    },
    {
      kind: 'choice', id: 'engine', group: 'engine', label: t('Двигун'),
      options: (x) => [
        ...mineOption(!!my.engine, engineName(my.engine ?? { name: '' })),
        ...('design' in x.engine && !hasMine(x, 'engine', my) ? [['design', inBuild(engineName(x.engine.design), my.engine ? engineName(my.engine) : null)] as ChoiceOption] : []),
        ...CATALOGUE_CHOICES.map((c): ChoiceOption => [c.id, c.name]),
      ],
      get: (x) => ('catalogue' in x.engine ? x.engine.catalogue : hasMine(x, 'engine', my) ? MINE : 'design'),
      set: (x, v) => (v === 'design' ? x : v === MINE && my.engine ? take(x, { engine: my.engine }) : isCatalogueEngineId(v) ? editBuild(x, { engine: { catalogue: v } }) : x),
    },
    {
      kind: 'choice', id: 'gearbox', group: 'gearbox', label: t('Коробка'),
      options: (x) => {
        const car = donorById(x.donor)!;
        const fits = my.gearbox?.type === donorGearboxType(car);
        const own = boxName(my.gearbox ?? { name: '' });
        return [
          ...mineOption(!!my.gearbox, fits ? own : t('{name} (не підходить цьому авто)', { name: own }), !fits),
          ['donor', t('Заводська коробка цього авто')],
          ...gearboxChoices(car).filter((id) => id !== car.gearbox).map((id): ChoiceOption => [id, gearboxName(id)]),
          ['ideal', t('Ідеальна коробка')],
          ...(x.gearbox && 'design' in x.gearbox && !hasMine(x, 'gearbox', my) ? [['design', inBuild(boxName(x.gearbox.design), my.gearbox ? own : null)] as ChoiceOption] : []),
        ];
      },
      get: (x) => (x.gearbox === null ? 'donor' : 'catalogue' in x.gearbox ? x.gearbox.catalogue : 'ideal' in x.gearbox ? 'ideal' : hasMine(x, 'gearbox', my) ? MINE : 'design'),
      set: (x, v) => (v === 'design' ? x : v === MINE && my.gearbox ? take(x, { gearbox: my.gearbox }) : editBuild(x, { gearbox: v === 'donor' ? null : v === 'ideal' ? { ideal: { ...IDEAL_DEFAULT } } : { catalogue: v } })),
    },
    {
      kind: 'number', id: 'idealGears', group: 'gearbox', label: t('Кількість передач'), step: 1, applies: isIdeal,
      range: () => ({ ...IDEAL_GEARS }),
      get: (x) => ideal(x).gears,
      set: (x, v) => editBuild(x, { gearbox: { ideal: { ...ideal(x), gears: v } } }),
    },
    {
      kind: 'number', id: 'idealSpread', group: 'gearbox', label: t('Діапазон передач'), step: 0.1, applies: isIdeal,
      range: () => ({ ...IDEAL_SPREAD }),
      get: (x) => ideal(x).spread,
      set: (x, v) => editBuild(x, { gearbox: { ideal: { ...ideal(x), spread: v } } }),
    },
    {
      kind: 'number', id: 'finalDrive', group: 'gearbox', label: t('Головна передача'), step: 0.01, applies: (x) => !isIdeal(x),
      range: () => ({ ...FINAL_DRIVE }),
      get: (x) => x.finalDrive ?? gearboxBase(x).finalDrive,
      set: (x, v) => editBuild(x, { finalDrive: v }),
    },
    {
      kind: 'choice', id: 'differential', group: 'gearbox', label: carOf(b).drive !== 'awd' ? t('Диференціал') : mainInFront(b) ? t('Передній диференціал') : t('Задній диференціал'), only: 'drive',
      options: () => DIFF_CHOICES.map((d): [string, string] => [d, DIFF_NAMES[d]]),
      get: (x) => x.differential ?? ownDiff(x).diff,
      set: (x, v) => editBuild(x, { differential: v as DiffChoice }),
    },
    {
      kind: 'choice', id: 'driveline', group: 'driveline', label: t('Ведучі колеса'), applies: (x) => designable(x.donor),
      options: (x) => {
        // A drive made on another car stays that car's: it is named here, and "Put in the car" starts a build of its car.
        const mine = my.driveline && !isOwnDriveline(my.driveline) ? my.driveline : null;
        const name = mine ? drivelineName({ design: mine }) : '';
        const here = mine?.donor === x.donor;
        return [
          ...mineOption(!!mine, here ? name : t('{name} (зроблено для {car})', { name, car: carById(mine?.donor ?? '')?.name ?? (mine?.donor ?? '') }), !here),
          ['donor', t('Заводський привід цього авто')],
          ...plainDrives(x).map((driven): ChoiceOption => [driven, DRIVEN_NAMES[driven]]),
          ...(x.driveline && drivelineOption(x) === 'design' && !hasMine(x, 'driveline', my) ? [['design', t('Свій: {name}', { name: drivelineName(x.driveline) })] as ChoiceOption] : []),
        ];
      },
      get: (x) => (hasMine(x, 'driveline', my) ? MINE : drivelineOption(x)),
      set: (x, v) => (v === 'design' ? x : v === MINE && my.driveline ? take(x, { driveline: my.driveline }) : editBuild(x, { driveline: v === 'donor' ? null : { design: plainDesign(x.donor, v as Plain) } })),
    },
    {
      kind: 'number', id: 'frontSplit', group: 'driveline', label: t('Частка моменту на передню вісь'), step: 0.01, applies: (x) => designable(x.donor) && hasCentreGears(drivelineDesignOf(x)),
      range: (x) => (simpleSplit(x) === null ? rangeOf(drivelineDesignOf(x), 'centreSplit') : FRONT_SHARE),
      get: (x) => simpleSplit(x) ?? drivelineDesignOf(x).centreSplit,
      // The split alone: the differential the visitor chose here stays.
      set: (x, v) => editBuild(x, { driveline: simpleSplit(x) === null ? { design: resolveDriveline({ ...drivelineDesignOf(x), centreSplit: v }) } : { driven: 'both', frontShare: v }, differential: x.differential }),
    },
    {
      kind: 'choice', id: 'suspension', group: 'suspension', label: t('Підвіска'),
      options: (x) => [
        ...mineOption(!!my.suspension, t('Підвіска з конструктора')),
        ['donor', t('Заводська підвіска цього авто')],
        ...CHASSIS_CATALOGUE.filter((e) => e.id !== x.donor).map((e): ChoiceOption => [e.id, carById(e.id)?.name ?? e.id]),
        ...(x.suspension && 'design' in x.suspension && !hasMine(x, 'suspension', my) ? [['design', inBuild(t('Підвіска з конструктора'), my.suspension ? t('Підвіска з конструктора') : null)] as ChoiceOption] : []),
      ],
      get: (x) => (x.suspension === null ? 'donor' : 'catalogue' in x.suspension ? x.suspension.catalogue : hasMine(x, 'suspension', my) ? MINE : 'design'),
      set: (x, v) => (v === 'design' ? x : v === MINE && my.suspension ? take(x, { suspension: my.suspension }) : editBuild(x, { suspension: v === 'donor' ? null : { catalogue: v } })),
    },
    {
      kind: 'choice', id: 'brakes', group: 'brakes', label: t('Гальма'),
      ...(b.brakes || brakesOf(b.donor) ? {} : { note: t('Даних про заводські гальма цього авто на сайті немає, тож замість них стоять типові для його коліс: це оцінка.') }),
      options: (x) => [
        ...mineOption(!!my.brakes, my.brakes && my.brakes.car !== x.donor ? t('Гальма з конструктора, зроблені для {car}', { car: brakeDonorName(my.brakes.car) }) : t('Гальма з конструктора')),
        ['donor', brakesOf(x.donor) ? t('Заводські гальма цього авто') : t('Типові гальма для цього авто')],
        ...brakeStarts(x.donor).map(({ id, name }): ChoiceOption => [id, name]),
        ...(x.brakes && !hasMine(x, 'brakes', my) && !startOf(x) ? [['design', my.brakes ? t('Інші гальма з конструктора') : t('Гальма з конструктора')] as ChoiceOption] : []),
      ],
      get: (x) => (x.brakes === null ? 'donor' : (startOf(x) ?? (hasMine(x, 'brakes', my) ? MINE : 'design'))),
      set: (x, v) => (v === 'design' ? x : v === MINE && my.brakes ? take(x, { brakes: my.brakes }) : editBuild(x, { brakes: v === 'donor' ? null : { design: brakeStarts(x.donor).find(({ id }) => id === v)!.design } })),
    },
    {
      kind: 'choice', id: 'tyre', group: 'tyres', label: t('Шини'),
      options: () => TYRE_OPTIONS.map(({ id, name, group }): ChoiceOption => [id, name, { group }]),
      get: (x) => tyres(x).id,
      // Each type has a usual pressure of its own.
      set: (x, v) => editTyre(x, { id: v as TyreId, bar: undefined }),
    },
    {
      kind: 'choice', id: 'tyreSize', group: 'tyres', label: !splitSizes(b) ? t('Розмір шин усіх коліс') : frontIsMain(b) ? t('Розмір передніх шин') : t('Розмір задніх шин'),
      // Where gears tie the axles of a car made with a size to each, only what turns as the other axle's does.
      options: (x) => sizeOptions(drivenTyreSize(carOf(x)), tyres(x).size, (s) => !bound || !carOf(x).tyre.sizeRear || turnAlike(carOf(x), s, tyres(x).other, bound)),
      get: (x) => tyres(x).size,
      set: (x, v) => editTyre(x, { size: v }),
    },
    {
      kind: 'choice', id: 'tyreOther', group: 'tyres', label: frontIsMain(b) ? t('Окремо ззаду') : t('Окремо спереду'),
      ...(bound ? { note: DIAMETER_WHY[bound.by]((bound.share * 100).toLocaleString(numberLocale, { maximumFractionDigits: 2 })) } : {}),
      options: otherOptions,
      get: (x) => tyres(x).other,
      set: (x, v) => editTyre(x, { other: v }),
    },
    ...([0, 1] as const).map((axle): NumberControl => ({
      kind: 'number', id: axle === 0 ? 'pressureFront' : 'pressureRear', group: 'tyres', label: axle === 0 ? t('Тиск спереду, бар') : t('Тиск ззаду, бар'), step: PRESSURE_STEP,
      ...(axle === 1 ? { note: t('Звичайний тиск для типу шин і межі повзунків — оцінка.') } : {}),
      range: (x) => pressureRange(tyres(x).id),
      get: (x) => tyres(x).bar[axle],
      set: (x, v) => {
        const { bar } = tyres(x);
        return editTyre(x, { bar: axle === 0 ? [BarGauge(v), bar[1]] : [bar[0], BarGauge(v)] });
      },
    })),
    {
      kind: 'choice', id: 'sump', group: 'engine', label: t('Картер'), applies: isPiston,
      options: () => SUMP_KINDS.map((k): [string, string] => [k, SUMP_NAMES[k]]),
      get: (x) => lubeOf(x).sump,
      set: (x, v) => {
        const own = engineDesignOf(x.engine);
        // Its own sump comes back with its own oil, not with what such a sump usually holds.
        if (v === effectiveSump(own)) return editBuild(x, { lubrication: null });
        const d = { ...own, sump: v as SumpKind, oilL: null };
        return editBuild(x, { lubrication: { sump: v as SumpKind, oilL: effectiveOilL(d) } });
      },
    },
    {
      kind: 'number', id: 'oilL', group: 'engine', label: t('Олива'), step: 0.1, unit: t('л'), applies: isPiston, only: 'oil',
      range: (x) => paramRange({ ...engineDesignOf(x.engine), sump: lubeOf(x).sump, oilL: null }, 'oilL'),
      get: (x) => lubeOf(x).oilL,
      set: (x, v) => editBuild(x, { lubrication: { ...lubeOf(x), oilL: v } }),
    },
  ];
  return list.filter((c) => !c.applies || c.applies(b));
}

const DIFF_NAMES: Record<DiffChoice, string> = {
  open: t('Вільний'),
  plate: t('Дисковий самоблок'),
  helical: t('Гвинтовий самоблок'),
  locked: t('Заблокований'),
};
