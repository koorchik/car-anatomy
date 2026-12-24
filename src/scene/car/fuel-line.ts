// The fuel line from the tank to the engine (stage C8d; the whole-car plan, stage C8 and the overview's radiator,
// intercooler and tank). The fuel layer of the engine's page (systems/routes-fuel.ts) brings its feed in from an open
// stub behind the block, where in a car the gearbox's bellhousing stands; so the car's line ends where that feed meets
// the engine's own fuel system instead: the inlet of the high-pressure pump, the end of the rail, the carburettor's
// lift pump (fuelAnchor). From there the line runs the way real feed lines do: off the pump module on the tank's top,
// over the tank's edge, along the floor beside the tunnel, over the rear axle if the engine is behind it, and up the
// bulkhead or beside the engine to its inlet (behind the front axle, when the inlet stands ahead of it).
//
// With the engine (or the fuel) in focus the line carries the fuel layer's dashes in the layer's colour, standing still:
// the car stands with its engine off, and so does its pump.
//
// Front-axle frame (car.ts), metres; scene = (y, z, x)·10. The line's bore and its path are typical, not measured.

import * as THREE from 'three';
import type { Vec3 } from '../../vehicle/car.ts';
import type { Box3 } from '../../vehicle/packaging.ts';
import { flowMaterial, type FlowMaterial } from '../systems/flow-material.ts';
import type { LayerPlan } from '../systems/route.ts';
import { LAYER_STYLES } from '../systems/styles.ts';
import { ANCILLARY, FuelTankModel, type HoseEnd, type TankTunnel } from './ancillaries.ts';
import { toScene } from './car-frame.ts';
import type { PartKey } from '../part-keys.ts';

/** The line's outer radius, m: a 10 mm line, a little thicker than the bare 8 mm pipe, so a phone shows it. */
export const FUEL_LINE_R = 0.005;

/** How far out of its inlet the line leaves straight, m. */
const LEAD_M = 0.04;
/** Room between the line and the engine's box, or the coolant lane beside a distant engine, m. */
const SIDE_ROOM_M = 0.06;
/** How far outboard of the coolant hoses' lane the line runs beside a distant engine, m. */
const PAST_COOLANT_M = 0.045;
/** Across the car from the exhaust's tunnel, m: the line runs beside the tunnel, not in it. */
const BESIDE_TUNNEL_M = 0.2;
/** How far in from the tank's side its pump module stands at the most, m. */
const OUTLET_IN_M = 0.1;
/** How far ahead of the bay's rear wall, on the engine's side, a transverse engine's line climbs it, m. */
const BULKHEAD_ROOM_M = 0.03;
/** How far ahead of the axle's line the line stays at the crossing height: as the coolant hoses (ancillaries.ts). */
const AXLE_PASS_AHEAD_M = 0.3;
/** Room between the line and an exhaust pipe it hops over, m. */
const HOP_ROOM_M = 0.012;

/**
 * Where the engine's feed ends: the last point of the fuel layer's first feed route (the pump's inlet, the rail's
 * end), in the plan's frame (the engine's mounted frame, scene units). Null when the layer has no feed.
 */
export function fuelInlet(plan: LayerPlan): THREE.Vector3 | null {
  const feed = plan.routes.find((r) => r.part === 'fuel-line' && r.channel === 'feed' && r.points.length >= 2);
  return feed ? feed.points[feed.points.length - 1]!.clone() : null;
}

/** What the line goes round on its way, front-axle frame. */
export interface FuelLineSpace {
  /** The engine's box (packaging.ts engineBoxInCar). */
  engine: Box3;
  /** Height of the line's run under the floor. */
  laneZ: number;
  /** The exhaust's tunnel under the tank: its centre across the car. */
  tunnelY: number;
  /** A transverse engine's bulkhead, the bay's wall towards the cabin: the line climbs it at this x. Null for a
   * longitudinal engine, beside which it climbs. */
  bulkheadX: number | null;
  /** The rear axle the line passes over when the engine is behind it: its line and the crossing height. */
  axle: { x: number; passZ: number } | null;
  /** The coolant hoses' lane beside a distant engine, across the car: the line keeps outboard of it. */
  coolantY: number | null;
  /**
   * The exhaust's centreline, densely sampled, and its pipe's radius: where it crosses the line's lane under the floor
   * (a down-pipe on the far side of a longitudinal engine, stage C8a) the line hops over it.
   */
  exhaust?: { points: readonly Vec3[]; radius: number };
}

/**
 * A hop over the exhaust where it crosses the lane at (laneY, laneZ) between `from` and `to` (along `toward`), as four
 * points; none when it does not cross there.
 */
function hopOverExhaust(exhaust: FuelLineSpace['exhaust'], laneY: number, laneZ: number, from: number, to: number, toward: number): Vec3[] {
  if (!exhaust) return [];
  const reach = exhaust.radius + FUEL_LINE_R + HOP_ROOM_M;
  const ramp = 0.1;
  const hits = exhaust.points.filter(
    (p) => Math.abs(p[1] - laneY) < reach && Math.abs(p[2] - laneZ) < reach && (p[0] - from) * toward > ramp && (to - p[0]) * toward > ramp,
  );
  if (!hits.length) return [];
  const xs = hits.map((p) => p[0]);
  const [a, b] = toward > 0 ? [Math.min(...xs), Math.max(...xs)] : [Math.max(...xs), Math.min(...xs)];
  const z = Math.max(...hits.map((p) => p[2])) + reach;
  return [
    [a - toward * ramp, laneY, laneZ],
    [a - toward * 0.02, laneY, z],
    [b + toward * 0.02, laneY, z],
    [b + toward * ramp, laneY, laneZ],
  ];
}

/** The tank's top, where the pump module sits, nearer the engine's end and beside the tunnel: the line's start. */
export function tankOutlet(tank: Vec3, engineX: number, y: number): Vec3 {
  const { height, depth } = ANCILLARY.fuelTank;
  const toward = Math.sign(engineX - tank[0]) || 1;
  return [tank[0] + toward * (depth / 2 - 0.08), y, tank[2] + height / 2];
}

/**
 * The line's path, tank first, inlet last: up off the pump module, over the tank's edge nearer the engine, down to the
 * lane under the floor beside the tunnel, along it, over the rear axle if the engine is behind it, then up the
 * bulkhead (a transverse engine) or beside the engine (a longitudinal one), across above the inlet and down into it
 * along `inlet.out` reversed. The pump the inlet belongs to is the fuel layer's, not drawn in the car: coming from
 * above keeps the line off the pipes round it.
 */
export function fuelLineRoute(tank: Vec3, inlet: HoseEnd, space: FuelLineSpace): Vec3[] {
  const { engine, laneZ, axle, bulkheadX } = space;
  const e = inlet.at;
  const lead: Vec3 = [e[0] + inlet.out[0] * LEAD_M, e[1] + inlet.out[1] * LEAD_M, e[2] + inlet.out[2] * LEAD_M];
  // The line keeps to its inlet's side: of the tunnel under a transverse engine's floor, of the car beside a
  // longitudinal engine.
  const side = Math.sign(e[1] - (bulkheadX !== null ? space.tunnelY : 0)) || 1;
  const engineX = (engine.min[0] + engine.max[0]) / 2;
  const toward = Math.sign(engineX - tank[0]) || 1;
  const { width, height, depth } = ANCILLARY.fuelTank;
  // Beside a longitudinal engine the line climbs outside its box, outboard of the coolant hoses that run there too.
  const besideY = side * Math.max(Math.abs(side > 0 ? engine.max[1] : engine.min[1]) + SIDE_ROOM_M, space.coolantY !== null ? Math.abs(space.coolantY) + PAST_COOLANT_M : 0);
  const laneY = bulkheadX !== null ? space.tunnelY + side * BESIDE_TUNNEL_M : besideY;
  // The pump module stands on the tank, as near the lane's side as the tank's top allows.
  const outletY = Math.abs(laneY - tank[1]) > width / 2 - OUTLET_IN_M ? tank[1] + side * (width / 2 - OUTLET_IN_M) : laneY;
  const outlet = tankOutlet(tank, engineX, outletY);
  const top = tank[2] + height / 2 + 0.04;
  const edge = tank[0] + toward * (depth / 2 + 0.06);
  const points: Vec3[] = [outlet, [outlet[0], outletY, top], [edge, outletY, top], [edge + toward * 0.05, outletY, laneZ + 0.05], [edge + toward * 0.12, outletY, laneZ]];
  if (outletY !== laneY) points.push([edge + toward * 0.3, laneY, laneZ]);
  const runFrom = points[points.length - 1]![0];
  if (bulkheadX !== null) {
    // Into the bay under the bulkhead and up its engine side, where real feed lines run, not up the cabin's footwell.
    const climb = bulkheadX + toward * BULKHEAD_ROOM_M;
    points.push([climb - toward * 0.1, laneY, laneZ], [climb, laneY, laneZ + 0.08], [climb, laneY, lead[2] - 0.08], [climb + toward * 0.08, laneY, lead[2]]);
    // Over the bay towards the inlet, at least a little way past the bulkhead.
    const over = toward * Math.max(toward * (climb + toward * 0.16), toward * (lead[0] - toward * 0.1));
    points.push([over, lead[1], lead[2]]);
  } else {
    if (axle) {
      const ahead = axle.x - toward * AXLE_PASS_AHEAD_M;
      points.push([ahead - toward * 0.3, laneY, laneZ], [ahead - toward * 0.1, laneY, axle.passZ], [ahead, laneY, axle.passZ], [axle.x + toward * AXLE_PASS_AHEAD_M, laneY, axle.passZ]);
    } else if (toward > 0 && lead[0] - 0.35 > -AXLE_PASS_AHEAD_M) {
      // An inlet ahead of the front axle (the WRX STI's boxer stands in front of it): the axle's subframe and anti-roll
      // bar stand at the floor run's height, so the line climbs behind them, inside the bay, and runs on forward beside
      // the engine just under the inlet's height, as it does over a rear axle. Only a line running forward meets the
      // front axle (x = 0): from a front tank to an engine ahead of the rear axle (a mid engine) it never does.
      const climb = -AXLE_PASS_AHEAD_M;
      points.push(...hopOverExhaust(space.exhaust, laneY, laneZ, runFrom, climb - 0.2, toward));
      points.push([climb - 0.2, laneY, laneZ], [climb, laneY, lead[2] - 0.06]);
    } else {
      points.push(...hopOverExhaust(space.exhaust, laneY, laneZ, runFrom, lead[0] - toward * 0.35, toward));
      points.push([lead[0] - toward * 0.35, laneY, laneZ], [lead[0] - toward * 0.15, laneY, laneZ + 0.06]);
    }
    // Up beside the engine to the inlet's height, then across to it.
    points.push([lead[0], laneY, lead[2] - 0.06], [lead[0], laneY, lead[2]], [lead[0], (laneY + lead[1]) / 2, lead[2]]);
  }
  points.push(lead, e);
  return points;
}

/** Length of a path. */
const pathLength = (points: THREE.Vector3[]): number => points.reduce((sum, p, i) => (i ? sum + p.distanceTo(points[i - 1]!) : 0), 0);

/** Corner radius of the line's bends, m: a bent steel pipe's. */
const BEND_R_M = 0.04;

/**
 * The polyline with each corner rounded by a short curve inside it, sampled densely: a spline through the corners
 * themselves would overshoot them, and dip under the floor at the drop to its lane.
 */
export function roundedPath(points: Vec3[], radius = BEND_R_M): Vec3[] {
  const v = points.map((p) => new THREE.Vector3(...p));
  const out: THREE.Vector3[] = [v[0]!];
  for (let i = 1; i < v.length - 1; i++) {
    const prev = v[i - 1]!;
    const here = v[i]!;
    const next = v[i + 1]!;
    const r = Math.min(radius, here.distanceTo(prev) / 2, here.distanceTo(next) / 2);
    if (r < 1e-6) continue;
    const a = here.clone().add(prev.clone().sub(here).setLength(r));
    const b = here.clone().add(next.clone().sub(here).setLength(r));
    const bend = new THREE.QuadraticBezierCurve3(a, here, b);
    for (let k = 0; k <= 6; k++) out.push(bend.getPoint(k / 6));
  }
  out.push(v[v.length - 1]!);
  return out.filter((p, i) => i === 0 || p.distanceToSquared(out[i - 1]!) > 1e-12).map((p): Vec3 => [p.x, p.y, p.z]);
}

/**
 * The tank and the line from it to the engine: one model, one system. The line is a plain dark pipe in the overview;
 * with the engine or the fuel in focus it wears the fuel layer's dashes. A ghost fades only the model's own materials,
 * so the dashed line stays whole while the tank fades with the rest of the car round the engine.
 */
export class FuelSystemModel extends FuelTankModel {
  /** The line's path, front-axle frame, tank first: what the tests hold against the tank and the engine's inlet. */
  readonly route: Vec3[];
  readonly line: THREE.Mesh;
  private readonly plain: THREE.MeshStandardMaterial;
  private readonly flow: FlowMaterial;
  private flowing = false;

  constructor(at: Vec3, highlight: THREE.ColorRepresentation, tunnels: readonly TankTunnel[], part: PartKey, route: Vec3[]) {
    super(at, highlight, tunnels, part);
    this.route = route;
    const points = roundedPath(route).map((p) => toScene(p));
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const length = pathLength(points);
    const tube = new THREE.TubeGeometry(curve, Math.min(400, Math.max(40, Math.round(length / 0.05))), FUEL_LINE_R * 10, 8, false);
    // The dashes run from the tank to the engine: the distance along the line, scene units, and one channel.
    const uv = tube.getAttribute('uv');
    const along = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) along[i] = uv.getX(i) * length;
    tube.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
    tube.setAttribute('aChannel', new THREE.Float32BufferAttribute(new Float32Array(uv.count), 1));
    this.plain = this.material('#2a2f33', 0.4, 0.5);
    this.line = this.solid(tube, this.plain, 'car.fuel-line');
    const style = LAYER_STYLES.fuel;
    this.flow = flowMaterial(style.color, style.hotColor, style.period);
    // Level as the engine page's line with fuel standing in it, brighter: here the line alone carries the layer.
    this.flow.channels[1] = 0.6;
  }

  /** The fuel layer's dashes on the line, or the plain pipe. */
  setFlow(on: boolean): void {
    this.flowing = on;
    this.line.material = on ? this.flow.material : this.plain;
  }

  get showingFlow(): boolean {
    return this.flowing;
  }

  override dispose(): void {
    super.dispose();
    this.flow.material.dispose();
  }
}
