// What the scene «Wheel on a ramp» stands round the page's car (stage V8b): a strip of road and on it a 20° ramp under
// the left wheels, as the one the ramp travel index is measured on. White lines across the ramp are the index itself, one
// each hundred: where the front wheel stands on it is what the car is worth. The car stays where the camera frames it and
// the road moves under it. Beside it, a bar at every wheel for the load the wheel carries (WheelBars).
//
// Scene of the layouts' model (train.ts): forward is −Z, x to the right, the origin on the road under the wheelbase's middle.

import * as THREE from 'three';
import { RAMP_RAD } from '../../suspension/road.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { drawCalls } from '../car/detail.ts';
import { RibbonBuilder, ROAD_COLOURS, ROAD_UNIT, RoadLook } from '../car/road-look.ts';
import type { ViewMode } from '../model-types.ts';
import { DRIVE_OVERLAY, OVERLAY_WHITE } from '../palette.ts';
import { FORCE_SCALE } from '../suspension/overlays.ts';
import type { CarPlan } from './plan.ts';
import { M } from './train.ts';

/** The strip, m, and the ramp: how much wider than the tyre, how long its slope is over the index's thousand [illustration]. */
const ROAD = { halfWidthM: 1.9, behindM: 7, aheadM: 9, vergeM: 3.2, lineM: 0.1 } as const;
const RAMP = { spareM: 0.16, reach: 0.72, lineM: 0.035, side: '#5d666b', top: '#7c868c', line: '#ecebe4' } as const;
/** An index of 100, as a share of the wheelbase. */
const STEP = 0.1;

/** The ramp's wedge: its foot at z = 0, rising along −Z, the slope lined across at every hundred of the index. */
function wedge(widthM: number, wheelbaseM: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const colour = new THREE.Color();
  const [w, sin, cos] = [(widthM / 2) * M, Math.sin(RAMP_RAD), Math.cos(RAMP_RAD)];
  const length = RAMP.reach * wheelbaseM * M;
  const quad = (shade: string, ...p: ReadonlyArray<readonly [number, number, number]>): void => {
    colour.set(shade);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[k]!);
      col.push(colour.r, colour.g, colour.b);
    }
  };
  // A stripe of the slope from `a` to `b` up it, `over` its surface.
  const stripe = (shade: string, a: number, b: number, over: number): void => {
    const at = (x: number, s: number): readonly [number, number, number] => [x, s * sin + over, -s * cos];
    quad(shade, at(-w, a), at(w, a), at(w, b), at(-w, b));
  };
  stripe(RAMP.top, 0, length, 0);
  for (let k = 1; k * STEP < RAMP.reach; k++) stripe(RAMP.line, (k * STEP * wheelbaseM - RAMP.lineM / 2) * M, (k * STEP * wheelbaseM + RAMP.lineM / 2) * M, 0.02);
  const [top, back] = [length * sin, -length * cos];
  quad(RAMP.side, [w, 0, back], [-w, 0, back], [-w, top, back], [w, top, back]);
  for (const x of [w, -w]) {
    colour.set(RAMP.side);
    const p = x > 0 ? [[x, 0, 0], [x, 0, back], [x, top, back]] : [[x, 0, 0], [x, top, back], [x, 0, back]];
    for (const v of p) {
      pos.push(...v);
      col.push(colour.r, colour.g, colour.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export class RampRoad {
  readonly group = new THREE.Group();
  readonly look = new RoadLook();
  private readonly strip: THREE.BufferGeometry;
  private readonly ramp: THREE.Mesh;
  private readonly axleZ: number;
  private readonly footM: number;

  /** `footM` is the way of the front axle to the foot of the ramp when the run starts. */
  constructor(plan: CarPlan, footM: number) {
    this.footM = footM;
    const [front, rear] = [plan.front.wheels[0], plan.rear.wheels[0]];
    this.axleZ = -(front[0] - plan.midX) * M;
    const b = new RibbonBuilder();
    const rect = (left: number, right: number, from: number, to: number): void => b.quad(b.vertex(from, left), b.vertex(from, right), b.vertex(to, left), b.vertex(to, right));
    const { halfWidthM: half, behindM, aheadM, vergeM, lineM } = ROAD;
    b.set('grass', ROAD_COLOURS.grass);
    rect(vergeM, -vergeM, -behindM, aheadM);
    b.set('asphalt', ROAD_COLOURS.asphalt);
    rect(half, -half, -behindM, aheadM);
    b.set('paint', ROAD_COLOURS.paint);
    for (const y of [half, -half + lineM]) rect(y, y - lineM, -behindM, aheadM);
    for (let x = -behindM + 0.5; x < aheadM; x += 1) rect(-half + 0.35, -half + lineM, x, x + 0.05);
    this.strip = b.build();
    const strip = this.look.mesh(this.strip);
    // The road's own scene looks along +Z.
    strip.rotation.y = Math.PI;
    this.ramp = new THREE.Mesh(wedge(plan.front.tyre.widthMm / 1000 + RAMP.spareM, front[0] - rear[0]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    this.ramp.position.x = -front[1] * M;
    this.ramp.receiveShadow = true;
    this.group.add(strip, this.ramp);
    this.group.traverse((o) => (o.raycast = () => {}));
    this.setDistance(0);
  }

  /** The car has gone `m` since the start of its run. */
  setDistance(m: number): void {
    // The group's origin is the foot of the ramp, ahead of the front axle until the car is there.
    this.group.position.z = this.axleZ - (this.footM - m) * ROAD_UNIT;
  }

  /** How high the ramp stands at a distance ahead of its foot, m. */
  static heightAt(aheadM: number): number {
    return Math.max(0, aheadM) * Math.tan(RAMP_RAD);
  }

  get calls(): number {
    this.group.updateMatrixWorld(true);
    return drawCalls(this.group);
  }

  setView(view: ViewMode): void {
    this.look.setView(view);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.strip.dispose();
    this.look.dispose();
    this.ramp.geometry.dispose();
    (this.ramp.material as THREE.Material).dispose();
  }
}

/** A bar's side, its gap over the tyre and the tick at the load at rest, scene units. */
const BAR = { side: 0.55, over: 0.7, tick: 0.85, tickHeight: 0.05 } as const;
/** The parts of a wheel's bar: the load it keeps, what it gained or lost against rest, the tick at rest. */
const PARTS = 3;

/**
 * Over every wheel the load it carries, on the scale and in the colours of the axles' bars (overlays.ts). One draw call,
 * drawn on top of everything and never picked. LayoutStage.attach seats the group; its label stands on the lightest wheel.
 */
export class WheelBars {
  readonly group = new THREE.Group();
  readonly labelAt = new THREE.Vector3();
  private readonly mesh: THREE.InstancedMesh;
  private readonly feet: readonly THREE.Vector3[];
  private readonly colours = { load: new THREE.Color(DRIVE_OVERLAY.load), gained: new THREE.Color(DRIVE_OVERLAY.loadGained), lost: new THREE.Color(DRIVE_OVERLAY.loadLost), rest: new THREE.Color(DRIVE_OVERLAY.loadRest) };
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly upright = new THREE.Quaternion();

  constructor(plan: CarPlan) {
    // The overlays' frame (car-frame.ts): the car's x along Z, its left along X.
    this.feet = [plan.front, plan.rear].flatMap(({ wheels, tyre }) => wheels.map(([x, y, z]) => new THREE.Vector3(y * M, (z + tyre.radiusMm / 1000) * M + BAR.over, x * M)));
    this.mesh = inert(new THREE.InstancedMesh(outOfFrame(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), overlayMaterial(OVERLAY_WHITE), PARTS * WHEELS), ON_TOP - 1);
    this.mesh.frustumCulled = false;
    // Until the first update there is no load to show, and an instance nobody placed is a white cube on the front axle.
    this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < PARTS * WHEELS; i++) this.mesh.setMatrixAt(i, this.matrix);
    this.group.add(this.mesh);
    this.group.traverse((o) => (o.userData.noFit = true));
  }

  /** The loads now and at rest, N, each wheel `liftM` over where it stands at rest in the body's frame; `label` is the wheel the label stands on. */
  update(fz: ArrayLike<number>, rest: ArrayLike<number>, liftM: ArrayLike<number>, label: number): void {
    const { colours } = this;
    for (let k = 0; k < WHEELS; k++) {
      const [now, was] = [Math.max(0, fz[k]!), rest[k]!];
      const y = liftM[k]! * M;
      this.part(PARTS * k, k, y, Math.min(now, was) * FORCE_SCALE, BAR.side, colours.load);
      this.part(PARTS * k + 1, k, y + Math.min(now, was) * FORCE_SCALE, Math.abs(now - was) * FORCE_SCALE, BAR.side, now > was ? colours.gained : colours.lost);
      this.part(PARTS * k + 2, k, y + was * FORCE_SCALE - BAR.tickHeight / 2, BAR.tickHeight, BAR.tick, colours.rest);
      if (k === label) this.labelAt.copy(this.feet[k]!).setY(this.feet[k]!.y + y + Math.max(now, was) * FORCE_SCALE);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  private part(i: number, wheel: number, y: number, height: number, side: number, colour: THREE.Color): void {
    this.at.copy(this.feet[wheel]!);
    this.at.y += y;
    const h = height < 1e-3 ? 0 : height;
    this.mesh.setMatrixAt(i, this.matrix.compose(this.at, this.upright, this.size.set(h ? side : 0, h, h ? side : 0)));
    this.mesh.setColorAt(i, colour);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
