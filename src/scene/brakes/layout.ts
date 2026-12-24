// Where every part of a disc brake stands along the axle and round it, worked out from its description
// (src/brakes/spec.ts). What the description gives is drawn in its true size; what no maker publishes, the depth of
// the hat, the walls of the calliper, the plate behind a pad, comes from the one table of typical sizes below and is
// the same for every car. Scene units (1 = 100 mm), in the hub's frame of shapes.ts.

import { PAD_GAP } from '../../brakes/hydraulics.ts';
import type { BrakeSpec, DiscBrake } from '../../brakes/spec.ts';
import type { M } from '../../brakes/units.ts';
import { RAD_PER_DEG, SCENE_PER_M } from '../../shared/units.ts';
import { MM } from '../geometry.ts';
import { DRAWING } from '../suspension/drawing.ts';

/** Metres to scene units. */
export const M_TO_SCENE = SCENE_PER_M;

/**
 * How many times wider than life the gap between a pad and the disc is drawn, and with it every movement of the pads,
 * the pistons and a floating calliper: the true gap, about 0.12 mm, is thinner than a line. A page that shows the
 * movement says so.
 */
export const GAP_SCALE = 20;

/**
 * How many times bigger than life a disc's run-out and a print of pad material on it are drawn: a hundredth of a
 * millimetre is what the page is about, and nobody would see it. Both alike, so that their ratio stays true.
 */
export const SHAPE_SCALE = 200;

/** Pressure at which the drawn pads reach the disc, Pa [for the picture: the model closes the gap at once]. */
export const TOUCH_PA = 3e5;

/** Typical sizes, mm, for the drawing alone. */
const TYPICAL = {
  /** From the disc's outboard face to the wheel's mounting face. */
  hatDepth: 50,
  hatPlate: 7,
  hatWall: 7,
  hatFlange: 7,
  /** A two-piece disc: the lugs of the ring that reach inwards to the hat's bolts. */
  lug: 11,
  friction: 11,
  backing: 5.5,
  /** The pad stands back from the disc's edges by this much. */
  padMargin: { inner: 1, outer: 1.5 },
  /** A vane, and the least channel it leaves next to it as a share of the pitch. */
  vane: 5,
  vaneShare: 0.42,
  pistonLength: { floating: 34, fixed: 24 },
  /** Fluid behind a piston at rest, and the wall behind the fluid. */
  chamber: 4,
  wall: 8,
  /** Body of the calliper round its bores, and over the disc's edge. */
  bodyMargin: 8,
  edgeGap: 5,
  bridge: 17,
  paw: 14,
  shield: 1.5,
  shieldGap: 11,
} as const;

/** How deep the drop centre of a wheel goes round a brake, scene units [for the drawing]: a deeper one would meet the calliper. */
export const RIM_WELL = 0.16;

/** Behind the axle, level with it. */
export const CALLIPER_AT = Math.PI;

export interface CornerLayout {
  /** The disc's faces and its radii; `cheek` of a solid disc is half its thickness. */
  ringIn: number;
  ringOut: number;
  cheek: number;
  outerR: number;
  innerR: number;
  /** The wheel's mounting face, and the hat's walls. */
  hubFace: number;
  hatPlate: number;
  hatFlange: number;
  hatInnerR: number;
  hatOuterR: number;
  lugR: number;
  /** The pads at rest: their radii, half the angle they take, and the planes of both sides, from the disc outwards. */
  gap: number;
  padR: readonly [number, number];
  padHalf: number;
  friction: number;
  backing: number;
  /** The pistons of one side: radius of each, its angle, the circle they stand on. */
  pistons: ReadonlyArray<{ radius: number; a: number }>;
  pistonAt: number;
  pistonLength: number;
  chamber: number;
  wall: number;
  /** The calliper's body: its radii, the radius it clears the disc's edge at, and the angle of the whole of it. */
  bodyR: readonly [number, number];
  edgeR: number;
  bodyHalf: number;
  paw: number;
  shieldIn: number;
  shieldOut: number;
  /** The half-plane of the section cut that passes through a piston. */
  cutAt: number;
}

export interface LayoutInput {
  brake: DiscBrake;
  /** Radius of the parking brake's drum inside the hat, m; none on a disc without one. */
  parkingDrumM?: number | null;
  /** From the disc's outboard face to the wheel's mounting face, m; the typical one when left out. */
  hatDepthM?: number;
}

/** What of a car's brakes stands in the corner of one axle; null for a drum. */
export function discCorner(spec: BrakeSpec, axle: 'front' | 'rear'): { brake: DiscBrake; parkingDrumM: M | null } | null {
  const brake = spec[axle];
  if (brake.kind !== 'disc') return null;
  return { brake, parkingDrumM: axle === 'rear' && spec.parking.kind === 'drum-in-disc' ? spec.parking.shoes.radiusM : null };
}

export function cornerLayout({ brake, parkingDrumM = null, hatDepthM = TYPICAL.hatDepth / 1000 }: LayoutInput): CornerLayout {
  const m = (metres: number): number => metres * M_TO_SCENE;
  const mm = (millimetres: number): number => millimetres * MM;
  const { calliper } = brake;
  const floating = calliper.kind === 'floating';
  const outerR = m(brake.outerM) / 2;
  const innerR = m(brake.innerM) / 2;
  const hubFace = m(DRAWING.wheelOffsetM);
  const ringOut = hubFace - m(hatDepthM);
  const ringIn = ringOut - m(brake.thicknessM);

  // The hat goes as wide as the ring lets it, or round the parking brake's drum.
  const lugR = innerR - (brake.hat === 'two-piece' ? mm(TYPICAL.lug) : 0);
  const widest = lugR - mm(brake.hat === 'two-piece' ? 3 : 4);
  const hatOuterR = parkingDrumM === null ? widest : Math.min(widest, m(parkingDrumM) + mm(TYPICAL.hatWall));
  const hatInnerR = hatOuterR - mm(TYPICAL.hatWall);

  // The pad fills the height of the ring; its area gives the angle.
  const padR = [innerR + mm(TYPICAL.padMargin.inner), outerR - mm(TYPICAL.padMargin.outer)] as const;
  const padHalf = (brake.padAreaM2 * M_TO_SCENE ** 2) / (padR[1] ** 2 - padR[0] ** 2);

  const pistonAt = m(brake.effectiveRadiusM);
  const count = calliper.pistonsM.length;
  const pistons = calliper.pistonsM.map((bore, i) => ({ radius: m(bore) / 2, a: CALLIPER_AT + ((2 * i + 1 - count) / count) * padHalf }));
  const widestPiston = Math.max(...pistons.map((p) => p.radius));
  const edgeR = Math.max(outerR + mm(TYPICAL.edgeGap), pistonAt + widestPiston + mm(2));

  return {
    ringIn, ringOut, outerR, innerR, hubFace, hatInnerR, hatOuterR, lugR, padR, padHalf, pistons, pistonAt, edgeR,
    cheek: m(brake.cheekM),
    hatPlate: mm(TYPICAL.hatPlate),
    hatFlange: mm(TYPICAL.hatFlange),
    gap: m(PAD_GAP) * GAP_SCALE,
    friction: mm(TYPICAL.friction),
    backing: mm(TYPICAL.backing),
    pistonLength: mm(TYPICAL.pistonLength[calliper.kind]),
    chamber: mm(TYPICAL.chamber),
    wall: mm(TYPICAL.wall),
    bodyR: [pistonAt - widestPiston - mm(TYPICAL.bodyMargin), edgeR + mm(TYPICAL.bridge)],
    bodyHalf: padHalf + (floating ? 12 : 11) * RAD_PER_DEG,
    paw: mm(TYPICAL.paw),
    shieldOut: ringIn - mm(TYPICAL.shieldGap),
    shieldIn: ringIn - mm(TYPICAL.shieldGap + TYPICAL.shield),
    // The piston nearest the middle; of an even number, the one lower down, so that more of the calliper is cut away.
    cutAt: pistons[Math.floor(count / 2)]!.a,
  };
}

/** Width of a vane: typical, or less where the vanes stand close. */
export const vaneWidth = (vanes: number, innerR: number): number => Math.min(TYPICAL.vane * MM, (TYPICAL.vaneShare * 2 * Math.PI * innerR) / vanes);
