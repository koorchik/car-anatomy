// What stands inside a differential's case (stage K6b, taken out of axle-model.ts for the drivetrain section's cars):
// spider and side gears, and the device in their place or beside them: a plate pack each side, a dog collar, or helical
// side gears with their pinions. The case and the side gears turn by the caller's angles; the spiders and the helical
// pinions turn relative to the case by half the side gears' difference times the teeth ratio.
//
// Local frame: X along the axle, the left side at −X, the case turning about X. Tooth counts and the devices' parts are
// drawn to look right, not data.

import * as THREE from 'three';
import type { DiffDevice } from '../../drivetrain/diff-rig.ts';
import type { Degrees, Millimetres } from '../../shared/units.ts';
import { merge, MM } from '../geometry.ts';
import { acquireBevelGeometry, bevelSize, type BevelMeshSpec } from './bevel-mesh.ts';
import { acquireGearGeometry, type MeshQuality } from './gear-mesh.ts';
import { lathe } from './scene-base.ts';

const TAU = Math.PI * 2;
/** Spider and side gears as drawn [illustration: the teeth are not published]. */
const SIDE_TEETH = 16;
const SPIDER_TEETH = 10;
const DIFF_MODULE = 4.2;
/** How fast a spider gear turns on its pin per unit of half the side gears' difference. */
export const SIDE_TO_SPIDER = SIDE_TEETH / SPIDER_TEETH;
const DIFF_FACE = 11;
/** Case radius and half length, mm [illustration]. */
export const CASE_R = 66;
export const CASE_HALF = 62;
/** Helical device's side gears and pinions [illustration]. */
const HELICAL_SIDE_TEETH = 18;
const HELICAL_PINION_TEETH = 10;
const HELICAL_MODULE = 2.6;
const HELICAL_FACE = 30;
const HELICAL_PAIRS = 3;

const wrap = (a: number): number => a - Math.floor(a / TAU) * TAU;

/** How the model that owns the parts makes them, under the keys it has cards for (`Part`): its meshes, and the cached geometry it gives back when disposed. */
export interface PartMaker<Part extends string> {
  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, part: Part): THREE.Mesh;
  /** Keeps a geometry of the cache until the model is disposed. */
  keep(geometry: THREE.BufferGeometry): THREE.BufferGeometry;
}

export interface DiffGearsOptions<Part extends string> {
  maker: PartMaker<Part>;
  quality: MeshQuality;
  /** Turns with the case. */
  caseSpin: THREE.Group;
  /** Turn with the left and the right side gear; already in the scene. */
  sides: readonly [THREE.Group, THREE.Group];
  steel: THREE.Material;
  gearSteel: THREE.Material;
  darkSteel: THREE.Material;
  /** Of the plates that turn with the case. */
  plate: THREE.Material;
  keys: { side: Part; spider: Part; plates: Part; lock: Part; helical: Part };
  /** The devices to build. */
  built: (device: DiffDevice) => boolean;
}

export class DiffGears<Part extends string = string> {
  private readonly o: DiffGearsOptions<Part>;
  private readonly spiders: THREE.Group[] = [];
  private readonly helicalPinions: Array<{ spin: THREE.Group; sign: number }> = [];
  private readonly devices: Record<DiffDevice, THREE.Object3D[]> = { open: [], plate: [], helical: [], locked: [] };
  private device: DiffDevice | null = null;

  constructor(options: DiffGearsOptions<Part>) {
    this.o = options;
    const { maker, quality, caseSpin, sides, steel, gearSteel, keys, built } = options;
    if (built('helical')) this.buildHelical();
    if (!(['open', 'plate', 'locked'] as const).some(built)) return;
    // Spider and side gears (open, plate and locked devices): straight bevels with their apex in the middle.
    const sideCone = (Math.atan2(SIDE_TEETH, SPIDER_TEETH) * 180) / Math.PI;
    const side: BevelMeshSpec = { teeth: SIDE_TEETH, module: DIFF_MODULE, pressureAngle: 20, shift: 0, faceWidth: DIFF_FACE, cone: sideCone, boreRadius: 12 };
    const spider: BevelMeshSpec = { teeth: SPIDER_TEETH, module: DIFF_MODULE, pressureAngle: 20, shift: 0, faceWidth: DIFF_FACE, cone: 90 - sideCone, boreRadius: 7 };
    const sideGeom = maker.keep(acquireBevelGeometry(side, quality));
    const spiderGeom = maker.keep(acquireBevelGeometry(spider, quality));
    const bevelParts: THREE.Object3D[] = [];
    sides.forEach((spin, s) => {
      const sideMesh = maker.mesh(sideGeom, gearSteel, keys.side);
      const holder = new THREE.Group();
      // Left (s 0) on −X with its Z toward +X; right on +X with its Z toward −X.
      holder.rotation.y = s === 0 ? Math.PI / 2 : -Math.PI / 2;
      holder.add(sideMesh);
      spin.add(holder);
      bevelParts.push(holder);
      sideMesh.userData.side = s;
    });
    // The cross pin and two spiders on it, turning with the case.
    const pin = maker.mesh(new THREE.CylinderGeometry(7 * MM, 7 * MM, 2 * (CASE_R - 6) * MM, 12), steel, keys.spider);
    caseSpin.add(pin);
    bevelParts.push(pin);
    for (const up of [1, -1]) {
      const holder = new THREE.Group();
      // Its own Z toward the middle (−up along Y), its body outward.
      holder.rotation.x = up > 0 ? Math.PI / 2 : -Math.PI / 2;
      const spin = new THREE.Group();
      holder.add(spin);
      const m = maker.mesh(spiderGeom, gearSteel, keys.spider);
      m.rotation.z = Math.PI / SPIDER_TEETH;
      spin.add(m);
      caseSpin.add(holder);
      this.spiders.push(spin);
      bevelParts.push(holder);
    }
    for (const device of ['open', 'plate', 'locked'] as const) this.devices[device].push(...bevelParts);
    const sideBack = bevelSize(side).cone * Math.cos((sideCone * Math.PI) / 180) + 4;
    if (built('plate')) this.buildPlates(sideBack);
    if (built('locked')) this.buildLock(sideBack);
  }

  /** Plate packs between each side gear and the case wall: outer plates turn with the case, inner ones with the side gear. */
  private buildPlates(sideBack: number): void {
    const { maker, caseSpin, sides, plate, darkSteel, keys } = this.o;
    sides.forEach((spin, s) => {
      const sign = s === 0 ? -1 : 1;
      const outers: THREE.BufferGeometry[] = [];
      const inners: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 7; k++) {
        const x = sign * (sideBack + 3 + k * 4.4);
        const g = (k % 2 === 0 ? ringX(30, CASE_R - 6, 2.2, x) : ringX(18, CASE_R - 16, 2.2, x));
        (k % 2 === 0 ? outers : inners).push(g);
      }
      const outer = maker.mesh(merge(outers), plate, keys.plates);
      caseSpin.add(outer);
      const inner = maker.mesh(merge(inners), darkSteel, keys.plates);
      spin.add(inner);
      this.devices.plate.push(outer, inner);
    });
  }

  /** The locked device: a dog collar on the right side gear's hub, in the case's teeth. */
  private buildLock(sideBack: number): void {
    const { maker, caseSpin, darkSteel, keys } = this.o;
    const collar = maker.mesh(ringX(18, 40, 12, sideBack + 10), darkSteel, keys.lock);
    const dogs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8;
      const d = new THREE.BoxGeometry(10 * MM, 10 * MM, 10 * MM);
      d.translate((sideBack + 10) * MM, Math.cos(a) * 44 * MM, Math.sin(a) * 44 * MM);
      dogs.push(d);
    }
    const lock = new THREE.Group();
    lock.add(collar, maker.mesh(merge(dogs), darkSteel, keys.lock));
    caseSpin.add(lock);
    this.devices.locked.push(lock);
  }

  /** The helical device: two helical side gears and pairs of pinions in pockets of the case, parallel to the axle. */
  private buildHelical(): void {
    const { maker, quality, caseSpin, sides, gearSteel, keys } = this.o;
    const hSide = maker.keep(acquireGearGeometry({ teeth: HELICAL_SIDE_TEETH, module: HELICAL_MODULE as Millimetres, helix: 25 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: HELICAL_FACE as Millimetres, boreRadius: 10 }, quality));
    const hPin = maker.keep(acquireGearGeometry({ teeth: HELICAL_PINION_TEETH, module: HELICAL_MODULE as Millimetres, helix: -25 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: (HELICAL_FACE * 1.7) as Millimetres, boreRadius: 0 }, quality));
    const rSide = (HELICAL_SIDE_TEETH * HELICAL_MODULE) / 2 / Math.cos((25 * Math.PI) / 180);
    const rPin = (HELICAL_PINION_TEETH * HELICAL_MODULE) / 2 / Math.cos((25 * Math.PI) / 180);
    sides.forEach((spin, s) => {
      const holder = new THREE.Group();
      holder.rotation.y = Math.PI / 2;
      holder.position.x = (s === 0 ? -1 : 1) * (HELICAL_FACE / 2 + 2) * MM;
      holder.add(maker.mesh(hSide, gearSteel, keys.helical));
      spin.add(holder);
      this.devices.helical.push(holder);
    });
    for (let k = 0; k < HELICAL_PAIRS; k++) {
      const a = (k * TAU) / HELICAL_PAIRS;
      for (const s of [0, 1]) {
        const ang = a + (s === 0 ? -0.33 : 0.33);
        const r = rSide + rPin + 0.5;
        const holder = new THREE.Group();
        holder.rotation.y = Math.PI / 2;
        holder.position.set((s === 0 ? -1 : 1) * 14 * MM, Math.cos(ang) * r * MM, Math.sin(ang) * r * MM);
        const spinP = new THREE.Group();
        holder.add(spinP);
        spinP.add(maker.mesh(hPin, gearSteel, keys.helical));
        caseSpin.add(holder);
        this.helicalPinions.push({ spin: spinP, sign: s === 0 ? 1 : -1 });
        this.devices.helical.push(holder);
      }
    }
  }

  /** Shows one of the devices built. */
  show(device: DiffDevice): void {
    if (device === this.device) return;
    this.device = device;
    for (const parts of Object.values(this.devices)) for (const p of parts) p.visible = false;
    for (const p of this.devices[device]) p.visible = true;
  }

  get shown(): DiffDevice | null {
    return this.device;
  }

  /** Turns the spiders and the helical pinions in the case for the side gears' angles, rad, forward positive. */
  turn(left: number, right: number): void {
    const half = (left - right) / 2;
    const spin = wrap(-half * SIDE_TO_SPIDER);
    for (const s of this.spiders) s.rotation.z = -spin;
    const helical = (half * HELICAL_SIDE_TEETH) / HELICAL_PINION_TEETH;
    for (const p of this.helicalPinions) p.spin.rotation.z = wrap(p.sign * helical);
  }

  /** Each spider gear's angle on its pin as drawn, relative to the case, rad. */
  spiderAngles(): number[] {
    return this.spiders.map((s) => s.rotation.z);
  }
}

/** A flat ring round scene X: radii and thickness in mm, its middle at x mm. */
export function ringX(rIn: number, rOut: number, width: number, x: number): THREE.BufferGeometry {
  const h = width / 2;
  const g = lathe([[rIn, -h], [rOut, -h], [rOut, h], [rIn, h], [rIn, -h]], 36);
  g.rotateY(Math.PI / 2);
  g.translate(x * MM, 0, 0);
  return g;
}
