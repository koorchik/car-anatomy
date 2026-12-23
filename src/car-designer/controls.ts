// Every control of the car builder, for the "what this changes" checks now and the page's panel later (stage C5): what
// it changes, its options or range, and when it applies. A control that moves none of the quasi-static figures says
// what it moves instead (`only`), or tests/car-build "no control is dead" fails:
// - 'drive': the differential, which only the drive (stage C6a) feels;
// - 'oil': the oil on the lap, which the page works out after a pause (oilAndWear).
//
// Every change goes through editBuild, which knows what a change takes with it.

import { CAR_LIST } from '../data/cars.ts';
import { gearboxById } from '../data/gearboxes.ts';
import { TYRE_NAMES } from '../data/vehicle-names.ts';
import { paramRange } from '../designer/constraints.ts';
import { effectiveOilL, effectiveSump, SUMP_NAMES } from '../designer/lubrication.ts';
import { CATALOGUE_CHOICES } from '../designer/presets.ts';
import { SUMP_KINDS, type SumpKind } from '../engine/systems-spec.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import { DIFF_CHOICES, type DiffChoice, type GearboxDesign } from '../gearbox-designer/design.ts';
import { t } from '../i18n/t.ts';
import { CHASSIS_CATALOGUE } from '../suspension-designer/catalogue.ts';
import { CARS } from '../data/cars.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { DESIGNER_TYRE_IDS, type TyreId } from '../vehicle/vehicle.ts';
import { designDiff } from '../gearbox-designer/vehicle.ts';
import { DEFAULT_GEARBOX_DESIGN } from '../gearbox-designer/design.ts';
import { mainAxle } from '../gearbox-designer/line-car.ts';
import { designFromRecord } from '../gearbox-designer/presets.ts';
import { donorById, DONORS, FINAL_DRIVE, FRONT_SHARE, IDEAL_DEFAULT, IDEAL_GEARS, IDEAL_SPREAD, type CarBuild } from './build.ts';
import { rangeOf, resolveDriveline } from '../drive-layout/designer/constraints.ts';
import { hasCentreGears } from '../drive-layout/designer/design.ts';
import { axleBringsDiff, buildDriveline, designable, drivelineDesignOf, onAxles, plainDesign } from './driveline.ts';
import { drivelineName } from './driveline-words.ts';
import { drivenTyreSize, engineDesignOf, gearboxChoices, resolveBuild } from './resolve.ts';
import { patchBuild } from './store.ts';

export type ControlGroup = 'car' | 'engine' | 'gearbox' | 'driveline' | 'suspension' | 'tyres';

export const CONTROL_GROUPS: ReadonlyArray<{ id: ControlGroup; label: string }> = [
  { id: 'car', label: t('Авто-донор') },
  { id: 'engine', label: t('Двигун') },
  { id: 'gearbox', label: t('Коробка передач') },
  { id: 'driveline', label: t('Привід') },
  { id: 'suspension', label: t('Підвіска') },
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

export interface ChoiceControl extends ControlBase {
  kind: 'choice';
  options: (b: CarBuild) => Array<[string, string]>;
  get: (b: CarBuild) => string;
  set: (b: CarBuild, value: string) => CarBuild;
}

export interface NumberControl extends ControlBase {
  kind: 'number';
  range: (b: CarBuild) => { min: number; max: number };
  step: number;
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
  return resolveBuild(patchBuild(b, patch));
}

const designs = new Map<string, GearboxDesign>();
/** The gearbox design a build starts from, before it is put in the build's car (evaluate.ts does that). */
export function gearboxBase(b: CarBuild): GearboxDesign {
  const g = b.gearbox;
  if (g && 'design' in g) return g.design;
  const id = g && 'catalogue' in g ? g.catalogue : g === null ? donorById(b.donor)!.gearbox : null;
  if (!id) return DEFAULT_GEARBOX_DESIGN;
  let d = designs.get(id);
  if (!d) {
    d = designFromRecord(gearboxById(id)!);
    designs.set(id, d);
  }
  return d;
}

/** The donor on the axles the build drives. */
const carOf = (b: CarBuild): CarRecord => onAxles(donorById(b.donor)!, b.driveline);
/** The build's driveline where the differential sits in an axle of its own and not in the gearbox (evaluate.ts). */
const lineOf = (b: CarBuild): Driveline | null => buildDriveline(donorById(b.donor)!, b.driveline, carOf(b));

/** The differential the build drives with, by the designer's names. */
function diffOf(b: CarBuild): DiffChoice {
  if (b.differential) return b.differential;
  const line = axleBringsDiff(b) ? lineOf(b) : null;
  const device = line && line[mainAxle(line)]!.device;
  return device && device.kind !== 'twin-clutch' && device.kind !== 'superposition' ? designDiff(device).diff : gearboxBase(b).diff;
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

const isIdeal = (b: CarBuild): boolean => !!b.gearbox && 'ideal' in b.gearbox;
const isPiston = (b: CarBuild): boolean => engineDesignOf(b.engine).layout !== 'rotary';
const ideal = (b: CarBuild) => (b.gearbox && 'ideal' in b.gearbox ? b.gearbox.ideal : IDEAL_DEFAULT);

function gearboxName(id: string): string {
  const g = gearboxById(id)!;
  const car = g.car ? CARS[g.car] : undefined;
  return car ? `${g.name} · ${car.name}` : g.name;
}

/** Driven-axle sizes of the site's cars, and the build's own. */
function sizeOptions(b: CarBuild): Array<[string, string]> {
  const sizes = new Set<string>([drivenTyreSize(carOf(b)), ...(b.tyre ? [b.tyre.size] : [])]);
  for (const car of CAR_LIST) {
    sizes.add(car.tyre.size);
    if (car.tyre.sizeRear) sizes.add(car.tyre.sizeRear);
  }
  return [...sizes].sort().map((s) => [s, s]);
}

const tyreOf = (b: CarBuild): { id: TyreId; size: string } => b.tyre ?? { id: donorById(b.donor)!.tyre.id, size: drivenTyreSize(carOf(b)) };
const lubeOf = (b: CarBuild): { sump: SumpKind; oilL: number } => {
  if (b.lubrication) return b.lubrication;
  const d = engineDesignOf(b.engine);
  return { sump: effectiveSump(d), oilL: Math.round(effectiveOilL(d) * 10) / 10 };
};

export function buildControls(b: CarBuild): BuildControl[] {
  const list: BuildControl[] = [
    {
      kind: 'choice', id: 'donor', group: 'car', label: t('Донор'),
      note: t('Донорів {n} з {all}: лише для них є кузов, відсік і привід.', { n: DONORS.length, all: CAR_LIST.length }),
      options: () => DONORS.map((c) => [c.id, c.name]),
      get: (x) => x.donor,
      set: (x, v) => editBuild(x, { donor: v }),
    },
    {
      kind: 'choice', id: 'engine', group: 'engine', label: t('Двигун'),
      options: (x) => [...('design' in x.engine ? [['design', x.engine.design.name || t('Двигун із конструктора')] as [string, string]] : []), ...CATALOGUE_CHOICES.map((c): [string, string] => [c.id, c.name])],
      get: (x) => ('catalogue' in x.engine ? x.engine.catalogue : 'design'),
      set: (x, v) => (v === 'design' ? x : editBuild(x, { engine: { catalogue: v } })),
    },
    {
      kind: 'choice', id: 'gearbox', group: 'gearbox', label: t('Коробка'),
      options: (x) => {
        const car = donorById(x.donor)!;
        return [
          ['donor', t('Власна коробка авто')],
          ...gearboxChoices(car).filter((id) => id !== car.gearbox).map((id): [string, string] => [id, gearboxName(id)]),
          ['ideal', t('Ідеальна коробка')],
          ...(x.gearbox && 'design' in x.gearbox ? [['design', x.gearbox.design.name || t('Коробка з конструктора')] as [string, string]] : []),
        ];
      },
      get: (x) => (x.gearbox === null ? 'donor' : 'catalogue' in x.gearbox ? x.gearbox.catalogue : 'ideal' in x.gearbox ? 'ideal' : 'design'),
      set: (x, v) => (v === 'design' ? x : editBuild(x, { gearbox: v === 'donor' ? null : v === 'ideal' ? { ideal: { ...IDEAL_DEFAULT } } : { catalogue: v } })),
    },
    {
      kind: 'number', id: 'idealGears', group: 'gearbox', label: t('Число передач'), step: 1, applies: isIdeal,
      range: () => ({ ...IDEAL_GEARS }),
      get: (x) => ideal(x).gears,
      set: (x, v) => editBuild(x, { gearbox: { ideal: { ...ideal(x), gears: v } } }),
    },
    {
      kind: 'number', id: 'idealSpread', group: 'gearbox', label: t('Розкид передач'), step: 0.1, applies: isIdeal,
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
      get: diffOf,
      set: (x, v) => editBuild(x, { differential: v as DiffChoice }),
    },
    {
      kind: 'choice', id: 'driveline', group: 'driveline', label: t('Ведучі колеса'), applies: (x) => designable(x.donor),
      options: (x) => [
        ['donor', t('Власний привід авто')],
        ...plainDrives(x).map((driven): [string, string] => [driven, DRIVEN_NAMES[driven]]),
        ...(x.driveline && drivelineOption(x) === 'design' ? [['design', t('Свій: {name}', { name: drivelineName(x.driveline) })] as [string, string]] : []),
      ],
      get: drivelineOption,
      set: (x, v) => (v === 'design' ? x : editBuild(x, { driveline: v === 'donor' ? null : { design: plainDesign(x.donor, v as Plain) } })),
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
        ['donor', t('Власна підвіска авто')],
        ...CHASSIS_CATALOGUE.filter((e) => e.id !== x.donor).map((e): [string, string] => [e.id, CARS[e.id]?.name ?? e.id]),
        ...(x.suspension && 'design' in x.suspension ? [['design', t('Підвіска з конструктора')] as [string, string]] : []),
      ],
      get: (x) => (x.suspension === null ? 'donor' : 'catalogue' in x.suspension ? x.suspension.catalogue : 'design'),
      set: (x, v) => (v === 'design' ? x : editBuild(x, { suspension: v === 'donor' ? null : { catalogue: v } })),
    },
    {
      kind: 'choice', id: 'tyre', group: 'tyres', label: t('Шини'),
      options: () => DESIGNER_TYRE_IDS.map((id): [string, string] => [id, TYRE_NAMES[id]]),
      get: (x) => tyreOf(x).id,
      set: (x, v) => editBuild(x, { tyre: { ...tyreOf(x), id: v as TyreId } }),
    },
    {
      kind: 'choice', id: 'tyreSize', group: 'tyres', label: carOf(b).drive !== 'awd' ? t('Розмір шин ведучої осі') : carOf(b).tyre.sizeRear ? t('Розмір задніх шин') : t('Розмір шин усіх коліс'),
      options: sizeOptions,
      get: (x) => tyreOf(x).size,
      set: (x, v) => editBuild(x, { tyre: { ...tyreOf(x), size: v } }),
    },
    {
      kind: 'choice', id: 'sump', group: 'engine', label: t('Картер'), applies: isPiston,
      options: () => SUMP_KINDS.map((k): [string, string] => [k, SUMP_NAMES[k]]),
      get: (x) => lubeOf(x).sump,
      set: (x, v) => {
        const d = { ...engineDesignOf(x.engine), sump: v as SumpKind, oilL: null };
        return editBuild(x, { lubrication: { sump: v as SumpKind, oilL: effectiveOilL(d) } });
      },
    },
    {
      kind: 'number', id: 'oilL', group: 'engine', label: t('Олива'), step: 0.1, applies: isPiston, only: 'oil',
      range: (x) => paramRange({ ...engineDesignOf(x.engine), sump: lubeOf(x).sump, oilL: null }, 'oilL'),
      get: (x) => lubeOf(x).oilL,
      set: (x, v) => editBuild(x, { lubrication: { ...lubeOf(x), oilL: v } }),
    },
  ];
  return list.filter((c) => !c.applies || c.applies(b));
}

const DIFF_NAMES: Record<DiffChoice, string> = {
  open: t('Вільний'),
  plate: t('Пакетний самоблок'),
  helical: t('Гвинтовий самоблок'),
  locked: t('Заблокований'),
};
