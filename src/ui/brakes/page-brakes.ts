// The brakes a page of a type shows (stage B8b): its car's own as a design of the brake designer, with what the visitor
// changed in the panel. Every scene of the page reads the same design, so an experiment goes along when he walks them.
// Pure: the address carries it, and the tests move every control.
//
// In `b` of the address (changes.ts) stand, beside the scenes' own fields: `brakes`, what differs from the page's start;
// `a`, what was remembered to compare with; and `compare`, false while the comparison is put away. A is the car and
// whoever steers it: its brakes, its load, its tyres. The run, the road and the speed are the page's now, so that both
// are put through the same.

import { choicesOf, isNumericKey, paramRange, resolveBrakes } from '../../brake-designer/constraints.ts';
import { controlsFor, type BrakeControl } from '../../brake-designer/controls.ts';
import { factoryBrakes } from '../../brake-designer/defaults.ts';
import { DESIGN_KEYS, ENDS, sameDesign, type AxleKey, type BrakeDesign, type CarKey, type DesignKey } from '../../brake-designer/design.ts';
import { editBrakes } from '../../brake-designer/edit.ts';
import { optionBrakes } from '../../brake-designer/presets.ts';
import type { BrakeSceneId } from '../../data/brakes.ts';
import { BY_WIRE_PEDAL } from '../../data/brake-by-wire.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { PA_PER_BAR } from '../../brakes/units.ts';
import { readChanges, writeB } from './changes.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export type Query = QueryText;
export type BrakesPatch = Partial<BrakeDesign>;

const bases = new Map<string, BrakeDesign>();

/** The page's start: the car's own brakes, and with its anti-lock what a usual unit does on a road that differs from side to side. */
export function pageBase(car: BodyCarId): BrakeDesign {
  let made = bases.get(car);
  if (!made) {
    const own = factoryBrakes(car);
    made = resolveBrakes({ ...own, yawDelay: own.abs, selectLow: own.abs });
    bases.set(car, made);
  }
  return made;
}

/** The page's brakes with these changes, whoever wrote them: a link may ask for what cannot be built. */
export function brakesOn(car: BodyCarId, asked: unknown): BrakeDesign {
  const base = pageBase(car);
  if (typeof asked !== 'object' || asked === null || Array.isArray(asked)) return base;
  // The page is about its type: an axle keeps its kind of brake.
  const out = resolveBrakes({ ...base, ...asked, car, brakeF: base.brakeF, brakeR: base.brakeR });
  return sameDesign(out, base) ? base : out;
}

/** What differs from the page's start. */
export function brakesPatch(d: BrakeDesign): BrakesPatch {
  const base = pageBase(d.car);
  return Object.fromEntries(DESIGN_KEYS.filter((key) => d[key] !== base[key]).map((key) => [key, d[key]]));
}

export const brakesFromQuery = (query: Query, car: BodyCarId): BrakeDesign => brakesOn(car, readChanges(query.b).brakes);

/** `b` with these brakes in it, the scenes' fields kept. */
export function brakesB(d: BrakeDesign, b: string | undefined): string | null {
  const patch = brakesPatch(d);
  return writeB(b, { brakes: Object.keys(patch).length ? patch : undefined });
}

// ---- A, the brakes remembered ----

/** The scenes' fields of `b` that belong to the car or its driver and so are remembered; the rest are the run's. */
export const CAR_FIELDS = ['bootKg', 'ebd', 'runoutMm', 'depositMm', 'steers', 'handRate', 'handDelay', 'espLate'] as const;

/** `b` once the car as the address has it is remembered. */
export function rememberedB(query: Query): string | null {
  const now = readChanges(query.b);
  const kept = Object.fromEntries(['brakes', ...CAR_FIELDS].filter((key) => now[key] !== undefined).map((key) => [key, now[key]]));
  return writeB(query.b, { a: { ...kept, ...(query.t ? { t: query.t } : {}) }, compare: undefined });
}

export const forgottenB = (query: Query): string | null => writeB(query.b, { a: undefined, compare: undefined });
/** Comparing without anything remembered is with the car as made, on its own tyres. */
export const comparedB = (query: Query, on: boolean): string | null => writeB(query.b, { compare: on ? undefined : false, ...(on && !rememberedIn(query).has ? { a: {} } : {}) });

export interface Remembered {
  /** Something is remembered, and it is being compared with. */
  readonly has: boolean;
  readonly compared: boolean;
}

const isA = (a: unknown): a is Record<string, unknown> => typeof a === 'object' && a !== null && !Array.isArray(a);

export function rememberedIn(query: Query): Remembered {
  const { a, compare } = readChanges(query.b);
  return { has: isA(a), compared: isA(a) && compare !== false };
}

/**
 * The address as it would be with A on the page: its car in place of the one there now, the run the same. A scene reads
 * it as it reads its own. Null while nothing is compared.
 */
export function aQuery(query: Query): Query | null {
  if (!rememberedIn(query).compared) return null;
  const { t, ...car } = readChanges(query.b).a as Record<string, unknown>;
  const none = Object.fromEntries(['brakes', 'a', 'compare', ...CAR_FIELDS].map((key) => [key, undefined]));
  const b = writeB(query.b, { ...none, ...Object.fromEntries(Object.entries(car).filter(([key]) => key === 'brakes' || oneOf(CAR_FIELDS, key) !== null)) });
  const { b: _b, t: _t, ...rest } = query;
  return { ...rest, ...(b ? { b } : {}), ...(typeof t === 'string' ? { t } : {}) };
}

/** What 'As made' gives back: the car, the driver's hands and what is broken. The run, the road and A stay. */
const FAULTS = ['boosterFailed', 'broken', 'airCm3'] as const;
export function asMadeQuery(query: Query): { b: string | null; t: null } {
  return { b: writeB(query.b, Object.fromEntries(['brakes', ...CAR_FIELDS, ...FAULTS].map((key) => [key, undefined]))), t: null };
}
export const isAsMade = (query: Query): boolean => {
  const now = readChanges(query.b);
  return !query.t && ['brakes', ...CAR_FIELDS, ...FAULTS].every((key) => now[key] === undefined);
};

// ---- What the panel offers ----

/** A control as the panel names it: of the car, of one axle, or of both when the name is an axle's alone. */
type Field = CarKey | AxleKey | DesignKey;

/**
 * What of the brakes moves something a scene shows, in the panel's order (tests/brake-panel.test.ts holds each to it). What a
 * scene does not list says little or nothing there: the cold algebra of the balance does not care how thick a disc is.
 */
export const SCENE_FIELDS: Readonly<Record<BrakeSceneId, readonly Field[]>> = {
  balance: ['outerMm', 'pistons', 'boreMm', 'pad', 'shoes', 'lining', 'drumMm', 'cylinderMm', 'limiter', 'limiterBar'],
  press: ['outerMm', 'calliper', 'pistons', 'boreMm', 'pad', 'shoes', 'lining', 'drumMm', 'cylinderMm', 'pedalRatio', 'booster', 'boosterGain', 'barPerN', 'maxBar', 'simulatorNmm', 'masterMm', 'circuits', 'limiter', 'limiterBar'],
  heat: ['outerMm', 'thicknessMm', 'vanes', 'face', 'material', 'pad', 'shoes', 'drumMm', 'lining', 'fluid', 'waterPct', 'ducts'],
  abs: ['boreMm', 'pad', 'abs'],
  'mu-split': ['abs', 'yawDelay', 'selectLow'],
  servo: ['shoesR', 'drumMmR', 'pivotMmR', 'cylinderMmR'],
  regen: ['outerMm', 'thicknessMm', 'material', 'booster'],
  esp: ['abs', 'esp'],
};

const keysOf = (field: Field): readonly string[] => [field, ...ENDS.map((end) => `${field}${end}`)];

/** The controls of a scene on these brakes: those of its brakes' own kind that act there. */
export function sceneControls(scene: BrakeSceneId, d: BrakeDesign): BrakeControl[] {
  const has = new Map(controlsFor(d).map((c) => [c.key as string, c]));
  const listed = SCENE_FIELDS[scene].flatMap(keysOf).flatMap((key) => has.get(key) ?? []);
  // The boosters that only some cars have, and one that nothing can be chosen of, are no choice.
  return listed.filter((c) => (isNumericKey(c.key) ? spanOf(d, c.key) > 0 : c.kind === 'toggle' || choicesOf(d, c.key).length > 1));
}
const spanOf = (d: BrakeDesign, key: Parameters<typeof paramRange>[1]): number => {
  const { min, max } = paramRange(d, key);
  return max - min;
};

/** Changed fields that the scene shown has no row for, each with a scene of the page that does. */
export function elsewhere(d: BrakeDesign, scene: BrakeSceneId, scenes: readonly BrakeSceneId[]): ReadonlyArray<{ key: DesignKey; scene: BrakeSceneId }> {
  const here = new Set(SCENE_FIELDS[scene].flatMap(keysOf));
  return (Object.keys(brakesPatch(d)) as DesignKey[]).flatMap((key) => {
    if (here.has(key)) return [];
    const at = scenes.find((s) => SCENE_FIELDS[s].flatMap(keysOf).includes(key));
    return at ? [{ key, scene: at }] : [];
  });
}

/** A move of a control, with what goes with it on a page. */
export function editOnPage(d: BrakeDesign, key: DesignKey, value: BrakeDesign[DesignKey]): BrakeDesign {
  const patch: { -readonly [K in keyof BrakeDesign]?: unknown } = { [key]: value };
  // The wheel cylinder stays where it is, so the shoe on a nearer pivot is a longer one.
  if (key === 'pivotMmR') patch.armMmR = d.armMmR - d.pivotMmR + (value as number);
  // The unit comes back with what it did besides.
  if (key === 'abs' && value) Object.assign(patch, { yawDelay: true, selectLow: true });
  if (key === 'booster' && value === 'by-wire') Object.assign(patch, BY_WIRE);
  return editBrakes(d, patch as BrakesPatch);
}

/** The pedal that the page of the motors tells of (src/data/brake-by-wire.ts), as the fields of a design. */
const BY_WIRE: BrakesPatch = {
  barPerN: BY_WIRE_PEDAL.paPerN / PA_PER_BAR, maxBar: BY_WIRE_PEDAL.maxPa / PA_PER_BAR, simulatorNmm: BY_WIRE_PEDAL.simulatorNPerM / 1000,
};

// ---- The options a car came with ----

export interface PageOption {
  /** BrakeOption.id; null for the brakes the site's car wears; BY_WIRE_OPTION for the pedal of other cars with motors. */
  readonly id: string | null;
  readonly patch: BrakesPatch;
}
export const BY_WIRE_OPTION = 'by-wire';

const pick = (d: BrakeDesign, keys: readonly DesignKey[]): BrakesPatch => Object.fromEntries(keys.map((key) => [key, d[key]]));

/** Sets of brakes to change over to at one tap; empty where the car came with one. A tap leaves what the visitor did to the rest. */
export function pageOptions(car: BodyCarId): readonly PageOption[] {
  const own = pageBase(car);
  if (own.regen) {
    const wire = editOnPage(own, 'booster', 'by-wire');
    const keys = DESIGN_KEYS.filter((key) => wire[key] !== own[key]);
    return [{ id: null, patch: pick(own, keys) }, { id: BY_WIRE_OPTION, patch: pick(wire, keys) }];
  }
  const made = (brakesOf(car)?.options ?? []).map(({ id }) => ({ id, d: optionBrakes(car, id) }));
  if (made.length === 0) return [];
  // Every field in which any two of the sets differ, but for the unit's help on a split road, which no set of brakes is about.
  const keys = DESIGN_KEYS.filter((key) => key !== 'yawDelay' && key !== 'selectLow' && made.some(({ d }) => d[key] !== own[key]));
  return [{ id: null, patch: pick(own, keys) }, ...made.map(({ id, d }) => ({ id, patch: pick(d, keys) }))];
}

export const withOption = (d: BrakeDesign, { patch }: PageOption): BrakeDesign => brakesOn(d.car, { ...d, ...patch });

/** The option worn, to the last field; undefined once one of its fields has been changed. */
export const optionOf = (d: BrakeDesign): PageOption | undefined => pageOptions(d.car).find(({ patch }) => (Object.keys(patch) as DesignKey[]).every((key) => d[key] === patch[key]));
