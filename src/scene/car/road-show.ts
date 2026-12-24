// What steps 7 to 9 of «How a car works» draw on and round a car on the road (src/ui/how/road.ts), each made from the
// recorded run it is shown with (src/vehicle/road-record.ts):
//   - the run's own hump across the road, and the marks a stop is measured by, in the road's look;
//   - the force pairs at the driven wheels' patches: the road's push on the car and the wheel's push on the road;
//   - a chalk mark on a tyre, which draws out into an arc as the wheel turns, as on a photograph, and stands with it;
//   - two traces of light, the ways of a wheel and of the body over it.
// Everything here is outside the framing and picking. Scene frame: x the car's left, y up, z ahead, 1 unit = 100 mm.

import * as THREE from 'three';
import { type Metres, type Radians, type SceneUnits, Seconds } from '../../shared/units.ts';
import { EventRoad, type PathEvents } from '../../suspension/road.ts';
import { newRoadMoment, roadDuration, sampleRoad, type RoadMoment, type RoadRecord } from '../../vehicle/road-record.ts';
import { RL, RR } from '../../vehicle/wheel-bus.ts';
import { arrowHeadGeometry, arrowShaftGeometry, Arrows, inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { LIGHT_TRACE, OVERLAY_WHITE, POWER, ROAD_PUSH, SUSPENSION_FORCE } from '../palette.ts';
import { ROAD } from './road-model.ts';
import { RibbonBuilder, ROAD_COLOURS, ROAD_UNIT } from './road-look.ts';
import type { RoadPose } from './road-pose.ts';

// ---------------------------------------------------------------------------------------------------------------
// On the road

/** The hump's stripes along the road and the steps it is drawn in, m; how far it reaches over the asphalt [illustration]. */
const HUMP = { stripeM: 0.5, stepM: 0.05, dark: ROAD_COLOURS.chequerDark, light: '#e8b53a' } as const;

/** What stands on the road of a run, across the car's lane and the next one, at its own places along the road; null on a flat road. */
export function humpGeometry(paths: PathEvents | undefined): THREE.BufferGeometry | null {
  if (!paths?.left.length) return null;
  const road = new EventRoad(paths.left);
  const b = new RibbonBuilder();
  for (const e of paths.left) {
    if (e.kind !== 'bump') throw new Error(`A road event the route does not draw: ${e.kind}`);
    const steps = Math.round(e.lengthM / HUMP.stepM);
    const stripes = Math.round((2 * ROAD.laneM) / HUMP.stripeM);
    for (let s = 0; s < stripes; s++) {
      // The car's lane has its middle at 0 and the other one to the left of it.
      const right = -ROAD.laneM / 2 + s * HUMP.stripeM;
      b.set('paint', s % 2 ? HUMP.dark : HUMP.light);
      let before: [number, number] | null = null;
      for (let i = 0; i <= steps; i++) {
        const x = e.atM + (e.lengthM * i) / steps;
        const now: [number, number] = [b.vertex(x, right + HUMP.stripeM, road.heightAt(x)), b.vertex(x, right, road.heightAt(x))];
        if (before) b.quad(before[0], before[1], now[0], now[1]);
        before = now;
      }
    }
  }
  const g = b.build();
  g.computeVertexNormals();
  return g;
}

/** The marks of a stop, m: a line across the lane where the brake went down, and beside the car a tick every metre on, a long one every fifth. */
const MARKS = { long: 5, lineM: 0.25, tickM: 0.08, tickFrom: 0.98, tickTo: 1.25, longTo: 1.65, onSnow: '#33464f' } as const;

/** `from`: where the front axle was when the brake went down; `to`: as far as ticks are drawn; `previous`: the stop before, from there. */
export function stopMarks(from: Metres, to: Metres, previous: Metres | null, snow: boolean): THREE.BufferGeometry {
  const b = new RibbonBuilder().set('paint', snow ? MARKS.onSnow : ROAD_COLOURS.paint);
  const across = (at: number, left: number, right: number, width: number): void => {
    b.quad(b.vertex(at - width / 2, left), b.vertex(at - width / 2, right), b.vertex(at + width / 2, left), b.vertex(at + width / 2, right));
  };
  const half = ROAD.laneM / 2 - ROAD.lineM;
  across(from, half, -half, MARKS.lineM);
  for (let m = 1; m <= to; m++) across(from + m, m % MARKS.long ? MARKS.tickTo : MARKS.longTo, MARKS.tickFrom, MARKS.tickM);
  if (previous !== null) {
    b.set('paint', POWER);
    across(from + previous, half, -half, MARKS.lineM);
  }
  return b.build();
}

// ---------------------------------------------------------------------------------------------------------------
// The force pairs

/** Scene units of an arrow a newton, its width, its height over the road, and how quickly it follows the force, 1/s [our choice]. */
const PUSH = { perN: 0.0032, width: 0.2, y: 0.32, rate: 14 } as const;

/** At each rear patch the road's push on the car, ahead, and as long a push of the wheel on the road, back. */
export class PushArrows {
  readonly group = new THREE.Group();
  private readonly arrows: Arrows;
  private readonly material = overlayMaterial(OVERLAY_WHITE);
  private readonly geometries = [arrowShaftGeometry(), arrowHeadGeometry()] as const;
  private readonly at: ReadonlyArray<{ wheel: number; x: number; z: number }>;
  private readonly force = [0, 0];

  /** `outside`: how far the tyre's outer face stands from the middle of its patch. */
  constructor(pose: RoadPose, outside: SceneUnits) {
    this.at = [RL, RR].map((wheel) => {
      const p = pose.patches[wheel]!;
      return { wheel, x: p.x + Math.sign(p.x) * outside, z: p.z };
    });
    this.arrows = new Arrows(...this.geometries, this.material, [SUSPENSION_FORCE.tyre, ROAD_PUSH, SUSPENSION_FORCE.tyre, ROAD_PUSH], [PUSH.width, PUSH.width, PUSH.width, PUSH.width]);
    this.group.add(this.arrows.shafts, this.arrows.heads);
  }

  /** The forces of a moment, `dt` s of the shown time after the last one; null lets them go at once. */
  update(m: RoadMoment | null, dt: number): void {
    this.at.forEach(({ wheel, x, z }, i) => {
      this.force[i] = m ? this.force[i]! + (m.fx[wheel]! - this.force[i]!) * Math.min(1, PUSH.rate * dt) : 0;
      const length = this.force[i]! * PUSH.perN;
      this.arrows.set(2 * i, x, PUSH.y, z, 0, 0, length);
      this.arrows.set(2 * i + 1, x, PUSH.y, z, 0, 0, -length);
    });
    this.arrows.commit();
    this.group.visible = m !== null;
  }

  /** Length of the arrow of a wheel's push now, scene units, for the test. */
  get lengths(): readonly number[] {
    return this.force.map((n) => n * PUSH.perN);
  }

  dispose(): void {
    this.arrows.dispose();
    this.material.dispose();
    for (const g of this.geometries) g.dispose();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The mark on a tyre

/** The mark's share of the tyre's radius, how far it stands off the sidewall, its own length, rad, and the picture's exposure, s. */
const CHALK = { inner: 0.78, outer: 0.9, off: 0.04, restRad: 0.22, exposureS: 1 / 30, segments: 120 } as const;

/** The mark's paint. A shader goes with the last material that uses it: one kept keeps it for the next mark (road.ts). */
export const chalkMaterial = (): THREE.Material => new THREE.MeshBasicMaterial({ color: OVERLAY_WHITE, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });

/** A chalk mark on a tyre's outer side: short while the wheel stands, drawn out along its turning while it spins. */
export class ChalkMark {
  private readonly mesh: THREE.Mesh;

  constructor(tyre: THREE.Mesh) {
    tyre.geometry.boundingBox ?? tyre.geometry.computeBoundingBox();
    const box = tyre.geometry.boundingBox!;
    const r = box.max.y;
    const x = box.max.x + CHALK.off;
    const pos: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= CHALK.segments; i++) {
      // From the mark's leading edge back against the turning, which goes from the top (+y) to the front (+z).
      const a = -(2 * Math.PI * i) / CHALK.segments;
      for (const share of [CHALK.inner, CHALK.outer]) pos.push(x, Math.cos(a) * r * share, Math.sin(a) * r * share);
      if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    this.mesh = inert(new THREE.Mesh(outOfFrame(g), chalkMaterial()), ON_TOP + 70);
    this.mesh.userData.noFit = true;
    tyre.add(this.mesh);
    this.turn(0);
  }

  /** The mark of a wheel that turns `omega` rad of the shown time's second. */
  turn(omega: number): void {
    const arc = this.arc(omega);
    this.mesh.geometry.setDrawRange(0, 6 * Math.max(1, Math.round((arc / (2 * Math.PI)) * CHALK.segments)));
    // As much chalk over a longer way.
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.35, 0.95 * Math.sqrt(CHALK.restRad / arc));
  }

  private arc(omega: number): Radians {
    return Math.min(2 * Math.PI, CHALK.restRad + Math.abs(omega) * CHALK.exposureS) as Radians;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The traces of light

/** Seconds between the points of a trace, and half its thickness, scene units. */
const TRACE = { stepS: Seconds(0.01), half: 0.07 } as const;

/** The light of a trace; kept as chalkMaterial() is. */
export const traceMaterial = (colour: string): THREE.Material => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });

/**
 * The way of a point of the car over a run, drawn up to the moment shown and staying where it was drawn as the car goes
 * on: a thin square tube in the road's own place (its group moves with the road).
 */
export class LightTrace {
  readonly mesh: THREE.Mesh;
  private readonly from: Seconds;
  private readonly points: number;

  /** `height`: of the point over the road at a moment, scene units; `x`: of the trace; `ahead`: of the centre of mass, m. */
  constructor(record: RoadRecord, from: Seconds, x: number, ahead: Metres, height: (m: RoadMoment) => SceneUnits, colour: string) {
    this.from = from;
    this.points = Math.floor((roadDuration(record) - from) / TRACE.stepS) + 1;
    const m = newRoadMoment(record);
    const pos = new Float32Array(this.points * 12);
    const index: number[] = [];
    const h = TRACE.half;
    for (let i = 0; i < this.points; i++) {
      sampleRoad(record, (from + i * TRACE.stepS) as Seconds, m);
      const y = height(m);
      const z = (m.distance + ahead) * ROAD_UNIT;
      pos.set([x - h, y - h, z, x + h, y - h, z, x + h, y + h, z, x - h, y + h, z], i * 12);
      if (!i) continue;
      const a = (i - 1) * 4;
      for (let k = 0; k < 4; k++) {
        const l = (k + 1) % 4;
        index.push(a + k, a + l, a + 4 + k, a + l, a + 4 + l, a + 4 + k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(index);
    this.mesh = inert(new THREE.Mesh(outOfFrame(g), traceMaterial(colour)), ON_TOP + 70);
    this.show(from);
  }

  /** Draws the way made up to `t`. */
  show(t: Seconds): void {
    const made = Math.min(this.points - 1, Math.max(0, Math.floor((t - this.from) / TRACE.stepS)));
    this.mesh.geometry.setDrawRange(0, made * 24);
    this.mesh.visible = made > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** The traces of a wheel's hub and of the body over it, `x` scene units to the car's left, `hub` and `body` high at rest. */
export function wheelTraces(record: RoadRecord, from: Seconds, pose: RoadPose, wheel: number, at: { x: number; hub: number; body: number }): LightTrace[] {
  const ahead = record.axleX[wheel < 2 ? 0 : 1];
  const rise = (m: RoadMoment): number => pose.rise(record, m, wheel);
  return [
    new LightTrace(record, from, at.x, ahead, (m) => (at.hub + rise(m) + m.travel[wheel]! * ROAD_UNIT) as SceneUnits, LIGHT_TRACE.wheel),
    new LightTrace(record, from, at.x, ahead, (m) => (at.body + rise(m)) as SceneUnits, LIGHT_TRACE.body),
  ];
}
