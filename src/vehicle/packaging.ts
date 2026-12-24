// Where things sit in a real car (stage A1c): the engine placed by its record's mount and crankFront, the wheel
// centres, the body's outer box and the checks the overview's shell and the car builder share, so a bonnet drawn from
// `bay` and the question "does this engine fit" give one answer. Front-axle frame (car.ts): x forward, y left, z up,
// metres, origin on the road under the middle of the front axle: every CarPoint and CarBox here is in it.
//
// The engine box is engineEnvelope (src/engine/envelope.ts, stage C4): crankshaft with its pulley and flywheel,
// crankcase, block, heads with their cam covers and coil packs, and pan, in the proportions the 3D model draws them
// (piston-engine.ts, systems/sump.ts; tests/packaging-model.test.ts holds the two together), without manifolds,
// turbochargers or ancillaries. That makes it a lower bound: an engine that does not fit by it fits by nothing. It reads
// the pan from systems/sump.ts, which brings three.js along, so the audio thread never imports it.

import { engineEnvelope, type Box3 } from '../engine/envelope.ts';
import type { Engine } from '../engine/kinematics.ts';
import { tyreRadiiM, type CarBox, type CarPoint, type CarRecord, type PlacedPart, type Vec3 } from './car.ts';
import { Metres, type Along } from '../shared/units.ts';
import type { EngineMount } from './vehicle.ts';

export {
  COIL_BORES, COVER_BORES, CRANK_END_BORES, CRANKCASE_BORES, crankFrontZMm, FLYWHEEL_FACE_BORES, flywheelRadiusMm, HEAD_BORES,
  HEAD_HALF_WIDTH_BORES, PULLEY_FACE_BORES, TIMING_COVER_BORES,
} from '../engine/envelope.ts';
export type { Box3 };

/** The engine's core in its own frame, metres, origin at the crankshaft's front end: engineEnvelope with its own sump. */
export const engineCoreBox = (engine: Engine): Box3 & Along<'engine'> => engineEnvelope(engine);

/** An engine-frame vector along the car's axes, still from the engine's origin: the inverse of carToEngine (mount.ts). */
export function engineToCar(mount: EngineMount, [x, y, z]: Vec3 & Along<'engine'>): Vec3 & Along<'car'> {
  switch (mount.front) {
    case 'forward':
      return [z, x, y];
    case 'rearward':
      return [-z, -x, y];
    case 'right':
      return [x, -z, y];
    case 'left':
      return [-x, z, y];
  }
}

/** @source vehicle/numerics */
const corners = (box: Box3): Vec3[] =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [(i & 1 ? box.max : box.min)[0], (i & 2 ? box.max : box.min)[1], (i & 4 ? box.max : box.min)[2]]);

function boundsOf(points: CarPoint[]): CarBox {
  const lo = (k: number): Metres => Metres(Math.min(...points.map((p) => p[k]!)));
  const hi = (k: number): Metres => Metres(Math.max(...points.map((p) => p[k]!)));
  return { min: [lo(0), lo(1), lo(2)], max: [hi(0), hi(1), hi(2)] };
}

const packagingOf = (car: CarRecord): NonNullable<CarRecord['packaging']> => {
  if (!car.packaging) throw new Error(`${car.id} has no packaging yet`);
  return car.packaging;
};

/** The engine's core in the car frame, turned by the record's mount and moved to its crankFront. */
export function engineBoxInCar(car: CarRecord, engine: Engine): CarBox {
  const at = packagingOf(car).crankFront;
  return boundsOf(
    corners(engineCoreBox(engine)).map((p): CarPoint => {
      const q = engineToCar(car.mount, p);
      return [Metres(q[0] + at[0]), Metres(q[1] + at[1]), Metres(q[2] + at[2])];
    }),
  );
}

export const containsPoint = (box: CarBox, p: CarPoint): boolean => [0, 1, 2].every((k) => p[k]! >= box.min[k]! && p[k]! <= box.max[k]!);

export const containsBox = (outer: CarBox, inner: CarBox): boolean => containsPoint(outer, inner.min) && containsPoint(outer, inner.max);

/**
 * Layout questions the overview's bodies and their cards both ask (stage C1d), so the picture and the words agree. A
 * radiator this far along the car from the engine (a rear engine's, in the nose) takes its hoses under the floor.
 * @source vehicle/layout-choice
 */
export const UNDERFLOOR_FROM_M = Metres(1.5);

/** The radiator is a car's length from the engine: its hoses cross the car under the floor. */
export const radiatorFarFromEngine = (car: CarRecord): boolean => {
  const p = car.packaging;
  return !!p?.radiator && Math.abs(p.radiator.at[0] - p.crankFront[0]) > UNDERFLOOR_FROM_M;
};

/** The tank sits ahead of the middle of the wheelbase (a rear-engined car's, in the nose), not under the rear seat. */
export const tankAhead = (car: CarRecord): boolean => !!car.packaging?.fuelTank && car.packaging.fuelTank[0] > -car.body.wheelbaseM / 2;

/** Does the engine fit the car's bay? The shell builds its bonnet from the same bay, so the picture agrees. */
export const fitsBay = (car: CarRecord, engine: Engine): boolean => containsBox(packagingOf(car).bay, engineBoxInCar(car, engine));

/** Where an engine leaves its car's bay: metres past each face (0 inside) and the plan it comes up through the lid in. */
export interface BayOverflow {
  fits: boolean;
  past: { front: Metres; rear: Metres; left: Metres; right: Metres; top: Metres; bottom: Metres };
  /**
   * Over this rectangle of the lid (front-axle frame, x0 < x1, y0 < y1) the engine stands above the bay's top, so it
   * comes up through the lid built from the bay (body-shell.ts cuts it open there); null when it stays under the top.
   */
  throughLid: { x0: Metres; x1: Metres; y0: Metres; y1: Metres } | null;
}

/** The diagnosis behind fitsBay, said face by face; the overview's lid is cut where it says the engine comes through. */
export function bayOverflow(car: CarRecord, engine: Engine): BayOverflow {
  const bay = packagingOf(car).bay;
  const box = engineBoxInCar(car, engine);
  const over = (a: Metres, b: Metres): Metres => Metres(Math.max(0, a - b));
  const past = {
    front: over(box.max[0], bay.max[0]),
    rear: over(bay.min[0], box.min[0]),
    left: over(box.max[1], bay.max[1]),
    right: over(bay.min[1], box.min[1]),
    top: over(box.max[2], bay.max[2]),
    bottom: over(bay.min[2], box.min[2]),
  };
  const x0 = Metres(Math.max(box.min[0], bay.min[0]));
  const x1 = Metres(Math.min(box.max[0], bay.max[0]));
  const y0 = Metres(Math.max(box.min[1], bay.min[1]));
  const y1 = Metres(Math.min(box.max[1], bay.max[1]));
  const throughLid = past.top > 0 && x0 < x1 && y0 < y1 ? { x0, x1, y0, y1 } : null;
  return { fits: Object.values(past).every((v) => v === 0), past, throughLid };
}

/** The body's outer box: nose to tail, width without mirrors, road to roof. */
export function bodyBox(car: CarRecord): CarBox {
  const d = car.dimensions;
  if (!d) throw new Error(`${car.id} has no dimensions yet`);
  return { min: [Metres(-(car.body.wheelbaseM + d.rearOverhangM)), Metres(-d.widthM / 2), Metres(0)], max: [d.frontOverhangM, Metres(d.widthM / 2), d.heightM] };
}

/** Height of the bonnet's top at x: the profile's straight line from the bonnet's front edge to the windscreen's base. */
export function bonnetZ(car: CarRecord, x: Metres): Metres {
  const d = car.dimensions;
  if (!d) throw new Error(`${car.id} has no dimensions yet`);
  const [x0, z0] = d.profile.bonnetFront;
  const [x1, z1] = d.profile.cowl;
  return Metres(z0 + ((x - x0) / (x1 - x0)) * (z1 - z0));
}

/** Every point of a placed part: two, mirrored across the centre line, for a 'both' pair. */
export const placedPoints = (part: PlacedPart): CarPoint[] => (part.side === 'both' ? [part.at, [part.at[0], Metres(-part.at[1]), part.at[2]]] : [part.at]);

/**
 * Centre of a wheel: on its axle (x = 0 at the front, −wheelbase at the rear), half the axle's track out, at the tyre's
 * rolling radius. A gearbox's output flanges and a suspension's hubs start from here.
 */
export function wheelCentre(car: Pick<CarRecord, 'body' | 'tyre'>, axle: 'front' | 'rear', side: 'left' | 'right'): CarPoint {
  const track = axle === 'front' ? car.body.trackFrontM : car.body.trackRearM;
  return [Metres(axle === 'front' ? 0 : -car.body.wheelbaseM), Metres((side === 'left' ? 1 : -1) * (track / 2)), tyreRadiiM(car)[axle]];
}
