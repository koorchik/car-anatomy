// Detail levels of a whole car in 3D (stage C1c; the whole-car plan, performance budget). A car draws the models of
// three sections at once, so it would draw several times the parts of any one page; the overview leaves out what
// cannot be told apart at its distance and keeps the floor's shadow to the big bodies.
//
// Focus-only parts. The synchros, forks, rails, dog rings and bearings in the gearbox's glass case (and the gears inside
// a four-wheel-drive car's centre unit and rear axle), the inner parts of a
// damper (piston, oil, bump stop), and the engine's valve springs, cam phasers and lift-switching pins are drawn only
// while a system with parts in their model is in focus: the gearbox, its final drive or its halfshafts for the
// gearbox, the axle's suspension, steering, wheels, brakes or halfshafts for an axle, the engine or its oil for the
// engine. A part left out moves to a layer the camera does not draw, which also keeps it out of the shadow pass and of
// picking, and the models' own views, which toggle `visible`, cannot bring it back by mistake.
//
// Shadows. Only a big body casts one (bigBody): a part whose own box, scaled as drawn, has its middle side at least
// BIG_BODY.middleMm and its thinnest at least BIG_BODY.thinMm. The rest of the casters drew a second time for a
// shadow no one could see under the car. The models decide castShadow by their views, so it is limited again after
// every change of view.

import * as THREE from 'three';

/**
 * A four-wheel-drive car's centre gears and lock and its rear axle's gears (awd-model.ts, stage C8b): in the X-ray and
 * the solid view the centre drum and both differentials' cases stay, so the three differentials still show. The
 * mechanism view hides those cases, and with them the glass's second draws, so there the gears are drawn anyway.
 */
const AWD_GEARS = ['gbx-awd-centre-gears', 'gbx-awd-centre-lock', 'gbx-awd-crown', 'gbx-awd-pinion', 'gbx-awd-side-gear'];
const IN_MECHANISM: ReadonlySet<string> = new Set(AWD_GEARS);

/** Gearbox parts drawn only in focus. */
const GEARBOX_FOCUS_ONLY: ReadonlySet<string> = new Set([
  'gbx-synchro-sleeve',
  'gbx-synchro-hub',
  'gbx-ta-synchro-hub',
  'gbx-blocker-ring',
  'gbx-fork',
  'gbx-rail',
  'gbx-dog-ring',
  'gbx-bearing',
  ...AWD_GEARS,
]);

/**
 * Engine parts drawn only in focus: the valve springs, a coil per valve, are the engine's most triangles; the cam
 * phasers and the lift-switching pins are several small meshes per camshaft, a dozen draws on a flat six (stage C1d).
 */
const ENGINE_FOCUS_ONLY: ReadonlySet<string> = new Set(['spring', 'phaser', 'cam-switch']);

/** Parts of an axle's corner drawn only in focus, without the axle's space (`susp.front.` comes off first). */
const AXLE_FOCUS_ONLY: ReadonlySet<string> = new Set(['damper-piston', 'damper-oil', 'bump-stop']);

/** A part drawn only while its model is at full detail. */
export function focusOnly(key: string): boolean {
  if (GEARBOX_FOCUS_ONLY.has(key) || ENGINE_FOCUS_ONLY.has(key)) return true;
  const m = /^susp\.(?:front|rear)\.(.+)$/.exec(key);
  return !!m && AXLE_FOCUS_ONLY.has(m[1]!);
}

/** The layer a left-out part goes to: the camera and the raycaster see layer 0 only. */
export const LEFT_OUT_LAYER = 31;

/** Whether a mesh is drawn now: shown by its model's view and not left out by its detail level. */
export function drawn(object: THREE.Object3D): boolean {
  if (!object.layers.isEnabled(0)) return false;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * The draw calls of what `root` draws now without shadows: one a mesh's material, two for a transparent double-sided
 * one (three.js draws its back faces, then its front), one a line. What the phone's budget is counted in
 * (tests/car-detail counts the same).
 */
export function drawCalls(root: THREE.Object3D): number {
  let calls = 0;
  root.traverse((o) => {
    if (!drawn(o)) return;
    if ((o as THREE.Line).isLine) calls++;
    if (!(o as THREE.Mesh).isMesh) return;
    const material = (o as THREE.Mesh).material;
    for (const m of Array.isArray(material) ? material : [material]) calls += m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1;
  });
  return calls;
}

/** How big a body must be to cast a shadow, mm (1 scene unit = 100 mm). */
export const BIG_BODY = { middleMm: 120, thinMm: 20 } as const;

const size = new THREE.Vector3();
const position = new THREE.Vector3();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();

/** Whether a mesh is a big body (one instance of an instanced mesh): its own box as drawn, sides sorted. */
export function bigBody(mesh: THREE.Mesh): boolean {
  const geometry = mesh.geometry;
  geometry.boundingBox ?? geometry.computeBoundingBox();
  mesh.updateWorldMatrix(true, false);
  mesh.matrixWorld.decompose(position, turn, scale);
  geometry.boundingBox!.getSize(size).multiply(scale);
  const [thin, middle] = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort((a, b) => a - b).map((v) => v * 100);
  return middle! >= BIG_BODY.middleMm && thin! >= BIG_BODY.thinMm;
}

/** The detail levels of a car's models: which parts each leaves out in the overview, and which bodies cast shadows. */
export class CarDetail {
  /** Each model's focus-only meshes, by the model's root. */
  private readonly focusOnly = new Map<object, THREE.Mesh[]>();
  /** The focus-only meshes the mechanism view draws anyway (IN_MECHANISM). */
  private readonly mechanismToo = new WeakSet<THREE.Mesh>();
  private mechanism = false;
  private full: ReadonlySet<object> = new Set();
  private readonly big = new WeakMap<THREE.Mesh, boolean>();
  private readonly root: THREE.Object3D;

  constructor(root: THREE.Object3D) {
    this.root = root;
  }

  /** Notes a model's focus-only parts, found by their keys under `group`. */
  add(model: object, group: THREE.Object3D): void {
    const meshes: THREE.Mesh[] = [];
    group.traverse((o) => {
      const key = (o.userData.part as string | undefined) ?? (o.userData.partOf as string[] | undefined)?.[0];
      if ((o as THREE.Mesh).isMesh && key && focusOnly(key)) {
        meshes.push(o as THREE.Mesh);
        if (IN_MECHANISM.has(key)) this.mechanismToo.add(o as THREE.Mesh);
      }
    });
    if (meshes.length) this.focusOnly.set(model, meshes);
  }

  /** Whether any of `meshes` is one that `model` leaves out in the overview. */
  leavesOut(model: object, meshes: ReadonlySet<THREE.Mesh>): boolean {
    return this.focusOnly.get(model)?.some((mesh) => meshes.has(mesh)) ?? false;
  }

  /** Full detail for the models in `full`, the overview's for every other one. */
  set(full: ReadonlySet<object>): void {
    this.full = full;
    for (const [model, meshes] of this.focusOnly) {
      for (const mesh of meshes) mesh.layers.set(full.has(model) || (this.mechanism && this.mechanismToo.has(mesh)) ? 0 : LEFT_OUT_LAYER);
    }
  }

  /** The view changed: the mechanism view draws a few focus-only parts anyway (IN_MECHANISM). */
  setMechanism(on: boolean): void {
    this.mechanism = on;
    this.set(this.full);
  }

  /** Takes the shadow off every caster that is not a big body; call after every change of view. */
  limitShadows(): void {
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.castShadow) return;
      let big = this.big.get(mesh);
      if (big === undefined) {
        big = bigBody(mesh);
        this.big.set(mesh, big);
      }
      if (!big) mesh.castShadow = false;
    });
  }
}
