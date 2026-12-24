// The exhaust line under a car (stage C1a; the whole-car plan, how the car goes together in 3D): from the end of the
// engine's down-pipe (after the turbine on a turbocharged engine) down under the floor, along the tunnel to the back
// and up to the record's tailpipe point, packaging.exhaustExit. The catalyst sits close behind the engine; the
// muffler sits pipeM along the line, the length the sound's synthesis is tuned to (ExhaustDef.pipeM), when the line
// has room for it there, and otherwise in its usual place under the back of the car. The card says where the two
// lengths part.
//
// An engine over the tailpipes (a rear engine, stage C1d) leaves no floor to run along: the line goes back beside the
// engine's bottom, and the muffler lies across the car between the engine and the tailpipes, as on a 911.
//
// Front-axle frame (car.ts), metres; the scene's axes are (y, z, x)·10. The heights, the radii and where the line
// turns are typical, not measured: no record gives them.

import * as THREE from 'three';
import type { CarPoint, CarRecord, Vec3 } from '../../vehicle/car.ts';
import { placedPoints, type Box3 } from '../../vehicle/packaging.ts';
import { fromScene, toScene } from './car-frame.ts';
import { SimpleModel } from './simple-model.ts';

/** Sizes of the line, m: typical of a car of this size. */
export const EXHAUST = {
  /** Pipe radius. */
  pipeR: 0.028,
  /** Pipe centre above the ground clearance: the pipe sits in the floor's tunnel. */
  aboveClearance: 0.05,
  /** The catalyst: how far along the line its middle is, its length and radius. */
  catalystS: 0.35,
  catalystLength: 0.3,
  catalystR: 0.06,
  /** The muffler's length, half width and half height. */
  mufflerLength: 0.5,
  mufflerHalfWidth: 0.2,
  mufflerHalfHeight: 0.1,
  /** The muffler's middle at least this far ahead of the tailpipe, along the line. */
  tailRoom: 0.45,
  /** A muffler lying across the car behind a rear engine: its length across, half depth along the car, half height. */
  acrossLength: 0.6,
  acrossHalfDepth: 0.11,
  /** A line shorter than this along the car, from the down-pipe to the tailpipe, has its engine over the tailpipes. */
  overTailM: 1.2,
} as const;

/** The least room under a can of the line above the car's ground clearance, m. */
const FLOOR_GAP_M = 0.01;

/** The line as the scene draws it, in the front-axle frame. */
export interface ExhaustRoute {
  /** Points the pipe's curve passes through, from the down-pipe's end to the tailpipe point. */
  points: Vec3[];
  /** The curve through them, scene units. */
  curve: THREE.CatmullRomCurve3;
  lengthM: number;
  catalyst: { s: number; at: Vec3 };
  /**
   * alongPipe: at pipeM along the line, as the synthesis has it; false: in its usual place, which the line leaves.
   * across: lying across the car behind a rear engine, not along the line.
   */
  muffler: { s: number; at: Vec3; alongPipe: boolean; across?: boolean };
  /** Further tailpipe points of a pair ('both'), each with a short pipe from the muffler. */
  tails: Vec3[];
  /** Where the line runs along the floor's tunnel: its centre's y and height, front-axle frame. */
  tunnel: { y: number; z: number };
  /** The car's ground clearance: nothing of the line hangs lower. */
  floorM: number;
}

/**
 * Routes the line from `start` (the down-pipe's end, front-axle frame) to the record's tailpipe point. `pipeM` is the
 * synthesis's collector-to-muffler length; `engine`, the engine's box in the car, keeps the cans of a line under a
 * rear engine beside it.
 */
export function exhaustRoute(car: CarRecord, start: Vec3, pipeM: number, engine?: Box3): ExhaustRoute {
  const d = car.dimensions;
  const p = car.packaging;
  if (!d || !p) throw new Error(`${car.id} has no dimensions and packaging yet`);
  const [end, ...others] = placedPoints(p.exhaustExit) as [CarPoint, ...CarPoint[]];
  if (start[0] - end[0] < EXHAUST.overTailM) return overTailRoute(car, start, end, others, engine);
  const under = d.groundClearanceM + EXHAUST.aboveClearance;
  const rearAxle = -car.body.wheelbaseM;
  // Down from the down-pipe, over to the tunnel, back along it to behind the rear axle, then up to the tailpipe.
  const down = Math.max(under, Math.min(start[2] - 0.12, under + 0.12));
  const tunnelY = end[1];
  const points: Vec3[] = [
    start,
    [start[0] - 0.06, start[1], down],
    [start[0] - 0.4, (start[1] + tunnelY) / 2, under],
    [start[0] - 0.8, tunnelY, under],
  ];
  const behindAxle = Math.max(end[0] + 0.5, rearAxle - 0.25);
  if (behindAxle < start[0] - 1.0) points.push([behindAxle, tunnelY, under]);
  points.push([end[0] + 0.2, tunnelY, (under + end[2]) / 2], end);
  const curve = new THREE.CatmullRomCurve3(
    points.map((q) => toScene(q)),
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 400;
  const lengthM = curve.getLength() / 10;
  const at = (s: number): Vec3 => fromScene(curve.getPointAt(Math.min(1, Math.max(0, s / lengthM))));
  const catalystS = Math.min(EXHAUST.catalystS, lengthM * 0.25);
  const lastMuffler = lengthM - EXHAUST.tailRoom;
  const alongPipe = pipeM + EXHAUST.mufflerLength / 2 <= lastMuffler && pipeM - EXHAUST.mufflerLength / 2 > catalystS + EXHAUST.catalystLength / 2;
  const mufflerS = alongPipe ? pipeM : lastMuffler;
  return {
    points,
    curve,
    lengthM,
    catalyst: { s: catalystS, at: at(catalystS) },
    muffler: { s: mufflerS, at: at(mufflerS), alongPipe },
    tails: others,
    tunnel: { y: tunnelY, z: under },
    floorM: d.groundClearanceM,
  };
}

/**
 * The line of an engine over its tailpipes: down from the down-pipe, back along the engine's side below it (clear of
 * its box, so the catalyst does not sit in the engine), into a muffler lying across the car just ahead of the
 * tailpipes, and out to them. Nothing runs under the floor, so there is no tunnel.
 */
function overTailRoute(car: CarRecord, start: Vec3, end: Vec3, others: Vec3[], engine?: Box3): ExhaustRoute {
  const d = car.dimensions!;
  const under = d.groundClearanceM + EXHAUST.aboveClearance;
  const down = Math.max(under, Math.min(start[2] - 0.12, under + 0.12));
  // The muffler's front face a hand ahead of the tailpipes, its bottom just over the ground clearance.
  const mufflerX = end[0] + 0.03 + EXHAUST.acrossHalfDepth;
  const mufflerZ = d.groundClearanceM + FLOOR_GAP_M + EXHAUST.mufflerHalfHeight;
  const mufflerY = (end[1] + others.reduce((sum, q) => sum + q[1], 0)) / (1 + others.length);
  const side = Math.sign(start[1] - mufflerY) || 1;
  const inlet: Vec3 = [mufflerX, mufflerY + side * Math.min(Math.abs(start[1] - mufflerY), EXHAUST.acrossLength / 2 - 0.06), mufflerZ];
  const halfY = engine ? Math.max(Math.abs(engine.min[1]), Math.abs(engine.max[1])) : 0;
  const runY = side * Math.max(Math.abs(start[1]), halfY + EXHAUST.catalystR + FLOOR_GAP_M);
  const points: Vec3[] = [
    start,
    [start[0] - 0.06, start[1], down],
    [(start[0] + mufflerX) / 2 + 0.05, runY, under],
    [mufflerX + EXHAUST.acrossHalfDepth + 0.06, inlet[1], mufflerZ],
    inlet,
    [mufflerX, end[1], (mufflerZ + end[2]) / 2],
    end,
  ];
  const curve = new THREE.CatmullRomCurve3(
    points.map((q) => toScene(q)),
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 400;
  const lengthM = curve.getLength() / 10;
  const at = (s: number): Vec3 => fromScene(curve.getPointAt(Math.min(1, Math.max(0, s / lengthM))));
  // Where along the line the muffler starts: the length of the line up to its inlet.
  const toInlet = new THREE.CatmullRomCurve3(points.slice(0, 5).map((q) => toScene(q)), false, 'centripetal').getLength() / 10;
  const catalystS = Math.min(EXHAUST.catalystS, toInlet * 0.5);
  return {
    points,
    curve,
    lengthM,
    catalyst: { s: catalystS, at: at(catalystS) },
    muffler: { s: Math.min(toInlet, lengthM), at: [mufflerX, mufflerY, mufflerZ], alongPipe: false, across: true },
    tails: others,
    tunnel: { y: start[1], z: under },
    floorM: d.groundClearanceM,
  };
}

/** The top of the muffler as the line draws it, raised off the floor as `along` raises it, m. */
export function mufflerTopZ(route: ExhaustRoute): number {
  const h = EXHAUST.mufflerHalfHeight;
  const z = route.muffler.at[2];
  return (route.muffler.across ? z : Math.max(z, route.floorM + FLOOR_GAP_M + h)) + h;
}

/**
 * A body of revolution or an oval box lying along the curve at `s`, raised where it would hang under the car's ground
 * clearance: a can is fatter than its pipe, and it tucks up into the floor instead of hanging below the car.
 */
function along(curve: THREE.CatmullRomCurve3, lengthM: number, s: number, geometry: THREE.BufferGeometry, halfHeightM: number, floorM: number): THREE.BufferGeometry {
  const u = Math.min(1, Math.max(0, s / lengthM));
  const tangent = curve.getTangentAt(u);
  // Level along the floor: the body lies flat even where the line climbs.
  const flat = new THREE.Vector3(tangent.x, 0, tangent.z);
  if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), flat.normalize()));
  const at = curve.getPointAt(u);
  at.y += Math.max(0, floorM + FLOOR_GAP_M - (at.y / 10 - halfHeightM)) * 10;
  geometry.translate(...at.toArray());
  return geometry;
}

/** An ellipse of half sizes (a, b) extruded along Z over `length`, centred. */
function ovalBox(a: number, b: number, length: number): THREE.BufferGeometry {
  const shape = new THREE.Shape().absellipse(0, 0, a, b, 0, Math.PI * 2, false, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 24 });
  g.translate(0, 0, -length / 2);
  return g;
}

/** A muffler lying across the car with its middle at `at`, front-axle frame: an oval box along the scene's x. */
function acrossBox(at: Vec3): THREE.BufferGeometry {
  const g = ovalBox(EXHAUST.acrossHalfDepth * 10, EXHAUST.mufflerHalfHeight * 10, EXHAUST.acrossLength * 10);
  g.rotateY(Math.PI / 2);
  g.translate(...toScene(at).toArray());
  return g;
}

/** The exhaust line in the front-axle frame, scene units: pipe, catalyst, muffler and the tailpipes. */
export class ExhaustModel extends SimpleModel {
  readonly route: ExhaustRoute;

  constructor(route: ExhaustRoute, highlight: THREE.ColorRepresentation) {
    super(highlight);
    this.route = route;
    const { curve, lengthM } = route;
    const steel = this.material('#b9b3a8', 0.85, 0.38);
    const pipe = new THREE.TubeGeometry(curve, Math.max(64, Math.round(lengthM * 40)), EXHAUST.pipeR * 10, 12, false);
    this.solid(pipe, steel, 'car.exhaust-pipe');
    const can = this.material('#8f8a82', 0.8, 0.45);
    const catalyst = along(curve, lengthM, route.catalyst.s, ovalBox(EXHAUST.catalystR * 10, EXHAUST.catalystR * 10, EXHAUST.catalystLength * 10), EXHAUST.catalystR, route.floorM);
    this.shell(catalyst, can, this.glass('#d9cfc0', 0.06, 0.42), 'car.catalyst');
    const box = route.muffler.across
      ? acrossBox(route.muffler.at)
      : along(curve, lengthM, route.muffler.s, ovalBox(EXHAUST.mufflerHalfWidth * 10, EXHAUST.mufflerHalfHeight * 10, EXHAUST.mufflerLength * 10), EXHAUST.mufflerHalfHeight, route.floorM);
    this.shell(box, can, this.glass('#d9cfc0', 0.06, 0.42), 'car.muffler');
    // A pair's second tailpipe leaves the muffler for its own side.
    const from = toScene(route.muffler.at);
    for (const tail of route.tails) {
      const to = toScene(tail);
      const bend = from.clone().lerp(to, 0.5).setX(to.x);
      this.solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, bend, to], false, 'centripetal'), 24, EXHAUST.pipeR * 10, 12, false), steel, 'car.exhaust-pipe');
    }
  }
}
