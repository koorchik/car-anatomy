// A motorcycle's sequential gearbox (gearbox plan, stage 17; research §3.4): two parallel shafts, the mainshaft behind
// the clutch and the countershaft that carries the front sprocket. Every speed pair is always in mesh: its mainshaft
// gear is fixed, its countershaft gear turns loose until a dog ring locks it to the shaft. There are no synchronisers:
// the dogs are a few big square teeth that slam into windows on the gear's face, and the speeds of the two only have
// to be near each other, so the shift is quick and clunks. A drum with tracks turns one detent per tap of the lever
// and its tracks move the forks, so the rider can only go to the next speed up or down, through the order the drum
// gives (on a road bike 1, N, 2, 3, 4: neutral is a half step between first and second).
//
// The description is compact, like layshaft.ts; sequentialSpec() expands it into the GearboxSpec the core derives
// everything from. All pairs share the centre distance at one module and pressure angle, spur as in motorcycle
// boxes, so a pair whose teeth do not add up to the reference centre takes the profile shift that makes it fit
// (shiftSumForCentre), on the smaller gear first so that it is not undercut.
//
// The primary drive (crank gear to the clutch basket) turns ahead of the clutch and the chain behind the countershaft,
// so neither is part of the GearboxSpec: the bike's drivetrain (src/drivetrain/bike.ts) links them in.

import { Degrees, KilogramSquareMetres, Millimetres } from '../../shared/units.ts';
import { centreDistance, shiftSumForCentre, undercut } from '../gear-geometry.ts';
import type { AxisDef, ElementDef, GearboxSpec, GearDef, GearState, MemberDef, MeshDef, SleevePlace, SpinLossDef } from '../spec.ts';

export interface SequentialPair {
  /** Mainshaft gear (driving) and countershaft gear (driven). */
  teeth: [number, number];
  /** Face width, mm. */
  faceWidth: Millimetres;
}

/** A dog ring on the countershaft between two loose gears, front to back. A null side engages nothing. */
export interface DogRingDesc {
  id: string;
  front: number | null;
  back: number | null;
}

export interface SequentialDesc {
  id: string;
  /** Countershaft to mainshaft, mm. */
  centreMm: Millimetres;
  /** Normal module and pressure angle of every speed pair (spur). */
  module: Millimetres;
  pressureAngle: Degrees;
  /** First, second, … in order. */
  speeds: SequentialPair[];
  /** Front to back along the countershaft. Each speed sits on one side of one ring. */
  rings: DogRingDesc[];
  /** Ring width, mm. */
  ringWidth: Millimetres;
  /** The dogs of every ring: their number, the free angle between dog and window, and the back-cut that holds them. */
  dogs: { teeth: number; backlashDeg: Degrees; backCutDeg: Degrees };
  /** The drum's detents in order, by state name: '1', 'N', '2', … Every speed and N once. */
  drum: string[];
  /** Crank gear and clutch-basket gear of the primary drive, its module and width: for the bike's drivetrain and the 3D. */
  primary: { teeth: [number, number]; module: Millimetres; faceWidth: Millimetres };
  spinLoss: SpinLossDef;
  meshEfficiency: number;
}

/** Spacing along the shafts, mm (layout estimates for the 3D, not data). @source gearboxes/layout-spacing */
const FRONT_WALL = 10;
/** Between a gear face and its dog ring: the dogs' height plus clearance. @source gearboxes/layout-spacing */
const DOG_GAP = 6;
/** @source gearboxes/layout-spacing */
const GAP = 3;

/**
 * Shafts and rings for the dynamics [estimate, layout rules]: steel shafts of 0.36 times the centre distance in
 * diameter along the gear stack, the mainshaft reaching 60 mm further into the clutch; each ring a steel ring from the
 * shaft out to 0.5 times the centre distance. Gears add their own.
 * @source gearboxes/shaft-stiffness
 */
const SHAFT_SHARE = 0.36;
const CLUTCH_REACH = 60;
/** @source gearboxes/shaft-stiffness */
const RING_SHARE = 0.5;
/** @source gearboxes/steel */
const STEEL = 7850;
const ringInertia = (w: number, r1: number, r2: number): number => (STEEL * Math.PI * (w / 1000) * ((r2 / 1000) ** 4 - (r1 / 1000) ** 4)) / 2;

export const MAINSHAFT = 'input';
export const COUNTERSHAFT = 'output';
export const mainGearId = (speed: number): string => `main-${speed}`;
export const counterGearId = (speed: number): string => `counter-${speed}`;
export const looseMemberId = (speed: number): string => `gear-${speed}`;
export const dogId = (speed: number): string => `dog-${speed}`;

/** Profile shifts that fit a spur pair to the centre distance: the pinion as far as it needs against undercut. */
export function pairShifts(desc: Pick<SequentialDesc, 'centreMm' | 'module' | 'pressureAngle'>, teeth: [number, number]): [number, number] {
  const [z1, z2] = teeth;
  const sum = shiftSumForCentre(desc.centreMm, desc.module, z1, z2, Degrees(0), desc.pressureAngle);
  if (!Number.isFinite(sum)) return [Number.NaN, Number.NaN];
  const small = z1 <= z2 ? 0 : 1;
  const zs = teeth[small];
  const need = Math.max(0, undercut(zs, 0, Degrees(0), desc.pressureAngle).minShift);
  const xs = Math.max(need, sum / 2);
  const shifts: [number, number] = [0, 0];
  shifts[small] = xs;
  shifts[1 - small] = sum - xs;
  return shifts;
}

/** Sleeve position of each ring in a state: −1 at the front, 0 in the middle, 1 at the back. */
export type RingPose = Record<string, -1 | 0 | 1>;

/** The ring poses of each detent of the drum, in drum order. */
export function drumPoses(desc: Pick<SequentialDesc, 'rings' | 'drum'>): RingPose[] {
  return desc.drum.map((name) => {
    const pose: RingPose = {};
    for (const r of desc.rings) pose[r.id] = 0;
    if (name === 'N') return pose;
    const speed = Number(name);
    const ring = desc.rings.find((r) => r.front === speed || r.back === speed);
    if (ring) pose[ring.id] = ring.front === speed ? -1 : 1;
    return pose;
  });
}

/**
 * The detent a tap of the lever turns the drum to from `from`: the next gear in direction `dir`, held at the ends of
 * the drum. Neutral is a half detent between two gears (1 and 2 on a road bike): a full tap passes it, so a tap only
 * ever reaches the neighbouring gear. From neutral a tap goes to the gear on that side.
 */
export function drumNext(drum: readonly string[], from: number, dir: number): number {
  const step = Math.sign(dir);
  if (step === 0) return from;
  for (let i = from + step; i >= 0 && i < drum.length; i += step) if (drum[i] !== 'N') return i;
  return from;
}

/** Neutral from a gear next to it (a half tap), or `from` when neutral is not next door. */
export function drumNeutral(drum: readonly string[], from: number): number {
  if (drum[from - 1] === 'N') return from - 1;
  if (drum[from + 1] === 'N') return from + 1;
  return from;
}

/** The drum's turn in full detents at each of its stops: neutral sits half way between its two gears. */
export function drumTurns(drum: readonly string[]): number[] {
  let turn = 0;
  return drum.map((name, i) => {
    if (i > 0) turn += name === 'N' || drum[i - 1] === 'N' ? 0.5 : 1;
    return turn;
  });
}

/** Expands a sequential description into the core's GearboxSpec. Throws on a description that cannot be built. */
export function sequentialSpec(desc: SequentialDesc): GearboxSpec {
  const a = desc.centreMm;
  const alpha = desc.pressureAngle;
  const n = desc.speeds.length;
  const names = ['N', ...desc.speeds.map((_, i) => String(i + 1))];
  if (desc.drum.length !== names.length || !names.every((name) => desc.drum.filter((d) => d === name).length === 1)) {
    throw new Error(`${desc.id}: the drum must hold N and every speed once, it has ${desc.drum.join(', ')}`);
  }
  const ringOf = new Map<number, { ring: string; side: 'front' | 'back' }>();
  for (const r of desc.rings) {
    for (const side of ['front', 'back'] as const) {
      const speed = r[side];
      if (speed === null) continue;
      if (!(Number.isInteger(speed) && speed >= 1 && speed <= n)) throw new Error(`${desc.id}: ring ${r.id} engages speed ${speed}, but the box has speeds 1–${n}`);
      if (ringOf.has(speed)) throw new Error(`${desc.id}: speed ${speed} sits on two rings`);
      ringOf.set(speed, { ring: r.id, side });
    }
  }
  for (let s = 1; s <= n; s++) if (!ringOf.has(s)) throw new Error(`${desc.id}: speed ${s} has no dog ring`);

  const axes: AxisDef[] = [
    { id: 'main', x: Millimetres(0), y: Millimetres(0) },
    { id: 'counter', x: Millimetres(0), y: Millimetres(-a) },
  ];
  const members: MemberDef[] = [
    { id: MAINSHAFT, axis: 'main' },
    { id: COUNTERSHAFT, axis: 'counter' },
  ];
  const gears: GearDef[] = [];
  const meshes: MeshDef[] = [];
  const elements: ElementDef[] = [];
  const sleeves: SleevePlace[] = [];

  let z = FRONT_WALL;
  const place = (width: number): number => {
    const middle = z + width / 2;
    z += width;
    return middle;
  };
  const addSpeed = (speed: number, ring: string) => {
    const pair = desc.speeds[speed - 1]!;
    const shift = pairShifts(desc, pair.teeth);
    const fits = Math.abs(centreDistance(desc.module, pair.teeth[0], pair.teeth[1], Degrees(0), alpha, shift[0] + shift[1]) - a) < 1e-6;
    if (!fits) throw new Error(`${desc.id}: speed ${speed} ${pair.teeth.join('/')} with module ${desc.module} cannot span ${a} mm`);
    const gz = place(pair.faceWidth);
    members.push({ id: looseMemberId(speed), axis: 'counter' });
    gears.push(
      { id: mainGearId(speed), member: MAINSHAFT, teeth: pair.teeth[0], module: desc.module, helix: Degrees(0), pressureAngle: alpha, shift: shift[0], faceWidth: pair.faceWidth, z: Millimetres(gz) },
      { id: counterGearId(speed), member: looseMemberId(speed), teeth: pair.teeth[1], module: desc.module, helix: Degrees(0), pressureAngle: alpha, shift: shift[1], faceWidth: pair.faceWidth, z: Millimetres(gz) },
    );
    meshes.push({ a: mainGearId(speed), b: counterGearId(speed) });
    elements.push({ id: dogId(speed), kind: 'dog', a: looseMemberId(speed), b: COUNTERSHAFT, dog: { ...desc.dogs }, actuator: ring });
  };

  desc.rings.forEach((r, i) => {
    if (i > 0) z += GAP;
    if (r.front !== null) addSpeed(r.front, r.id);
    z += DOG_GAP;
    const middle = place(desc.ringWidth);
    sleeves.push({ id: r.id, z: Millimetres(middle), width: desc.ringWidth, gap: Millimetres(DOG_GAP), front: r.front === null ? null : dogId(r.front), back: r.back === null ? null : dogId(r.back), shaft: COUNTERSHAFT });
    z += DOG_GAP;
    if (r.back !== null) addSpeed(r.back, r.id);
  });

  const shaftR = (SHAFT_SHARE * a) / 2;
  members[0]!.inertia = KilogramSquareMetres(ringInertia(z + CLUTCH_REACH, 0, shaftR));
  members[1]!.inertia = KilogramSquareMetres(ringInertia(z, 0, shaftR) + desc.rings.length * ringInertia(desc.ringWidth, shaftR, RING_SHARE * a));

  const states: GearState[] = names.map((name) => ({ name, closed: name === 'N' ? [] : [dogId(Number(name))] }));
  return {
    id: desc.id,
    kind: 'sequential',
    axes,
    members,
    gears,
    meshes,
    couplings: [],
    elements,
    states,
    input: MAINSHAFT,
    output: COUNTERSHAFT,
    spinLoss: desc.spinLoss,
    meshEfficiency: desc.meshEfficiency,
    sleeves,
  };
}

/** Primary reduction: clutch-basket gear over crank gear. */
export const primaryRatio = (desc: Pick<SequentialDesc, 'primary'>): number => desc.primary.teeth[1] / desc.primary.teeth[0];

/** Length of the gear stack from the front wall to the last gear, mm. */
export function sequentialStackLength(spec: GearboxSpec): Millimetres {
  return Millimetres(Math.max(...spec.gears.map((g) => g.z + g.faceWidth / 2)) + FRONT_WALL);
}
