// Which values a parameter may take, given the others, and resolveBrakes, which moves a design inside those limits. They are
// the limits of geometry: the disc and the drum inside the rim, the ring and the pad inside the disc, the pistons
// behind the pad, the vanes between the cheeks, the parking shoes in the hat. Poor engineering is allowed and explained
// (diagnostics.ts); whatever comes out of here passes specProblems of the core.
//
// resolveBrakes is pure and idempotent, and it takes anything: a design from someone else's link may carry unknown
// keys, wrong types, numbers out of range or a prototype. Every field is read from the input's own properties and
// checked for its type, else it is the donor's own; the numbers are then clamped in an order in which each limit reads
// only what stands before it, so a second pass changes nothing.
//
// A limit names its reason with a code, and so does every move (resolveNoted), for the page to word. No t().

import { oneOf } from '../shared/parse.ts';
import {
  AXLE_KEYS, BOOSTER_CIRCUITS, BOOSTERS, BRAKE_KINDS, CALLIPERS, CIRCUITS, DESIGN_KEYS, ENDS, FACES, FLUIDS, HATS, LININGS, MATERIALS, PADS, PARKINGS, PULLS, SHOE_LAYOUTS,
  axleKeyOf, axleOf, PARK_KEYS, parkingShoes, type AxleEnd, type AxleKey, type AxleParams, type BrakeDesign, type CarKey, type CarParams, type DesignKey, type ShoeParams,
} from './design.ts';
import { DEFAULT_DONOR, discRoomMm, drumRoomMm, factoryBrakes, hasMotors, isDonor, rimMm } from './defaults.ts';
import type { BodyCarId } from '../data/ids.ts';

/** Why a limit sits where it does, or a choice had to give way, when something else sets it. */
export type LimitReason =
  /** The disc with its calliper, or the drum, inside the rim. */
  | 'rim'
  /** A rubbing face wide enough for a pad, and the pad on it. */
  | 'ring'
  /** The pistons behind the pad. */
  | 'pad'
  /** Room for the air between the cheeks of a vented disc. */
  | 'channel'
  /** A solid disc is all cheek. */
  | 'solid'
  /** A floating calliper has one or two pistons. */
  | 'floating'
  /** The lining on its shoe, the pivot and the cylinder inside the drum. */
  | 'drum'
  /** The parking shoes inside the hat of the rear disc. */
  | 'hat'
  /** Drums at the rear have the cable on their own shoes; discs have shoes in the hat, or the motor on the calliper. */
  | 'rear-brake'
  /** The most a hand is counted to pull with. */
  | 'hand'
  /** A carbon-ceramic ring is bolted to a hat of metal. */
  | 'ceramic'
  /** The unit works through the anti-lock's valves. */
  | 'abs'
  /** Only a car with motors brakes with them. */
  | 'motors';

export interface Range {
  readonly min: number;
  readonly max: number;
  readonly minWhy?: LimitReason;
  readonly maxWhy?: LimitReason;
}

type Numeric<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];
type ShoeSize = Numeric<ShoeParams>;
export type AxleNumericKey = Numeric<AxleParams>;
export type CarNumericKey = Exclude<Numeric<CarParams>, 'boosterCircuit'>;
export type NumericKey = CarNumericKey | `${AxleNumericKey}${AxleEnd}`;

const fixed = (min: number, max: number): Range => ({ min, max });

/** The narrowest rubbing face, mm, and how far from its edges the pads may act, as a share of its width. */
const RING_MIN_MM = 25;
const RADIUS_INSIDE = 0.3;
/** The share of the ring that one pad covers at most: past it the calliper would run round the hub. */
const PAD_OF_RING = 0.3;
/** The pistons' share of the pad's plate, and how far a piston may reach over the pad's height. */
const PISTONS_OF_PAD = 0.9;
const BORE_OF_RING = 1.15;
/** The narrowest channel between the cheeks, mm, the thinnest cheek, and the fewest vanes that hold a disc together. */
const CHANNEL_MIN_MM = 4;
const CHEEK_MIN_MM = 3;
export const VANES_MIN = 12;
/** Room for the parking shoes: between their drum and the ring, mm, and the smallest drum the core takes. */
const HAT_WALL_MM = 5;
const SHOES_MIN_MM = 60;

/** The area of a ring, cm². */
const ringCm2 = (a: Pick<AxleParams, 'outerMm' | 'innerMm'>): number => (Math.PI * (a.outerMm ** 2 - a.innerMm ** 2)) / 400;
const ringMm = (a: Pick<AxleParams, 'outerMm' | 'innerMm'>): number => (a.outerMm - a.innerMm) / 2;

/** Limits of a pair of shoes, whose drum may be no larger than `drum` lets it. */
function shoeRange(key: ShoeSize, s: ShoeParams, drum: Range): Range {
  switch (key) {
    case 'drumMm':
      return drum;
    case 'widthMm':
      return fixed(15, 100);
    case 'arcFromDeg':
      return fixed(0, 90);
    case 'arcToDeg':
      return { min: s.arcFromDeg + 20, max: 180, minWhy: 'drum' };
    case 'pivotMm':
      return { min: 0.3 * s.drumMm, max: 0.95 * s.drumMm, minWhy: 'drum', maxWhy: 'drum' };
    case 'armMm':
      return { min: 1.1 * s.pivotMm, max: s.pivotMm + 0.98 * s.drumMm, minWhy: 'drum', maxWhy: 'drum' };
  }
}

/** Limits of one parameter of an axle, given the others of it. */
function axleRange(car: BodyCarId, end: AxleEnd, key: AxleNumericKey, a: AxleParams): Range {
  if (isShoeSize(key)) {
    const room = drumRoomMm(rimMm(car, end));
    return shoeRange(key, a, { min: 60, max: Math.min(200, room), maxWhy: room < 200 ? 'rim' : undefined });
  }
  switch (key) {
    case 'outerMm': {
      const room = discRoomMm(rimMm(car, end));
      return { min: 180, max: Math.min(450, Math.max(180, room)), maxWhy: room < 450 ? 'rim' : undefined };
    }
    case 'innerMm':
      return { min: 80, max: Math.min(350, a.outerMm - 2 * RING_MIN_MM), maxWhy: 'ring' };
    case 'vanes':
      return fixed(0, 120);
    case 'thicknessMm':
      return a.vanes > 0 ? { min: 2 * CHEEK_MIN_MM + CHANNEL_MIN_MM, max: 45, minWhy: 'channel' } : { min: 6, max: 40, maxWhy: 'solid' };
    case 'cheekMm':
      return a.vanes > 0 ? { min: CHEEK_MIN_MM, max: Math.min(20, (a.thicknessMm - CHANNEL_MIN_MM) / 2), maxWhy: 'channel' } : fixed(CHEEK_MIN_MM, 20);
    case 'padCm2':
      return { min: 15, max: PAD_OF_RING * ringCm2(a), maxWhy: 'ring' };
    case 'radiusMm':
      return { min: a.innerMm / 2 + RADIUS_INSIDE * ringMm(a), max: a.outerMm / 2 - RADIUS_INSIDE * ringMm(a), minWhy: 'ring', maxWhy: 'ring' };
    case 'pistons':
      return a.calliper === 'floating' ? { min: 1, max: 2, maxWhy: 'floating' } : fixed(1, 4);
    case 'boreMm': {
      const byPad = 10 * Math.sqrt((4 * PISTONS_OF_PAD * a.padCm2) / (Math.PI * a.pistons));
      return { min: 20, max: Math.min(80, byPad, BORE_OF_RING * ringMm(a)), maxWhy: 'pad' };
    }
    case 'cylinderMm':
      return fixed(12, 35);
  }
}

/** Each limit reads only what stands before it. */
const AXLE_ORDER = [
  'outerMm', 'innerMm', 'vanes', 'thicknessMm', 'cheekMm', 'padCm2', 'radiusMm', 'pistons', 'boreMm', 'drumMm', 'widthMm', 'arcFromDeg', 'arcToDeg', 'pivotMm', 'armMm',
  'cylinderMm',
] as const satisfies readonly AxleNumericKey[];
const SHOE_ORDER = ['drumMm', 'widthMm', 'arcFromDeg', 'arcToDeg', 'pivotMm', 'armMm'] as const satisfies readonly ShoeSize[];
const isShoeSize = (key: AxleNumericKey): key is ShoeSize => (SHOE_ORDER as readonly string[]).includes(key);
/** Whole numbers. */
const COUNTS: readonly AxleKey[] = ['vanes', 'pistons'];

/** Whether the hat of the rear discs has room for shoes. */
export const hatHasRoom = (d: Pick<BrakeDesign, 'innerMmR'>): boolean => d.innerMmR / 2 - HAT_WALL_MM >= SHOES_MIN_MM;

const PARK_NUMERIC = new Map<string, ShoeSize>(SHOE_ORDER.map((key) => [PARK_KEYS[key], key]));

function carRange(d: BrakeDesign, key: CarNumericKey): Range {
  const shoe = PARK_NUMERIC.get(key);
  if (shoe) {
    const inHat = d.brakeR === 'disc' && hatHasRoom(d);
    return shoeRange(shoe, parkingShoes(d), { min: SHOES_MIN_MM, max: inHat ? Math.min(200, d.innerMmR / 2 - HAT_WALL_MM) : 200, maxWhy: inHat ? 'hat' : undefined });
  }
  if (key === 'pullN') return d.pullBy === 'hand' ? { min: 0, max: 400, maxWhy: 'hand' } : fixed(0, 5000);
  return CAR_RANGES[key as keyof typeof CAR_RANGES];
}

/** Those that nothing else of the design moves: the bounds of road cars, as specProblems has them. */
const CAR_RANGES = {
  boosterGain: fixed(1, 12),
  kneeN: fixed(0, 3000),
  kneeBar: fixed(0, 100),
  assistN: fixed(0, 10_000),
  barPerN: fixed(0.05, 2),
  maxBar: fixed(50, 250),
  simulatorNmm: fixed(0.5, 50),
  masterMm: fixed(14, 35),
  strokeMm: fixed(8, 30),
  pedalRatio: fixed(2, 8),
  limiterBar: fixed(0, 200),
  limiterSlope: fixed(0, 1),
  pullRatio: fixed(0.2, 40),
  clampN: fixed(1000, 40_000),
  waterPct: fixed(0, 10),
} as const satisfies Partial<Record<CarNumericKey, Range>>;

const CAR_ORDER = [...SHOE_ORDER.map((key) => PARK_KEYS[key]), 'pullN', ...(Object.keys(CAR_RANGES) as (keyof typeof CAR_RANGES)[])] as const satisfies readonly CarNumericKey[];

/** Limits of one numeric parameter of a design, given the rest of it. */
export function paramRange(d: BrakeDesign, key: NumericKey): Range {
  const axle = axleKeyOf(key);
  return axle ? axleRange(d.car, axle[1], axle[0] as AxleNumericKey, axleOf(d, axle[1])) : carRange(d, key as CarNumericKey);
}

/** The values of each parameter that is a choice. What another parameter forbids of them is in choicesOf. */
const AXLE_CHOICES = {
  brake: BRAKE_KINDS, face: FACES, material: MATERIALS, hat: HATS, calliper: CALLIPERS, pad: PADS, shoes: SHOE_LAYOUTS, lining: LININGS,
} as const satisfies Partial<Record<AxleKey, readonly string[]>>;
const CAR_CHOICES = {
  circuits: CIRCUITS, booster: BOOSTERS, boosterCircuit: BOOSTER_CIRCUITS, parking: PARKINGS, parkShoes: SHOE_LAYOUTS, parkLining: LININGS, pullBy: PULLS, fluid: FLUIDS,
} as const satisfies Partial<Record<CarKey, readonly (string | number)[]>>;

/** The parking brakes that a design's rear axle takes. */
const parkingsOf = (d: Pick<BrakeDesign, 'brakeR' | 'innerMmR'>): readonly CarParams['parking'][] => {
  if (d.brakeR === 'drum') return ['cable-drum'];
  return hatHasRoom(d) ? ['drum-in-disc', 'calliper'] : ['calliper'];
};

/** The values a choice may take on this design; empty for a parameter that is none. */
export function choicesOf(d: BrakeDesign, key: DesignKey): readonly (string | number)[] {
  const axle = axleKeyOf(key);
  if (axle) {
    const [name, end] = axle;
    if (name === 'hat' && axleOf(d, end).material === 'carbon-ceramic') return ['two-piece'];
    return name in AXLE_CHOICES ? AXLE_CHOICES[name as keyof typeof AXLE_CHOICES] : [];
  }
  if (key === 'parking') return parkingsOf(d);
  return key in CAR_CHOICES ? CAR_CHOICES[key as keyof typeof CAR_CHOICES] : [];
}

const clamp = (v: number, r: Range): number => Math.min(r.max, Math.max(r.min, v));

/** A field of the input, read only from its own properties. */
const own = (input: object, key: string): unknown => (Object.hasOwn(input, key) ? (input as Record<string, unknown>)[key] : undefined);

/** A value of the kind that `like` is, or `like`. */
function typed(key: DesignKey, raw: unknown, like: unknown): unknown {
  if (typeof like === 'boolean') return typeof raw === 'boolean' ? raw : like;
  if (key === 'boosterCircuit') return raw === 0 || raw === 1 ? raw : like;
  if (typeof like === 'number') return typeof raw === 'number' && Number.isFinite(raw) ? raw : like;
  const axle = axleKeyOf(key);
  const list: readonly string[] = axle ? AXLE_CHOICES[axle[0] as keyof typeof AXLE_CHOICES] : (CAR_CHOICES[key as keyof typeof CAR_CHOICES] as readonly string[]);
  return oneOf(list, raw) ?? like;
}

/** One value that could not stand, and what stood in its way. */
export interface ResolveNote {
  readonly key: DesignKey;
  readonly from: unknown;
  readonly to: unknown;
  readonly why: LimitReason | null;
}

export interface Resolved {
  readonly design: BrakeDesign;
  readonly notes: readonly ResolveNote[];
}

/** Brakes that can be built, from anything, with what had to give way. The design is frozen. */
export function resolveNoted(input: unknown): Resolved {
  const src = typeof input === 'object' && input !== null ? input : {};
  const asked = own(src, 'car');
  const car = isDonor(asked) ? asked : DEFAULT_DONOR;
  const made = factoryBrakes(car);
  const d = Object.fromEntries(DESIGN_KEYS.map((key) => [key, key === 'car' ? car : typed(key, own(src, key), made[key])])) as unknown as Record<DesignKey, unknown>;
  const design = d as unknown as BrakeDesign;
  const notes: ResolveNote[] = [];
  const set = (key: DesignKey, to: unknown, why: LimitReason | null): void => {
    if (d[key] === to) return;
    notes.push({ key, from: d[key], to, why });
    d[key] = to;
  };
  const inside = (key: NumericKey, r: Range): void => {
    const v = d[key] as number;
    set(key, clamp(v, r), (v < r.min ? r.minWhy : r.maxWhy) ?? null);
  };

  for (const end of ENDS) {
    for (const key of AXLE_ORDER) {
      const at = `${key}${end}` as const;
      if (COUNTS.includes(key)) set(at, Math.round(d[at] as number), null);
      inside(at, axleRange(car, end, key, axleOf(design, end)));
      // Two vanes hold nothing apart: such a disc is a solid one.
      if (key === 'vanes' && (d[at] as number) < VANES_MIN) set(at, (d[at] as number) < VANES_MIN / 2 ? 0 : VANES_MIN, null);
    }
    if (d[`material${end}`] === 'carbon-ceramic') set(`hat${end}`, 'two-piece', 'ceramic');
  }
  const parkings = parkingsOf(design);
  if (!parkings.includes(design.parking)) set('parking', parkings[0], design.brakeR === 'disc' && design.parking === 'drum-in-disc' ? 'hat' : 'rear-brake');
  for (const key of CAR_ORDER) inside(key, carRange(design, key));
  if (!design.abs) for (const key of ['yawDelay', 'selectLow', 'esp'] as const) set(key, false, 'abs');
  if (!hasMotors(car)) set('regen', false, 'motors');
  return { design: Object.freeze(d) as unknown as BrakeDesign, notes };
}

/** Brakes that can be built, from anything. */
export const resolveBrakes = (input: unknown): BrakeDesign => resolveNoted(input).design;

/** Every key of an axle has a type here or a range above; tests/brake-designer.test.ts walks them. */
export const isNumericKey = (key: DesignKey): key is NumericKey => {
  const axle = axleKeyOf(key);
  return axle ? AXLE_KEYS.includes(axle[0]) && (AXLE_ORDER as readonly string[]).includes(axle[0]) : (CAR_ORDER as readonly string[]).includes(key);
};
