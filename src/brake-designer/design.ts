// The brake designer's design: a flat object of the visitor's choices (docs/superpowers/plans/2026-12-23-brakes.md, the
// brake designer). The chain is BrakeDesign → resolveBrakes (constraints.ts) → brakesToSpec (to-spec.ts) → BrakeSpec, and
// the records of real cars are designs too (designFromSpec there), so what a panel changes and what a page shows go one
// way.
//
// Keys are flat. What belongs to one axle is written once as AxleParams and appears twice, with the suffix `F` for the
// front axle and `R` for the rear one (`outerMmF`, `brakeR`), as in the suspension designer. Millimetres, square
// centimetres and bars, as a panel shows them; to-spec.ts turns them into the SI of src/brakes/. A parameter that the
// chosen brake does not read (the shoes of an axle with discs) keeps its value, so switching back restores it.
//
// The tyres and the road are not the brakes': whoever evaluates a design says which (donor.ts). No text here, no t().

import type {
  BrakeFluid, BrakeSpec, Calliper, CircuitIndex, CircuitLayout, DiscFace, DiscMaterial, PadCompound, ParkingPull, ShoeLayout, WheelBrake,
} from '../brakes/spec.ts';
import type { BodyCarId } from '../data/ids.ts';

export type AxleEnd = 'F' | 'R';
export const ENDS = ['F', 'R'] as const satisfies readonly AxleEnd[];

export const BRAKE_KINDS = ['disc', 'drum'] as const satisfies readonly WheelBrake['kind'][];
export const FACES = ['plain', 'dimpled', 'drilled', 'grooved'] as const satisfies readonly DiscFace[];
export const MATERIALS = ['iron', 'carbon-ceramic'] as const satisfies readonly DiscMaterial[];
export const HATS = ['one-piece', 'two-piece'] as const;
export const CALLIPERS = ['floating', 'fixed'] as const satisfies readonly Calliper['kind'][];
/** Of a disc's pads, and of a drum's shoes. */
export const PADS = ['street', 'track-day', 'race'] as const satisfies readonly PadCompound[];
export const LININGS = ['lining', ...PADS] as const satisfies readonly PadCompound[];
export const SHOE_LAYOUTS = ['simplex', 'duplex', 'duo-servo'] as const satisfies readonly ShoeLayout[];
export const CIRCUITS = ['front-rear', 'diagonal'] as const satisfies readonly CircuitLayout[];
export type BoosterKind = BrakeSpec['booster']['kind'];
export const BOOSTERS = ['none', 'vacuum', 'line-vacuum', 'electromechanical', 'by-wire'] as const satisfies readonly BoosterKind[];
export const BOOSTER_CIRCUITS = [0, 1] as const satisfies readonly CircuitIndex[];
export type ParkingKind = BrakeSpec['parking']['kind'];
export const PARKINGS = ['drum-in-disc', 'cable-drum', 'calliper'] as const satisfies readonly ParkingKind[];
export const PULLS = ['hand', 'motor'] as const satisfies readonly ParkingPull['by'][];
export const FLUIDS = ['DOT 3', 'DOT 4', 'DOT 5.1'] as const satisfies readonly BrakeFluid['kind'][];

/** Shoes in a drum: an axle's own, and with the prefix `park` those inside the hat of a rear disc. */
export interface ShoeParams {
  /** Inner radius of the drum, and the width of the lining. */
  drumMm: number;
  widthMm: number;
  shoes: ShoeLayout;
  /** Where the lining starts and ends, degrees from the shoe's pivot. */
  arcFromDeg: number;
  arcToDeg: number;
  /** From the drum's centre to the pivot, and from the pivot to the line of the cylinder. */
  pivotMm: number;
  armMm: number;
  lining: PadCompound;
}

/** Everything one axle has. */
export interface AxleParams extends ShoeParams {
  brake: WheelBrake['kind'];
  /** The disc across, the inside of its rubbing face, its thickness, and the iron on each side of the vanes. */
  outerMm: number;
  innerMm: number;
  thicknessMm: number;
  cheekMm: number;
  /** 0 for a solid disc, whose cheeks are its halves whatever cheekMm says. */
  vanes: number;
  face: DiscFace;
  material: DiscMaterial;
  hat: (typeof HATS)[number];
  calliper: Calliper['kind'];
  /** Pistons on one side, all alike, and their bore. */
  pistons: number;
  boreMm: number;
  /** Rubbing area of one pad, and the radius at which it acts. */
  padCm2: number;
  radiusMm: number;
  pad: PadCompound;
  /** Bore of the drum's wheel cylinder. */
  cylinderMm: number;
}

/** What the whole car has once. */
export interface CarParams {
  /** The donor, by the shared id: its mass, its axles, its rims and its engine. No control: the page picks it apart. */
  car: BodyCarId;
  circuits: CircuitLayout;
  booster: BoosterKind;
  /** Of every booster but by wire. */
  boosterGain: number;
  /** On the pushrod, where a vacuum servo gives all it has; the same of a servo in one line; the most a motor adds. */
  kneeN: number;
  kneeBar: number;
  assistN: number;
  /** Which line a line servo stands in. */
  boosterCircuit: CircuitIndex;
  /** By wire: pressure for a newton of the foot, the most the pump makes, and the spring under the pedal. */
  barPerN: number;
  maxBar: number;
  simulatorNmm: number;
  masterMm: number;
  strokeMm: number;
  pedalRatio: number;
  /** The rear lines' valve. */
  limiter: boolean;
  limiterBar: number;
  limiterSlope: number;
  parking: ParkingKind;
  parkDrumMm: number;
  parkWidthMm: number;
  parkShoes: ShoeLayout;
  parkArcFromDeg: number;
  parkArcToDeg: number;
  parkPivotMm: number;
  parkArmMm: number;
  parkLining: PadCompound;
  pullBy: ParkingPull['by'];
  pullN: number;
  pullRatio: number;
  /** Force on each pad of an electric calliper. */
  clampN: number;
  fluid: BrakeFluid['kind'];
  /** Water in the fluid, per cent of the mass. */
  waterPct: number;
  /** The anti-lock, with the electronic split of the axles that comes with it. */
  abs: boolean;
  /** What the unit does besides on a road that differs from side to side: the yaw build-up delay, and select-low. */
  yawDelay: boolean;
  selectLow: boolean;
  esp: boolean;
  regen: boolean;
  /** Ducts that lead air to the discs. */
  ducts: boolean;
}

export type AxleKey = keyof AxleParams;
export type CarKey = keyof CarParams;
type Suffixed<E extends AxleEnd> = { [K in AxleKey as `${K}${E}`]: AxleParams[K] };
export type BrakeDesign = Readonly<CarParams & Suffixed<'F'> & Suffixed<'R'>>;
export type DesignKey = keyof BrakeDesign;

/** The keys of a type, each once: a field added to the type and left out here does not compile. */
const keysOf = <T>(all: Record<keyof T, true>): readonly (keyof T)[] => Object.keys(all) as (keyof T)[];

export const SHOE_KEYS = keysOf<ShoeParams>({ drumMm: true, widthMm: true, shoes: true, arcFromDeg: true, arcToDeg: true, pivotMm: true, armMm: true, lining: true });
/** What a disc brake reads, and a drum brake. */
export const DISC_KEYS = keysOf<Omit<AxleParams, 'brake' | 'cylinderMm' | keyof ShoeParams>>({
  outerMm: true, innerMm: true, thicknessMm: true, cheekMm: true, vanes: true, face: true, material: true, hat: true, calliper: true, pistons: true, boreMm: true,
  padCm2: true, radiusMm: true, pad: true,
});
export const DRUM_KEYS = [...SHOE_KEYS, 'cylinderMm'] as const;
export const AXLE_KEYS: readonly AxleKey[] = ['brake', ...DISC_KEYS, ...DRUM_KEYS];
export const CAR_KEYS = keysOf<CarParams>({
  car: true, circuits: true, booster: true, boosterGain: true, kneeN: true, kneeBar: true, assistN: true, boosterCircuit: true, barPerN: true, maxBar: true,
  simulatorNmm: true, masterMm: true, strokeMm: true, pedalRatio: true, limiter: true, limiterBar: true, limiterSlope: true, parking: true, parkDrumMm: true,
  parkWidthMm: true, parkShoes: true, parkArcFromDeg: true, parkArcToDeg: true, parkPivotMm: true, parkArmMm: true, parkLining: true, pullBy: true, pullN: true,
  pullRatio: true, clampN: true, fluid: true, waterPct: true, abs: true, yawDelay: true, selectLow: true, esp: true, regen: true, ducts: true,
});
export const DESIGN_KEYS: readonly DesignKey[] = [...CAR_KEYS, ...ENDS.flatMap((end) => AXLE_KEYS.map((key) => `${key}${end}` as DesignKey))];

/** The parameters of the shoes inside a rear disc's hat, under the names of ShoeParams. */
export const PARK_KEYS = {
  drumMm: 'parkDrumMm', widthMm: 'parkWidthMm', shoes: 'parkShoes', arcFromDeg: 'parkArcFromDeg', arcToDeg: 'parkArcToDeg', pivotMm: 'parkPivotMm', armMm: 'parkArmMm',
  lining: 'parkLining',
} as const satisfies Record<keyof ShoeParams, CarKey>;

/** One axle of a design. */
export const axleOf = (d: BrakeDesign, end: AxleEnd): AxleParams =>
  Object.fromEntries(AXLE_KEYS.map((key) => [key, d[`${key}${end}` as DesignKey]])) as unknown as AxleParams;

/** The fields of an axle under the names they have in a design. */
export const suffixed = (axle: Partial<AxleParams>, end: AxleEnd): Partial<BrakeDesign> =>
  Object.fromEntries(Object.entries(axle).map(([key, value]) => [`${key}${end}`, value])) as Partial<BrakeDesign>;

/** The parameter of an axle a key names, with its end; null for one of the car. */
export function axleKeyOf(key: DesignKey): readonly [AxleKey, AxleEnd] | null {
  const name = key.slice(0, -1) as AxleKey;
  const end = key.slice(-1);
  return (end === 'F' || end === 'R') && AXLE_KEYS.includes(name) ? [name, end] : null;
}

/** The shoes in the hat of the rear discs. */
export const parkingShoes = (d: BrakeDesign): ShoeParams =>
  Object.fromEntries(SHOE_KEYS.map((key) => [key, d[PARK_KEYS[key]]])) as unknown as ShoeParams;

export const sameDesign = (a: BrakeDesign, b: BrakeDesign): boolean => DESIGN_KEYS.every((key) => a[key] === b[key]);
