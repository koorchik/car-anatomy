// A made-up car for the tests of stage W1: a longitudinal engine behind which a dual-clutch box with one output shaft
// hands the torque over ahead of its front bevel pair, as Audi's S tronic boxes do. Every number is round and ours; the
// body, the tyres and the engine are the WRX STI's, so that the rest of the site's code takes it.
import { defineGearbox } from '../src/drivetrain/define-record.ts';
import { buildAwdDrive } from '../src/data/car-drive.ts';
import { DECOUPLE_ESTIMATE, type CouplingDef } from '../src/drivetrain/control/coupling.ts';
import { drivelineOfAwdCar, twoAxleDrive, type Driveline, type InterAxleLink, type TwoAxleDrive } from '../src/drivetrain/driveline.ts';
import type { DctDesc } from '../src/drivetrain/layouts/dct.ts';
import type { GearboxId } from '../src/data/ids.ts';
import { Degrees, Millimetres, NewtonMetres, Newtons, Seconds } from '../src/shared/units.ts';

const base = buildAwdDrive('subaru-wrx-sti-va');
const SPIRAL = [11, 43] as const;

/**
 * Six speeds on one output shaft, its bevel pinion on the front end; `outputAhead` as asked. The shaft turns against the
 * crank, so the crown wheel sits on the other side of the pinion than behind a transfer pair (side −1).
 */
export const oneShaftDesc = (outputAhead?: boolean): DctDesc => ({
  id: 'test/one-shaft-dct',
  outputs: [{ centreMm: Millimetres(82), deg: Degrees(180) }],
  pressureAngle: Degrees(20),
  inputHand: 'right',
  speeds: [
    { teeth: [12, 41], module: Millimetres(2.75), faceWidth: Millimetres(26), output: 0, shift: [0.4, -0.4], cones: 3 },
    { teeth: [18, 39], module: Millimetres(2.75), faceWidth: Millimetres(24), output: 0, cones: 3 },
    { teeth: [23, 35], module: Millimetres(2.6), faceWidth: Millimetres(22), output: 0, cones: 2 },
    { teeth: [28, 31], module: Millimetres(2.5), faceWidth: Millimetres(20), output: 0 },
    { teeth: [33, 29], module: Millimetres(2.4), faceWidth: Millimetres(18), output: 0 },
    { teeth: [37, 25], module: Millimetres(2.4), faceWidth: Millimetres(18), output: 0 },
  ],
  reverse: { shares: 3, teeth: [22, 19, 49], output: 0, module: Millimetres(2.6), faceWidth: Millimetres(18), side: -1, cones: 2 },
  sleeves: [
    { id: '2-4', output: 0, front: 2, back: 4 },
    { id: '6-N', output: 0, front: 6, back: null },
    { id: 'R-N', output: 0, front: null, back: 'R' },
    { id: '1-3', output: 0, front: 1, back: 3 },
    { id: '5-N', output: 0, front: 5, back: null },
  ],
  sleeveWidth: Millimetres(18),
  stack: [2, '2-4', 4, 6, '6-N', 'R-N', 'R', 1, '1-3', 3, 5, '5-N'],
  clutches: { odd: { rIn: Millimetres(85), rOut: Millimetres(110.5), faces: 8, clampN: Newtons(7100) }, even: { rIn: Millimetres(62), rOut: Millimetres(84), faces: 10, clampN: Newtons(7600) } },
  final: { kind: 'bevel', teeth: [...SPIRAL], module: Millimetres(4), faceWidth: Millimetres(28), shift: 0.3, side: -1, ...(outputAhead === undefined ? {} : { outputAhead }) },
  meshEfficiency: 0.99,
});

const box = defineGearbox({
  id: 'test/one-shaft-dct' as GearboxId, name: 'test', car: null, layout: { kind: 'dct', desc: oneShaftDesc(true) },
  published: { ratios: [], reverse: null, ratedTorqueNm: null, centreMm: null }, verifyNote: '', sources: [], secondary: [], unverified: [],
});

export const COUPLING_NM = 600;
/** A coupling that clamps from the pedal, with 50 ms of lag. */
export const COUPLING: CouplingDef = { maxNm: NewtonMetres(COUPLING_NM), lagS: Seconds(0.05), control: 'predictive' };
export const coupling = (primary: 'front' | 'rear', more: Partial<CouplingDef> = {}): InterAxleLink => ({ kind: 'coupling', primary, coupling: { ...COUPLING, ...more }, overspeed: 0 });
/** The front driven, the rear behind a coupling that cuts it off with a dog in its left halfshaft. */
export const ultra = (more: Partial<CouplingDef> = {}): InterAxleLink => ({ ...coupling('front', { decouple: DECOUPLE_ESTIMATE, ...more }), decoupler: 'left' }) as InterAxleLink;
/** 40 : 60 through gears that lock in proportion to their torque. */
export const SELF_LOCKING: InterAxleLink = { kind: 'centre', centre: { device: { kind: 'torsen', tbr: 2 }, frontShare: 0.4, lock: false } };

export function lineOf(link: InterAxleLink): Driveline {
  const own = drivelineOfAwdCar(base.awd);
  const finalDrive = { ratio: SPIRAL[1] / SPIRAL[0], teeth: null, kind: 'spiral-bevel' as const };
  return {
    ...own, power: { gearbox: box.id }, clutch: null, transfer: null, link, brake: null,
    front: { ...own.front!, finalDrive, device: { kind: 'open' } },
    rear: { ...own.rear!, finalDrive, device: { kind: 'open' } },
  };
}

export const records = (link: InterAxleLink) => ({ car: base.car, driveline: lineOf(link), gearbox: box, map: base.map });
export const longitudinal = (link: InterAxleLink): TwoAxleDrive => twoAxleDrive(records(link));
