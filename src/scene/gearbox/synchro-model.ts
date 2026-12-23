// One synchroniser in close-up for the slow-motion lab (stage K4, demonstration 4): the hub on its shaft, the sleeve
// with its inner splines and their pointed ends, the brass blocker ring with its cone and chamfered teeth, the gear's
// cone and dog ring, three struts and the fork. Sizes come from the SynchroDef (cone and chamfer radii, dog teeth,
// travel, roof angle) and are drawn to scale; what the data does not give (widths, the gear) is an estimate.
//
// The picture is in the hub's frame: the hub, the sleeve and the fork stand, the gear turns at the slip Δω (that is
// what the ring has to stop), and the ring turns by its own few degrees. A sector of the sleeve is cut away toward the
// camera, so its teeth can be seen meeting the ring's chamfers. An arrow round the gear shows Δω, one on the fork the
// sleeve force; the brass warms with the cone's torque and the dog teeth flash while they are being crunched.
//
// Axis Z is the shaft; the sleeve moves toward +Z, where the gear is. 1 scene unit = 100 mm (MM).

import * as THREE from 'three';
import type { SynchroDef } from '../../drivetrain/spec.ts';
import { SLEEVE_AT } from '../../drivetrain/synchro.ts';
import { MM } from '../geometry.ts';
import { brassMaterial } from '../materials.ts';
import { tag } from '../model-types.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';

/** What the model draws in a frame. */
export interface SynchroFrame {
  /** Sleeve position, share of travel. */
  x: number;
  /** Ring turned from its free position, in pitches of the dog teeth (±0.5 blocks). */
  ring: number;
  /** Gear angle relative to the hub, rad. */
  gear: number;
  /** Slip relative to its value at the start, −1…1: the Δω arrow. */
  slip: number;
  /** Cone torque over its full value, 0…1: how warm the brass looks. */
  cone: number;
  /** The sleeve skips over the dog teeth. */
  crunch: boolean;
  /** Sleeve force over the most the lab gives, 0…1: the fork's arrow. */
  force: number;
}

const TAU = Math.PI * 2;
/** Tooth depth of the splines and the dog teeth, mm [estimate]. */
const TOOTH_DEPTH = 3.5;
/** Share of the pitch a tooth takes at its pitch line [estimate]. */
const TOOTH_SHARE = 0.42;
/** Hub width along the shaft, mm, sleeve the same [estimate]. */
const HUB_W = 16;
/** Ring and dog teeth length behind their chamfers, mm [estimate]. */
const DOG_BODY = 3.5;
/** Sector of the sleeve cut away toward the camera, rad, and its middle in the XY plane. */
const CUT = (110 * Math.PI) / 180;
/** Camera direction the lab looks from (XY part decides where the cut faces). */
export const SYNCHRO_HOME: [number, number, number] = [-0.8, 0.6, -0.55];
const CUT_AT = Math.atan2(SYNCHRO_HOME[1], SYNCHRO_HOME[0]);
const GEAR_TEETH = 41;
/** The Δω arrow's arc length goes in steps of this many radians. */
const ARC_STEP = 0.05;
const GEAR_W = 12;
const HOT = new THREE.Color('#ff7a2a');
const CRUNCH = new THREE.Color('#ff3b30');

/**
 * One straight tooth along Z from z = 0 to `length`, `width` wide across and between radii rIn and rOut, with a
 * pointed roof of height `roof` beyond `length` (0 for a plain spline). Local X across the tooth, Y radial.
 */
function toothGeometry(width: number, rIn: number, rOut: number, length: number, roof: number): THREE.BufferGeometry {
  const h = width / 2;
  const p: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]): void => void p.push(...a, ...b, ...c, ...a, ...c, ...d);
  const tri = (a: number[], b: number[], c: number[]): void => void p.push(...a, ...b, ...c);
  const v = (x: number, y: number, z: number): number[] => [x * MM, y * MM, z * MM];
  const top = length + roof;
  // Base, the two flanks, the roof (or the flat end), the two radial faces.
  quad(v(-h, rIn, 0), v(-h, rOut, 0), v(h, rOut, 0), v(h, rIn, 0));
  quad(v(-h, rIn, 0), v(-h, rIn, length), v(-h, rOut, length), v(-h, rOut, 0));
  quad(v(h, rIn, 0), v(h, rOut, 0), v(h, rOut, length), v(h, rIn, length));
  if (roof > 0) {
    quad(v(-h, rIn, length), v(0, rIn, top), v(0, rOut, top), v(-h, rOut, length));
    quad(v(h, rIn, length), v(h, rOut, length), v(0, rOut, top), v(0, rIn, top));
    tri(v(-h, rOut, length), v(0, rOut, top), v(h, rOut, length));
    tri(v(-h, rIn, length), v(h, rIn, length), v(0, rIn, top));
  } else quad(v(-h, rIn, length), v(h, rIn, length), v(h, rOut, length), v(-h, rOut, length));
  quad(v(-h, rOut, 0), v(-h, rOut, length), v(h, rOut, length), v(h, rOut, 0));
  quad(v(-h, rIn, 0), v(h, rIn, 0), v(h, rIn, length), v(-h, rIn, length));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** A ring of `count` teeth round Z at angles offset + k·2π/count, those inside `skip` left out; flipped points the roof to −Z. */
function toothRing(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, offset: number, flip: boolean, skip?: (angle: number) => boolean): THREE.InstancedMesh {
  const angles: number[] = [];
  for (let k = 0; k < count; k++) {
    const a = offset + (k * TAU) / count;
    if (!skip?.(a)) angles.push(a);
  }
  const mesh = new THREE.InstancedMesh(geometry, material, angles.length);
  const m = new THREE.Matrix4();
  const flipM = new THREE.Matrix4().makeRotationY(Math.PI);
  angles.forEach((a, i) => {
    // Local Y (radial) to the angle a: rotate about Z by a − 90°.
    m.makeRotationZ(a - Math.PI / 2);
    if (flip) m.multiply(flipM);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Whether an angle in the XY plane lies in the sleeve's cut-away sector. */
const inCut = (a: number): boolean => Math.abs(Math.atan2(Math.sin(a - CUT_AT), Math.cos(a - CUT_AT))) < CUT / 2;

export class SynchroModel extends GearboxSceneBase {
  readonly def: SynchroDef;
  private readonly sleeve = new THREE.Group();
  private readonly fork = new THREE.Group();
  private readonly struts = new THREE.Group();
  private readonly ringGroup = new THREE.Group();
  private readonly gearGroup = new THREE.Group();
  private readonly slipArrow: THREE.Group;
  private readonly forceArrow: THREE.Group;
  private readonly brass: THREE.MeshStandardMaterial;
  private readonly dogSteel: THREE.MeshStandardMaterial;
  private readonly sleeveSteel: THREE.MeshStandardMaterial;
  private readonly pitch: number;
  private readonly travelMm: number;
  private readonly arrowMaterial: THREE.MeshBasicMaterial;
  private readonly forceMaterial: THREE.MeshBasicMaterial;
  /** The chamfers' roof height over the travel: how far the sleeve rides back over a dog tooth's roof. */
  readonly roofShare: number;
  /** The Δω arc in steps of ARC_STEP rad, built once each as the slip passes them: no geometry per frame. */
  private readonly arcs = new Map<number, THREE.TorusGeometry>();

  constructor(def: SynchroDef) {
    super();
    this.def = def;
    const z = def.dogTeeth;
    this.pitch = TAU / z;
    this.travelMm = def.travel;
    const rTeeth = def.chamferRadius;
    const rIn = rTeeth - TOOTH_DEPTH / 2;
    const rOut = rTeeth + TOOTH_DEPTH / 2;
    const width = (TOOTH_SHARE * TAU * rTeeth) / z;
    const half = width / 2;
    const gamma = (def.chamfer * Math.PI) / 180;
    const roof = half / Math.tan(gamma);
    this.roofShare = roof / def.travel;
    const shaftR = Math.max(10, def.coneRadius - 19);
    const hubHalf = HUB_W / 2;

    const steel = this.own(new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 1, roughness: 0.32 }));
    const dark = this.own(new THREE.MeshStandardMaterial({ color: '#8b9198', metalness: 1, roughness: 0.42 }));
    this.sleeveSteel = this.own(new THREE.MeshStandardMaterial({ color: '#d2d6da', metalness: 1, roughness: 0.25, side: THREE.DoubleSide }));
    this.dogSteel = this.own(new THREE.MeshStandardMaterial({ color: '#c4c7ca', metalness: 1, roughness: 0.3 }));
    this.brass = this.own(brassMaterial());
    const fork = this.own(new THREE.MeshStandardMaterial({ color: '#6f7780', metalness: 0.7, roughness: 0.5 }));

    // Shaft.
    const shaft = tag(new THREE.Mesh(new THREE.CylinderGeometry(shaftR * MM, shaftR * MM, 64 * MM, 48), dark), 'gbx-mainshaft');
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 14 * MM;
    this.mounted.add(shaft);

    // Hub: a body on the shaft's splines, its outer splines carrying the sleeve.
    const hubBody = tag(new THREE.Mesh(lathe([[shaftR, -hubHalf], [rIn, -hubHalf], [rIn, hubHalf], [shaftR, hubHalf], [shaftR, -hubHalf]], 72), steel), 'gbx-synchro-hub');
    this.mounted.add(hubBody);
    const spline = toothGeometry(width, rIn - 0.2, rOut - 0.6, HUB_W, 0);
    spline.translate(0, 0, -hubHalf * MM);
    const hubTeeth = tag(toothRing(spline, steel, z, 0, false), 'gbx-synchro-hub');
    this.mounted.add(hubTeeth);

    // Struts in three slots of the hub, under the sleeve.
    const strutGeo = new THREE.BoxGeometry(4 * MM, 3 * MM, 12 * MM);
    for (let k = 0; k < 3; k++) {
      const a = this.pitch / 2 + (k * TAU) / 3;
      const strut = tag(new THREE.Mesh(strutGeo, dark), 'gbx-synchro-strut');
      const r = rIn - 1.2;
      strut.position.set(Math.cos(a) * r * MM, Math.sin(a) * r * MM, 0);
      strut.rotation.z = a - Math.PI / 2;
      this.struts.add(strut);
    }
    this.mounted.add(this.struts);

    // Sleeve: its outer body with the fork groove, a sector cut away, and inner splines with pointed ends toward the gear.
    const sleeveR = rOut + 8;
    const groove = 3;
    const gw = 5;
    const phiStart = CUT_AT + CUT / 2 + Math.PI / 2;
    const body = new THREE.LatheGeometry(
      [
        [rOut, -hubHalf], [sleeveR, -hubHalf], [sleeveR, -gw / 2], [sleeveR - groove, -gw / 2], [sleeveR - groove, gw / 2], [sleeveR, gw / 2],
        [sleeveR, hubHalf], [rOut, hubHalf], [rOut, -hubHalf],
      ].map(([r, zz]) => new THREE.Vector2(r! * MM, zz! * MM)),
      96,
      phiStart,
      TAU - CUT,
    );
    body.rotateX(Math.PI / 2);
    const sleeveMesh = tag(new THREE.Mesh(body, this.sleeveSteel), 'gbx-synchro-sleeve');
    this.sleeve.add(sleeveMesh);
    const sleeveToothGeo = toothGeometry(width, rIn + 0.6, rOut + 0.2, HUB_W, roof);
    sleeveToothGeo.translate(0, 0, -hubHalf * MM);
    const sleeveTeeth = tag(toothRing(sleeveToothGeo, this.sleeveSteel, z, this.pitch / 2, false, inCut), 'gbx-synchro-sleeve');
    this.sleeve.add(sleeveTeeth);
    this.mounted.add(this.sleeve);

    // Fork in the groove, the upper half, not turning; the force arrow on it.
    const forkGeo = new THREE.TorusGeometry((sleeveR - groove / 2) * MM, 1.8 * MM, 10, 48, Math.PI);
    const forkMesh = tag(new THREE.Mesh(forkGeo, fork), 'gbx-fork');
    this.fork.add(forkMesh);
    const rail = tag(new THREE.Mesh(new THREE.BoxGeometry(6 * MM, 10 * MM, 4 * MM), fork), 'gbx-fork');
    rail.position.y = (sleeveR + 4) * MM;
    this.fork.add(rail);
    this.forceMaterial = new THREE.MeshBasicMaterial({ color: '#5ab0ff' });
    this.forceArrow = this.arrow(this.forceMaterial);
    this.forceArrow.position.y = (sleeveR + 12) * MM;
    this.fork.add(this.forceArrow);
    // The fork's half ring away from the cut, so it does not cross the teeth the camera looks at.
    this.fork.rotation.z = CUT_AT - Math.PI / 2 - 1.9;
    this.mounted.add(this.fork);

    // Where the parts sit along Z (see synchro.ts SLEEVE_AT): the sleeve's tooth tips at x = 0 stand at hubHalf + roof;
    // the ring's chamfers meet them, a quarter pitch apart across, at the chamfers' station; the dog teeth's tips are
    // reached at their own station.
    const travel = this.travelMm;
    const sleeveTip = hubHalf + roof;
    const overlap = (roof * (0.25 * TAU * rTeeth)) / z / half;
    const ringTip = sleeveTip + travel * SLEEVE_AT.chamfers - overlap;
    const ringBody = Math.max(1, travel * (SLEEVE_AT.passed - SLEEVE_AT.chamfers) - 0.6);
    const dogTip = sleeveTip + travel * SLEEVE_AT.dogs;

    // Blocker ring: the brass cone body inside, its teeth outside at the sleeve's end, chamfers toward the sleeve.
    const coneW = def.coneWidth ?? 8;
    const alpha = (def.coneHalfAngle * Math.PI) / 180;
    const rc = def.coneRadius;
    const dr = (coneW / 2) * Math.tan(alpha);
    const ringStart = ringTip + roof;
    const ringCone = lathe(
      [[rc + dr, ringStart], [rIn - 0.4, ringStart], [rIn - 0.4, ringStart + ringBody + 1.5], [rc + 2.5, ringStart + coneW], [rc - dr, ringStart + coneW], [rc + dr, ringStart]],
      96,
    );
    const ringMesh = tag(new THREE.Mesh(ringCone, this.brass), 'gbx-blocker-ring');
    this.ringGroup.add(ringMesh);
    const ringToothGeo = toothGeometry(width, rIn - 0.6, rOut - 0.2, ringBody, roof);
    // Roof toward −Z: flip about Y puts it at −z, so translate the body to start at ringTip + roof … ringStart + body.
    const ringTeeth = tag(toothRing(ringToothGeo, this.brass, z, 0, true), 'gbx-blocker-ring');
    ringTeeth.position.z = (ringStart + ringBody) * MM;
    this.ringGroup.add(ringTeeth);
    this.mounted.add(this.ringGroup);

    // The gear: its cone under the ring, the dog ring on its face, its own teeth beyond.
    const gearStart = ringStart + coneW + 0.5;
    const gearCone = lathe(
      [[shaftR, ringStart + 0.8], [rc - dr - 0.3, ringStart + 0.8], [rc + dr - 0.3, ringStart + coneW + 0.3], [rc + dr, gearStart], [shaftR, gearStart], [shaftR, ringStart + 0.8]],
      96,
    );
    this.gearGroup.add(tag(new THREE.Mesh(gearCone, steel), 'gbx-gear-loose'));
    const dogToothGeo = toothGeometry(width, rIn - 0.6, rOut - 0.2, DOG_BODY, roof);
    const dogTeeth = tag(toothRing(dogToothGeo, this.dogSteel, z, 0, true), 'gbx-dog-ring');
    dogTeeth.position.z = (dogTip + roof + DOG_BODY) * MM;
    this.gearGroup.add(dogTeeth);
    const dogBase = Math.max(dogTip + roof + DOG_BODY, gearStart);
    const dogDisc = lathe([[rc + dr, dogTip + roof + 1], [rOut + 0.5, dogTip + roof + 1], [rOut + 0.5, dogBase + 2], [rc + dr, dogBase + 2], [rc + dr, dogTip + roof + 1]], 96);
    this.gearGroup.add(tag(new THREE.Mesh(dogDisc, this.dogSteel), 'gbx-dog-ring'));
    const gearR = rOut + 16;
    const gearShape = new THREE.Shape();
    for (let k = 0; k < GEAR_TEETH; k++) {
      const a0 = (k / GEAR_TEETH) * TAU;
      const step = TAU / GEAR_TEETH;
      const at = (a: number, r: number): [number, number] => [Math.cos(a) * r * MM, Math.sin(a) * r * MM];
      if (k === 0) gearShape.moveTo(...at(a0, gearR - 4.5));
      else gearShape.lineTo(...at(a0, gearR - 4.5));
      gearShape.lineTo(...at(a0 + step * 0.22, gearR));
      gearShape.lineTo(...at(a0 + step * 0.5, gearR));
      gearShape.lineTo(...at(a0 + step * 0.72, gearR - 4.5));
    }
    gearShape.holes.push(new THREE.Path().absarc(0, 0, shaftR * MM, 0, TAU, true));
    const gearGeo = new THREE.ExtrudeGeometry(gearShape, { depth: GEAR_W * MM, bevelEnabled: false, curveSegments: 4 });
    const gearMesh = tag(new THREE.Mesh(gearGeo, steel), 'gbx-gear-loose');
    gearMesh.position.z = (dogBase + 2) * MM;
    this.gearGroup.add(gearMesh);
    this.arrowMaterial = new THREE.MeshBasicMaterial({ color: '#ffd27a' });
    this.slipArrow = this.curvedArrow(gearR + 6, this.arrowMaterial);
    this.slipArrow.position.z = (dogBase + 2 + GEAR_W / 2) * MM;
    this.mounted.add(this.gearGroup);
    this.mounted.add(this.slipArrow);

    // The model sits with its middle at the origin and its lowest point on the floor.
    const box = new THREE.Box3().setFromObject(this.mounted);
    const mid = box.getCenter(new THREE.Vector3());
    this.mounted.position.set(-mid.x, -box.min.y, -mid.z);
    this.update({ x: 0, ring: 0, gear: 0, slip: 0, cone: 0, crunch: false, force: 0 });
  }

  override dispose(): void {
    this.arrowMaterial.dispose();
    this.forceMaterial.dispose();
    // The arc on the arrow goes with the group; the cached ones not on it now go here.
    const shown = (this.slipArrow.getObjectByName('arc') as THREE.Mesh).geometry;
    for (const g of this.arcs.values()) if (g !== shown) g.dispose();
    this.arcs.clear();
    super.dispose();
  }

  /** A straight arrow along +Z: shaft and head. */
  private arrow(material: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2 * MM, 1.2 * MM, 1, 12), material);
    shaft.rotation.x = Math.PI / 2;
    shaft.name = 'shaft';
    const head = new THREE.Mesh(new THREE.ConeGeometry(3 * MM, 6 * MM, 16), material);
    head.rotation.x = Math.PI / 2;
    head.name = 'head';
    g.add(shaft, head);
    return g;
  }

  /** An arc arrow round Z at radius r (mm) over the top of the gear; its length set in update(). */
  private curvedArrow(r: number, material: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const arc = new THREE.Mesh(new THREE.TorusGeometry(r * MM, 1.4 * MM, 8, 48, 1), material);
    arc.name = 'arc';
    const head = new THREE.Mesh(new THREE.ConeGeometry(3.4 * MM, 7 * MM, 16), material);
    head.name = 'head';
    g.add(arc, head);
    g.userData.r = r;
    return g;
  }

  update(f: SynchroFrame): void {
    const travel = this.travelMm;
    const shift = f.x * travel * MM;
    this.sleeve.position.z = shift;
    this.fork.position.z = shift;
    // The struts ride with the sleeve until they reach the ring; then the sleeve passes over them.
    this.struts.position.z = Math.min(f.x, SLEEVE_AT.struts) * travel * MM;
    // The ring's few degrees: in the hub's frame its blocking position is a quarter pitch either way.
    this.ringGroup.rotation.z = f.ring * 0.5 * this.pitch;
    this.gearGroup.rotation.z = f.gear;

    // Δω arrow: an arc over the gear as long as the slip, pointing the way the gear turns past the hub.
    const s = Math.max(-1, Math.min(1, f.slip));
    const steps = Math.round((Math.abs(s) * 2.2) / ARC_STEP);
    const len = steps * ARC_STEP;
    this.slipArrow.visible = steps > 0;
    if (this.slipArrow.visible) {
      const r = (this.slipArrow.userData.r as number) * MM;
      const arc = this.slipArrow.getObjectByName('arc') as THREE.Mesh;
      const head = this.slipArrow.getObjectByName('head') as THREE.Mesh;
      const top = Math.PI / 2;
      // The torus arc runs from 0 to its arc angle.
      const start = s > 0 ? top - len / 2 : top + len / 2;
      let geometry = this.arcs.get(steps);
      if (!geometry) {
        geometry = new THREE.TorusGeometry(r, 1.4 * MM, 8, 32, len);
        geometry.userData.cached = true;
        this.arcs.set(steps, geometry);
      }
      // The arc the arrow was built with is not in the cache: it goes once the first cached one takes its place.
      if (arc.geometry !== geometry && arc.geometry.userData.cached !== true) arc.geometry.dispose();
      arc.geometry = geometry;
      arc.rotation.z = s > 0 ? start : start - len;
      const end = s > 0 ? start + len : start - len;
      head.position.set(Math.cos(end) * r, Math.sin(end) * r, 0);
      head.rotation.set(0, 0, end + (s > 0 ? 0 : Math.PI));
    }

    // Force arrow on the fork, along +Z.
    const fl = Math.max(0.05, f.force) * 30 * MM;
    const shaftMesh = this.forceArrow.getObjectByName('shaft') as THREE.Mesh;
    const headMesh = this.forceArrow.getObjectByName('head') as THREE.Mesh;
    shaftMesh.scale.set(1, fl, 1);
    shaftMesh.position.z = fl / 2 - 12 * MM;
    headMesh.position.z = fl - 12 * MM + 3 * MM;
    this.forceArrow.visible = f.force > 0.01;

    // Warm brass while the cone works; the dog teeth and the sleeve flash while they crunch.
    this.brass.emissive.copy(HOT).multiplyScalar(0.55 * Math.max(0, Math.min(1, f.cone)));
    const flash = f.crunch ? 0.6 : 0;
    this.dogSteel.emissive.copy(CRUNCH).multiplyScalar(flash);
    this.sleeveSteel.emissive.copy(CRUNCH).multiplyScalar(flash * 0.5);
  }
}
