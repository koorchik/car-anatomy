// What the drivetrain section draws over a car (drivetrains plan, 3D → overlays; stage V6b): the forces on each tyre
// with its friction circle, the load on each axle, the yaw moment, the tyres coloured by their slip, the energy the
// shafts store and the heat of slipping clutches and brakes. It draws what a plain frame says (src/drive-layout/
// overlay-frame.ts), so a rig, a replayed run and the drive mode feed it alike, and it needs nothing of the model under
// it but a place: the tyres, shafts, discs and drums it lights are shells of its own a little larger than the parts.
//
// Forces and loads are drawn on the suspension section's scale, 1 kN = 40 mm (FORCE_SCALE), never fitted to the frame,
// so a longer arrow is always a larger force (a scene about the forces themselves may ask for a larger one, setGain); circles are the tyre's peak force on the same scale, and the white dot is
// the tip of the sum of the two arrows. The yaw arc has a scale of its own (YAW_SCALE). Colours are in palette.ts, their
// names in overlay-legend.ts.
//
// Draw calls: the wheels, shafts and clutches are instances of a few meshes and the yaw arcs take four more, so there
// are OVERLAY_CALLS in all on any car, and what has nothing to show makes none. fit() leaves layers out where a phone's frame has no room for them.
//
// Frame: the car's front-axle frame drawn as scene = (y, z, x)·10 (car-frame.ts). seat() stands the group in a model of
// either section. Arrows, circles and bars are drawn on top of everything; the glows are hidden by what stands before
// them, so in the solid view only what is really seen is lit.

import * as THREE from 'three';
import { SLIP_NEAR, SLIP_PAST, slipShare, type OverlayCar, type OverlayFrame } from '../../drive-layout/overlay-frame.ts';
import type { SlipRatio } from '../../shared/units.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, CoupleArcs, inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { toScene } from '../car/car-frame.ts';
import { PHONE_DRAWS } from '../car/road-look.ts';
import { DRIVE_OVERLAY as COLOR, OVERLAY_WHITE } from '../palette.ts';
import { FORCE_SCALE } from '../suspension/overlays.ts';

export { FORCE_SCALE };

/** Length of the yaw arc per N·m, scene units: 1 kN·m = 500 mm of arc. */
export const YAW_SCALE = 5 / 1000;

/** How many times larger than on those scales a scene has the tyres' forces with their circles, and the yaw arc; the
 *  legend then gives its own scale (overlay-legend.ts). */
export interface OverlayGain {
  readonly forces: number;
  readonly yaw: number;
  /** A scene about the thrust alone leaves the side forces out, several times larger, and draws its arrows so many times
   *  thicker; absent: both forces, as thick as they are. */
  readonly thrust?: number;
}
const PLAIN: OverlayGain = Object.freeze({ forces: 1, yaw: 1 });

/** What can be switched on its own, in the order fit() keeps them. */
export const OVERLAY_LAYERS = ['forces', 'slip', 'heat', 'windUp', 'circles', 'loads', 'yaw'] as const;
export type OverlayLayer = (typeof OVERLAY_LAYERS)[number];

/** Draw calls of each kind of mesh; slip, heat and wind-up are one mesh. */
const CALLS = { forces: 2, glow: 1, circles: 2, loads: 1, yaw: 4 } as const;
/** The most the overlays draw: every layer on, on any car. */
export const OVERLAY_CALLS = CALLS.forces + CALLS.glow + CALLS.circles + CALLS.loads + CALLS.yaw;

const WHEELS = 4;
const isGlow = (layer: OverlayLayer): layer is 'slip' | 'heat' | 'windUp' => layer === 'slip' || layer === 'heat' || layer === 'windUp';

/**
 * The draw calls a phone has left for the overlays beside a model whose frame takes `modelCalls` (drawCalls, detail.ts).
 * Count whatever else the scene draws into it, the drive mode's road (RoadRoom) included.
 */
export const overlayRoom = (modelCalls: number): number => PHONE_DRAWS.budget - PHONE_DRAWS.reserve - modelCalls;

/** Sizes that carry no number, scene units (1 = 100 mm). */
const ARROW_WIDTH = 0.09;
const DOT = 0.14;
const LIFT = 0.05;
const YAW_RADIUS = 9;
const YAW_WIDTH = 0.17;
/** A shorter arc is all head and lies on the road as two dots that belong to nothing. This one is three
 *  and a half of its heads long, the least that reads as an arrow in the pages' pictures. */
const YAW_LEAST = 2.5;
const YAW_HEIGHT = 0.4;
/** A load bar's side, how far outside the left wheel it stands, and the tick at the load at rest. */
const BAR = { side: 0.8, out: 4.5, tick: 1.05, tickHeight: 0.05 };
/** How much larger than the part a glow's shell is, and the brake disc's radius as a share of the wheel's. */
const TYRE_SHELL = 1.012;
const SHAFT_SHELL = 0.08;
const CLUTCH_SHELL = 0.04;
const DISC = { radius: 0.46, widthM: 0.034 };
/** How much of a slip colour is added to the rubber: enough to name it, not to hide the tyre. */
const SLIP_GAIN = 0.4;
/** A glow fainter than this is not drawn. */
const DARK = 0.01;

const UP = new THREE.Vector3(0, 1, 0);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** A ring round Y of outer radius 1 and length 1: the shell of a tyre, a shaft, a disc or a drum. */
function shellGeometry(): THREE.BufferGeometry {
  const profile = [[0.66, -0.5], [1, -0.5], [1, 0.5], [0.66, 0.5]].map(([r, y]) => new THREE.Vector2(r, y));
  return outOfFrame(new THREE.LatheGeometry(profile, 40));
}

/** A disc of radius 1 facing up, dark inside so the arrows read on it and bright at its rim, in one mesh. */
function circleGeometry(): THREE.BufferGeometry {
  const segments = 64;
  const bands = [
    { r: 0, c: 0.02, a: 0.55 },
    { r: 0.94, c: 0.02, a: 0.55 },
    { r: 0.94, c: 1, a: 0.95 },
    { r: 1, c: 1, a: 0.95 },
  ];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (const { r, c, a } of bands) {
    for (let k = 0; k <= segments; k++) {
      const t = (k / segments) * Math.PI * 2;
      position.push(Math.sin(t) * r, 0, Math.cos(t) * r);
      color.push(c, c, c, a);
    }
  }
  const row = segments + 1;
  for (const b of [0, 2]) {
    for (let k = 0; k < segments; k++) {
      const i = b * row + k;
      index.push(i, i + row, i + row + 1, i, i + row + 1, i + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  g.setIndex(index);
  return outOfFrame(g);
}

/** Instances set one by one each frame: which ones show decides whether the mesh is drawn at all. */
class Instances {
  readonly mesh: THREE.InstancedMesh;
  private shown = 0;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, order: number) {
    this.mesh = inert(new THREE.InstancedMesh(geometry, material, count), order);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.boundingBox = new THREE.Box3();
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    const white = new THREE.Color(OVERLAY_WHITE);
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, HIDDEN);
      this.mesh.setColorAt(i, white);
    }
  }

  begin(): void {
    this.shown = 0;
  }

  hide(i: number): void {
    this.mesh.setMatrixAt(i, HIDDEN);
  }

  set(i: number, matrix: THREE.Matrix4, color?: THREE.Color): void {
    this.mesh.setMatrixAt(i, matrix);
    if (color) this.mesh.setColorAt(i, color);
    this.shown++;
  }

  /** Sends the frame to the GPU and drops the draw when it holds nothing. */
  commit(): void {
    this.mesh.visible = this.shown > 0;
    if (!this.mesh.visible) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Where a shaft's torque is written: the page puts its label at `at`, in the overlays' group. */
export interface ShaftLabel {
  readonly id: string;
  readonly at: THREE.Vector3;
  /** The torque this frame, N·m, signed as the frame gives it. */
  torqueNm: number;
}

const scratchColor = new THREE.Color();
const parsed = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof COLOR, THREE.Color>;

const clamp01 = (x: number): number => (x > 0 ? Math.min(1, x) : 0);

/**
 * The tyre's colour at a share of its peak slip: green, amber round the peak, red past it, one running into the next so
 * a wheel at a boundary does not flicker, and nothing on a wheel that only rolls.
 */
export function slipColor(share: number, locked: boolean, out: THREE.Color): THREE.Color {
  if (locked) return out.copy(parsed.slipLocked);
  const amber = clamp01((share - (SLIP_NEAR - 0.1)) / 0.2);
  const red = clamp01((share - (SLIP_PAST - 0.1)) / 0.2);
  return out.copy(parsed.slipBelow).lerp(parsed.slipNear, amber).lerp(parsed.slipPast, red).multiplyScalar(clamp01(share / 0.15));
}

/** Friction heat at a share of the full power. By its square root, or all but the hardest slip would be too dark to see. */
export function heatColor(share: number, out: THREE.Color): THREE.Color {
  const s = Math.sqrt(clamp01(share));
  return out.copy(parsed.heat).lerp(parsed.heatHot, s * s * s).multiplyScalar(s);
}

export class DrivelineOverlays {
  readonly group = new THREE.Group();
  /** One a shaft of the car, in its order. */
  readonly labels: readonly ShaftLabel[];
  private readonly car: OverlayCar;
  private readonly scale: number;
  private readonly arrow: number;
  private readonly forces: Arrows;
  private readonly circles: Instances;
  private readonly dots: Instances;
  private readonly bars: Instances;
  private readonly glow: Instances;
  private readonly yaw: CoupleArcs;
  private gain = PLAIN;
  /** Of the forces' arrows, as the gain asks: Arrows reads it at every set(). */
  private readonly widths: number[] = new Array<number>(2 * WHEELS);
  private readonly on: Record<OverlayLayer, boolean> = { forces: true, slip: true, heat: true, windUp: true, circles: true, loads: true, yaw: true };
  /** The layers that are on and that fit(): what update() draws. */
  private readonly shown: Record<OverlayLayer, boolean> = { ...this.on };
  private calls = Number.POSITIVE_INFINITY;
  /** The shells that do not move: every shaft's segments (and whose they are), then every clutch. */
  private readonly shaftShells: Array<{ shaft: number; matrix: THREE.Matrix4 }> = [];
  private readonly clutchShells: THREE.Matrix4[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly orders: Array<{ object: THREE.Object3D; order: number }> = [];

  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly upright = new THREE.Quaternion();

  /** `scale` is scene units a newton, for a scene that needs its forces larger than the site's 1 kN = 40 mm and says so in its legend; `arrow` is the width of their shafts, for one seen from afar. */
  constructor(car: OverlayCar, scale = FORCE_SCALE, arrow = ARROW_WIDTH) {
    this.car = car;
    this.arrow = arrow;
    this.scale = scale;
    const shaft = arrowShaftGeometry();
    const head = arrowHeadGeometry();
    const flat = overlayMaterial(OVERLAY_WHITE);
    const box = outOfFrame(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    const ball = outOfFrame(new THREE.IcosahedronGeometry(1, 2));
    const circle = circleGeometry();
    const shell = shellGeometry();
    const rim = overlayMaterial(OVERLAY_WHITE);
    rim.vertexColors = true;
    // Light added to what is there: black is no light, so a glow fades by its colour and needs no alpha of its own.
    const light = new THREE.MeshBasicMaterial({ color: OVERLAY_WHITE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.disposables.push(shaft, head, flat, box, ball, circle, shell, rim, light);

    this.circles = new Instances(circle, rim, WHEELS, ON_TOP - 3);
    // Each axle's bar: the load it keeps, what it gained or lost, and the tick at rest.
    this.bars = new Instances(box, flat, 2 * 3, ON_TOP - 2);
    const colors = Array.from({ length: 2 * WHEELS }, (_, i) => (i % 2 === 0 ? COLOR.along : COLOR.across));
    this.widths.fill(arrow);
    this.forces = new Arrows(shaft, head, flat, colors, this.widths);
    this.dots = new Instances(ball, flat, WHEELS, ON_TOP + 1);
    const yawMaterial = overlayMaterial(COLOR.yaw);
    this.yaw = new CoupleArcs(YAW_RADIUS, YAW_WIDTH, head, yawMaterial);
    this.yaw.group.position.set(0, YAW_HEIGHT, -car.cgBehindFrontM * 10);
    this.disposables.push(yawMaterial);

    car.shafts.forEach((s, shaftIndex) => {
      for (let k = 0; k + 1 < s.points.length; k++) this.shaftShells.push({ shaft: shaftIndex, matrix: between(s.points[k]!, s.points[k + 1]!, s.radiusM * 10 + SHAFT_SHELL) });
    });
    for (const c of car.clutches) {
      const half = c.lengthM / 2 / (Math.hypot(...c.axis) || 1);
      const end = (sign: number): Vec3 => [c.at[0] + sign * half * c.axis[0], c.at[1] + sign * half * c.axis[1], c.at[2] + sign * half * c.axis[2]];
      this.clutchShells.push(between(end(-1), end(1), c.radiusM * 10 + CLUTCH_SHELL));
    }
    this.glow = new Instances(shell, light, 2 * WHEELS + this.shaftShells.length + this.clutchShells.length, ON_TOP - 4);
    this.labels = car.shafts.map((s) => ({ id: s.id, at: labelPoint(s.points, s.radiusM), torqueNm: 0 }));

    this.group.add(this.glow.mesh, this.circles.mesh, this.bars.mesh, this.forces.shafts, this.forces.heads, this.dots.mesh, this.yaw.group);
    this.group.traverse((o) => {
      o.userData.noFit = true;
      this.orders.push({ object: o, order: o.renderOrder });
    });
    this.hideAll();
  }

  /**
   * Stands the overlays in a model: 'chassis' for the suspension and car models (scene = (y, z, x)·10, forward along +Z),
   * 'gearbox' for the driveline models of the gearbox pages (forward along −Z). `originX` is where the model's origin
   * is in the car's front-axle frame, m: 0 in the car overview, minus the distance to the centre of mass in a chassis
   * model, half the wheelbase back in awd-model.ts.
   */
  seat(frame: 'chassis' | 'gearbox', originX = 0): this {
    this.group.rotation.y = frame === 'gearbox' ? Math.PI : 0;
    this.group.position.z = (frame === 'gearbox' ? originX : -originX) * 10;
    return this;
  }

  /** Turns a layer on or off; the next update() shows it. */
  setLayer(layer: OverlayLayer, on: boolean): void {
    this.on[layer] = on;
    this.fit(this.calls);
  }

  /** Draws the forces and the yaw arc larger; null: on their own scales. The next update() shows it. */
  setGain(gain: OverlayGain | null): void {
    this.gain = gain ?? PLAIN;
    this.widths.fill(this.arrow * (this.gain.thrust ?? 1));
  }

  layerOn(layer: OverlayLayer): boolean {
    return this.on[layer];
  }

  /**
   * Leaves out the layers a frame has no draw calls for, the first of OVERLAY_LAYERS kept: `calls` is what a phone's
   * budget has left beside the model (overlayRoom). A desktop never calls it, and everything fits.
   */
  fit(calls: number): void {
    this.calls = calls;
    let left = calls;
    let glow = false;
    for (const layer of OVERLAY_LAYERS) {
      // The glows are one mesh: the first of them pays for all.
      const cost = !isGlow(layer) ? CALLS[layer] : glow ? 0 : CALLS.glow;
      this.shown[layer] = this.on[layer] && cost <= left;
      if (!this.shown[layer]) continue;
      left -= cost;
      if (isGlow(layer)) glow = true;
    }
  }

  update(f: OverlayFrame): void {
    this.drawWheels(f);
    this.drawGlows(f);
    this.drawLoads(f);
    const nm = this.shown.yaw ? f.yawNm : 0;
    const arc = Math.abs(nm) * YAW_SCALE * this.gain.yaw;
    this.yaw.set(0, arc < YAW_LEAST ? 0 : nm, arc);
    for (let i = 0; i < this.labels.length; i++) this.labels[i]!.torqueNm = f.shaftNm[i]!;
  }

  /** The contact patch of wheel i, scene units in the group. */
  private patch(i: number, groundM: number): THREE.Vector3 {
    const axle = i < 2 ? 0 : 1;
    const side = i % 2 === 0 ? 1 : -1;
    return this.at.set(side * this.car.tracksM[axle]! * 5, groundM * 10, this.car.axlesXM[axle]! * 10);
  }

  private drawWheels(f: OverlayFrame): void {
    const forces = this.shown.forces;
    const circles = this.shown.circles;
    const scale = this.scale * this.gain.forces;
    this.circles.begin();
    this.dots.begin();
    let arrows = false;
    for (let i = 0; i < WHEELS; i++) {
      const p = this.patch(i, f.groundM[i]!);
      const y = p.y + LIFT;
      const { x, z } = p;
      const s = Math.sin(f.steer[i]!);
      const c = Math.cos(f.steer[i]!);
      // The wheel's heading is (cos, sin) in the car's (x, y), which the scene draws along (z, x).
      const fx = f.fx[i]! * scale;
      const fy = this.gain.thrust === undefined ? f.fy[i]! * scale : 0;
      // Arrows hides what is shorter than half its width: such a wheel must not keep the empty meshes drawn.
      if (forces && Math.max(Math.abs(fx), Math.abs(fy)) >= this.widths[0]! / 2) {
        this.forces.set(2 * i, x, y, z, fx * s, 0, fx * c);
        this.forces.set(2 * i + 1, x, y, z, fy * c, 0, -fy * s);
        arrows = true;
      } else {
        this.forces.hide(2 * i);
        this.forces.hide(2 * i + 1);
      }
      const dx = f.dx[i]!;
      const dy = f.dy[i]!;
      if (circles && dx > 0 && dy > 0) {
        this.turn.setFromAxisAngle(UP, f.steer[i]!);
        this.at.set(x, y, z);
        this.matrix.compose(this.at, this.turn, this.size.set(dy * scale, 1, dx * scale));
        const usage = Math.sqrt((f.fx[i]! / dx) ** 2 + (f.fy[i]! / dy) ** 2);
        this.circles.set(i, this.matrix, scratchColor.copy(parsed.circle).lerp(parsed.circleFull, clamp01((usage - 0.85) / 0.12)));
        this.at.set(x + fx * s + fy * c, y, z + fx * c - fy * s);
        this.dots.set(i, this.matrix.compose(this.at, this.upright, this.size.set(DOT, DOT, DOT)), parsed.sum);
      } else {
        this.circles.hide(i);
        this.dots.hide(i);
      }
    }
    this.forces.shafts.visible = this.forces.heads.visible = arrows;
    if (arrows) this.forces.commit();
    this.circles.commit();
    this.dots.commit();
  }

  private drawGlows(f: OverlayFrame): void {
    const { car, glow } = this;
    glow.begin();
    const slip = this.shown.slip;
    const heat = this.shown.heat;
    const windUp = this.shown.windUp;
    for (let i = 0; i < WHEELS; i++) {
      const axle = i < 2 ? 0 : 1;
      const r = car.radiiM[axle]! * 10;
      // The spin axis: to the car's left, turned with the wheel. The shell's own axis is Y.
      this.axis.set(Math.cos(f.steer[i]!), 0, -Math.sin(f.steer[i]!));
      this.turn.setFromUnitVectors(UP, this.axis);
      this.patch(i, f.groundM[i]!).y += r;
      // A tyre off the ground slides on nothing.
      if (slip && f.fz[i]! > 0) slipColor(slipShare(f.kappa[i]! as SlipRatio, f.kappaPeak[i]! as SlipRatio), f.locked[i]! !== 0, scratchColor).multiplyScalar(SLIP_GAIN);
      else scratchColor.setScalar(0);
      this.light(i, this.matrix.compose(this.at, this.turn, this.size.set(r * TYRE_SHELL, car.tyreWidthsM[axle]! * 10 * TYRE_SHELL, r * TYRE_SHELL)));
      heatColor(heat ? f.brakeW[i]! / car.brakeFullW : 0, scratchColor);
      this.light(WHEELS + i, this.matrix.compose(this.at, this.turn, this.size.set(r * DISC.radius, DISC.widthM * 10, r * DISC.radius)));
    }
    let k = 2 * WHEELS;
    for (const s of this.shaftShells) {
      scratchColor.copy(parsed.windUp).multiplyScalar(windUp ? clamp01(f.shaftJ[s.shaft]! / car.shafts[s.shaft]!.fullJ) : 0);
      this.light(k++, s.matrix);
    }
    for (let i = 0; i < this.clutchShells.length; i++) {
      heatColor(heat ? f.clutchW[i]! / car.clutches[i]!.fullW : 0, scratchColor);
      this.light(k++, this.clutchShells[i]!);
    }
    glow.commit();
  }

  /** Shell i in scratchColor, or nothing when that is dark. */
  private light(i: number, matrix: THREE.Matrix4): void {
    if (scratchColor.r + scratchColor.g + scratchColor.b > DARK) this.glow.set(i, matrix, scratchColor);
    else this.glow.hide(i);
  }

  private drawLoads(f: OverlayFrame): void {
    const { bars, car } = this;
    bars.begin();
    const on = this.shown.loads;
    for (let axle = 0; axle < 2; axle++) {
      const load = f.fz[2 * axle]! + f.fz[2 * axle + 1]!;
      const rest = car.restN[axle]!;
      if (!on || (load <= 0 && f.fz[0]! + f.fz[1]! + f.fz[2]! + f.fz[3]! <= 0)) {
        for (let k = 0; k < 3; k++) bars.hide(3 * axle + k);
        continue;
      }
      const x = car.tracksM[axle]! * 5 + BAR.out;
      const z = car.axlesXM[axle]! * 10;
      this.bar(3 * axle, x, 0, z, BAR.side, Math.min(load, rest), parsed.load);
      this.bar(3 * axle + 1, x, Math.min(load, rest) * this.scale, z, BAR.side, Math.abs(load - rest), load > rest ? parsed.loadGained : parsed.loadLost);
      this.at.set(x, rest * this.scale - BAR.tickHeight / 2, z);
      bars.set(3 * axle + 2, this.matrix.compose(this.at, this.upright, this.size.set(BAR.tick, BAR.tickHeight, BAR.tick)), parsed.loadRest);
    }
    bars.commit();
  }

  /** Part of a bar from height y up, as tall as the load `n`. */
  private bar(i: number, x: number, y: number, z: number, side: number, n: number, color: THREE.Color): void {
    const height = n * this.scale;
    if (height < 1e-3) {
      this.bars.hide(i);
      return;
    }
    this.at.set(x, y, z);
    this.bars.set(i, this.matrix.compose(this.at, this.upright, this.size.set(side, height, side)), color);
  }

  private hideAll(): void {
    for (const m of [this.circles, this.dots, this.bars, this.glow]) m.mesh.visible = false;
    this.forces.shafts.visible = this.forces.heads.visible = false;
    this.yaw.group.visible = false;
  }

  /** Adds `base` to the draw orders: over the car overview's body, whose glass draws at 90. */
  setRenderBand(base: number): void {
    for (const { object, order } of this.orders) object.renderOrder = base + order;
  }

  dispose(): void {
    this.forces.dispose();
    this.yaw.dispose();
    for (const m of [this.circles, this.dots, this.bars, this.glow]) m.mesh.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}

/** The shell's matrix from one point of the car to another, `radius` in scene units. */
function between(a: Vec3, b: Vec3, radius: number): THREE.Matrix4 {
  const from = toScene(a);
  const along = toScene(b).sub(from);
  const length = along.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize());
  return new THREE.Matrix4().compose(from.addScaledVector(along, 0.5), turn, new THREE.Vector3(radius, length, radius));
}

/** Over the middle of a shaft's longest piece, clear of its tube. */
function labelPoint(points: readonly Vec3[], radiusM: number): THREE.Vector3 {
  let best = 0;
  let longest = -1;
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b] = [points[k]!, points[k + 1]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (length > longest) [best, longest] = [k, length];
  }
  const p = toScene(points[best]!).lerp(toScene(points[best + 1] ?? points[best]!), 0.5);
  p.y += radiusM * 10 + 0.6;
  return p;
}
