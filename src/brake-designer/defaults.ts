// Where a design starts: the donor car with its rims, what a typical brake of each kind looks like on them, and the
// brakes the donor came with. The typical brakes fill in what a car's record has none of, and stand on a car nobody has
// written the brakes of [estimates; the proportions are those of the records of src/data/brakes/]. No t().

import { LIMITER_SLOPE } from '../brakes/balance.ts';
import { brakesOf } from '../data/brake-records.ts';
import { awdCarById } from '../data/awd-cars.ts';
import { carBodyById } from '../data/car-bodies.ts';
import { CAR_LIST } from '../data/cars.ts';
import { driveCarById } from '../data/drive-cars.ts';
import { drivelineById } from '../data/drivelines.ts';
import { ELECTRIC_CARS, electricCarById } from '../data/electric-cars.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { suffixed, type AxleEnd, type AxleParams, type BoosterKind, type BrakeDesign, type CarParams, type ShoeParams } from './design.ts';
import { designFromSpec, parkParams } from './to-spec.ts';
import { isBodyCarId, type BodyCarId } from '../data/ids.ts';

/** The car of a design that names none the site has. */
export const DEFAULT_DONOR: BodyCarId = 'porsche-718-cayman-gt4';

/** Whether the heat runs know what speeds the car up between two stops (heatCarOf in src/data/brake-heat.ts): its gears, or its motors. */
function runs(car: BodyCarId): boolean {
  const line = drivelineById(car);
  return hasMotors(car) || awdCarById(car) !== undefined || Boolean(driveCarById(car)?.dynamics) || (line?.driven === 'both' && 'gearbox' in line.power);
}

/** The cars that brakes can be designed for. */
export const isDonor = (car: unknown): car is BodyCarId => isBodyCarId(car) && runs(car);
export const donorIds = (): readonly BodyCarId[] => [...CAR_LIST, ...ELECTRIC_CARS].map(({ id }) => id).filter(isDonor);

/** Whether the donor has motors to brake with. */
export const hasMotors = (car: BodyCarId): boolean => electricCarById(car) !== undefined;

/** The rim of each axle across, mm: its seat, by the size of the tyre. */
export const rimMm = (car: BodyCarId, end: AxleEnd): number => rimOfTyre(carBodyById(car)!.tyre, end);
export const rimOfTyre = (tyre: { readonly size: string; readonly sizeRear?: string | null }, end: AxleEnd): number =>
  parseTyreSize(end === 'F' ? tyre.size : (tyre.sizeRear ?? tyre.size)).rimIn * 25.4;

/** Between the disc's edge and the rim's seat, mm: the calliper's bridge with the air round it and the rim's barrel [estimate: as tight as the GT4 has it]. */
export const BRIDGE_MM = 49;
/** The same of a drum's inside: its wall and the air [estimate]. */
export const DRUM_SHELL_MM = 17;
/** The largest disc across, and the largest drum's radius, that a rim has room for, mm. */
export const discRoomMm = (rim: number): number => rim - 2 * BRIDGE_MM;
export const drumRoomMm = (rim: number): number => rim / 2 - DRUM_SHELL_MM;

/** The proportions of a pair of shoes in a drum of a radius: pivots at five sixths of it, the cylinder as far on the other side. */
const shoesIn = (drumMm: number): Omit<ShoeParams, 'widthMm' | 'shoes'> => ({ drumMm, arcFromDeg: 20, arcToDeg: 140, pivotMm: Math.round(0.826 * drumMm), armMm: 2 * Math.round(0.826 * drumMm), lining: 'lining' });

/** A plain drum brake for a rim: larger wheels carry larger drums, up to those of a light truck. */
export function typicalDrum(rim: number, end: AxleEnd): Omit<AxleParams, keyof ReturnType<typeof typicalDisc> | 'brake'> {
  return { ...shoesIn(Math.round(Math.min(150, rim / 2 - 50))), widthMm: 40, shoes: end === 'F' ? 'duplex' : 'simplex', cylinderMm: end === 'F' ? 25 : 20 };
}

/** A plain iron disc with a floating calliper for a rim. */
export function typicalDisc(rim: number, end: AxleEnd) {
  const outerMm = Math.round(Math.min(360, rim - 105));
  const ringMm = Math.round(Math.min(55, 0.18 * outerMm));
  const front = end === 'F';
  return {
    outerMm, innerMm: outerMm - 2 * ringMm, thicknessMm: front ? 25 : 20, cheekMm: front ? 7 : 6, vanes: 36, face: 'plain', material: 'iron', hat: 'one-piece', calliper: 'floating', pistons: 1,
    boreMm: Math.min(front ? 54 : 38, Math.floor(1.1 * ringMm)), padCm2: front ? 65 : 42, radiusMm: outerMm / 2 - ringMm / 2, pad: 'street',
  } as const satisfies Partial<AxleParams>;
}

/** What a booster of each kind has: near those of the records, and by wire a pedal as light as they make it [all of it estimates]. */
export const TYPICAL_BOOSTER = {
  none: {},
  vacuum: { boosterGain: 5, kneeN: 1000 },
  'line-vacuum': { boosterGain: 2.5, kneeBar: 30, boosterCircuit: 0 },
  electromechanical: { boosterGain: 6, assistN: 6200 },
  'by-wire': { barPerN: 0.4, maxBar: 180, simulatorNmm: 5 },
} as const satisfies Record<BoosterKind, Partial<CarParams>>;

/** The pull on the shoes of a parking brake: a hand on a lever, or a motor. */
export const TYPICAL_PULL = {
  hand: { pullN: 400, pullRatio: 6 },
  motor: { pullN: 1000, pullRatio: 1.5 },
} as const satisfies Record<CarParams['pullBy'], Partial<CarParams>>;

/** Shoes in the hat of a disc: as large as fits, short of the record's largest. */
export const typicalParkingShoes = (innerMm: number): ShoeParams => ({ ...shoesIn(Math.floor(Math.min(90, innerMm / 2 - 10))), widthMm: 25, shoes: 'duo-servo' });

/** Typical brakes on a donor's rims: iron discs, a vacuum servo and an anti-lock. */
function typicalBrakes(car: BodyCarId): BrakeDesign {
  const axle = (end: AxleEnd): Partial<BrakeDesign> => {
    const rim = rimMm(car, end);
    return suffixed({ brake: 'disc', ...typicalDrum(rim, end), ...typicalDisc(rim, end) }, end);
  };
  const { innerMm } = typicalDisc(rimMm(car, 'R'), 'R');
  return {
    ...(axle('F') as BrakeDesign),
    ...axle('R'),
    car,
    circuits: 'front-rear',
    booster: 'vacuum',
    ...TYPICAL_BOOSTER['by-wire'],
    ...TYPICAL_BOOSTER.electromechanical,
    ...TYPICAL_BOOSTER['line-vacuum'],
    ...TYPICAL_BOOSTER.vacuum,
    masterMm: 23.8,
    strokeMm: 18,
    pedalRatio: 4,
    limiter: false,
    limiterBar: 40,
    limiterSlope: LIMITER_SLOPE,
    parking: 'drum-in-disc',
    ...(parkParams(typicalParkingShoes(innerMm)) as Pick<CarParams, 'parkDrumMm' | 'parkWidthMm' | 'parkShoes' | 'parkArcFromDeg' | 'parkArcToDeg' | 'parkPivotMm' | 'parkArmMm' | 'parkLining'>),
    pullBy: 'hand',
    ...TYPICAL_PULL.hand,
    clampN: 15_000,
    fluid: 'DOT 4',
    waterPct: 0,
    abs: true,
    yawDelay: false,
    selectLow: false,
    esp: false,
    regen: false,
    ducts: false,
  };
}

const factory = new Map<string, BrakeDesign>();

/** The brakes a donor came with, by its record; typical ones for a car without. */
export function factoryBrakes(car: BodyCarId): BrakeDesign {
  let made = factory.get(car);
  if (!made) {
    const typical = typicalBrakes(car);
    const record = brakesOf(car);
    made = Object.freeze(record ? designFromSpec(record.spec, typical) : typical);
    factory.set(car, made);
  }
  return made;
}
