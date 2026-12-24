// The tooth lab's pair on the stage (stage K8, demonstration 7): the pinion and the wheel with the teeth the rack cut
// (drivetrain/tooth-lab.ts), so an undercut pinion shows its waist, extruded along their helices with gear-mesh.ts.
// On the front face: the base circles, the line of action between them with its active stretch, and a dot where each
// pair touches in that section; across the face, a bar along each contact line, which slants on a helical pair. In
// the X-ray view the gears turn to glass, so the contact lines show inside the teeth. With a phase error that binds,
// the points where the teeth stand in each other light red.
//
// Frame: the gear axes on Z, the front face toward +Z; the pinion at the origin, the wheel straight above it (+Y).
// Angles clockwise seen from the front, as gear-geometry.ts. 1 scene unit = 100 mm (MM).

import * as THREE from 'three';
import { generatedOutline, LAB_PAIR, profileHalfAngle, wheelCentre, wheelAngle, type LabGear, type LabPair } from '../../drivetrain/tooth-lab.ts';
import type { Millimetres, Radians } from '../../shared/units.ts';
import { MM } from '../geometry.ts';
import { tag, type ViewMode } from '../model-types.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { DAMAGE } from '../palette.ts';
import { buildGearGeometry, twistAt, type MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase } from './scene-base.ts';

/** What the pair draws in a frame. */
export interface ToothPairFrame {
  /** Pinion angle, rad. */
  theta: number;
  /** The teeth stand in each other: the points light and the gears tint. */
  jammed: boolean;
  /** Where they do, in the front section, mm (pairs of x, y in the gears' frame). */
  overlap: ReadonlyArray<readonly [number, number]>;
}

/** The view the lab opens from: mostly the front face, a little from above and the right. */
export const TOOTH_PAIR_HOME: [number, number, number] = [0.32, 0.38, 1];

const MAX_LINES = 10;
const MAX_OVERLAP = 600;
const LINE_COLOR = new THREE.Color('#1d6f9f');
const ACTIVE_COLOR = new THREE.Color('#e0a12b');
const CONTACT_COLOR = new THREE.Color('#ffcf4a');
const JAM = new THREE.Color(DAMAGE);

/** Points per flank of the 3D outline. */
const STEPS: Record<MeshQuality, number> = { high: 16, low: 10 };

export class ToothPairModel extends GearboxSceneBase {
  readonly lab: LabPair;
  /** The part cards in the lab's words (SceneModel.parts). */
  readonly parts: PartDictionary;
  private readonly pinion: THREE.Mesh;
  private readonly wheel: THREE.Mesh;
  private readonly gearSolids: THREE.MeshStandardMaterial[] = [];
  private readonly gearGlass: THREE.MeshStandardMaterial[] = [];
  private readonly lines: THREE.InstancedMesh;
  private readonly dots: THREE.InstancedMesh;
  private readonly overlapDots: THREE.InstancedMesh;
  private readonly front: number;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly dir = new THREE.Vector3();
  private readonly pa = new THREE.Vector3();
  private readonly pb = new THREE.Vector3();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  /** Everything drawn; the stage frames the invisible box round the mesh instead (userData.noFit). */
  private readonly content = new THREE.Group();
  private jammed = false;
  private overlapShown: ReadonlyArray<readonly [number, number]> | null = null;

  constructor(lab: LabPair, quality: MeshQuality = 'high', parts: PartDictionary = {}) {
    super();
    this.lab = lab;
    this.parts = parts;
    const b = LAB_PAIR.faceWidth;
    this.front = (b / 2 + 0.4) * MM;
    const pinionSteel = this.own(new THREE.MeshStandardMaterial({ color: '#c3c8cd', metalness: 1, roughness: 0.3 }));
    const wheelSteel = this.own(new THREE.MeshStandardMaterial({ color: '#9fa6ad', metalness: 1, roughness: 0.34 }));
    this.gearSolids.push(pinionSteel, wheelSteel);
    this.gearGlass.push(this.glass('#c3c8cd', 0.22, 0.65), this.glass('#9fa6ad', 0.22, 0.65));
    this.pinion = tag(this.gearMesh(lab.pinion, pinionSteel, quality), 'gbx-lab-pinion');
    this.wheel = tag(this.gearMesh(lab.wheel, wheelSteel, quality), 'gbx-lab-wheel');
    const wc = wheelCentre(lab);
    this.wheel.position.set(wc.x * MM, wc.y * MM, 0);
    this.content.add(this.pinion, this.wheel);

    // Shafts through the bores.
    const shaftMat = this.own(new THREE.MeshStandardMaterial({ color: '#6f767d', metalness: 0.9, roughness: 0.45 }));
    for (const [gear, centre] of [[lab.pinion, { x: 0, y: 0 }], [lab.wheel, wc]] as const) {
      const r = boreOf(gear);
      // From just proud of the front face back out behind the gear.
      const shaft = tag(new THREE.Mesh(new THREE.CylinderGeometry(r * MM, r * MM, (b + 32) * MM, 32), shaftMat), 'gbx-lab-shaft');
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(centre.x * MM, centre.y * MM, -15 * MM);
      this.content.add(shaft);
    }

    // Base circles and the line of action on the front face.
    const lineMat = this.basic(new THREE.MeshBasicMaterial({ color: LINE_COLOR }));
    for (const [gear, centre] of [[lab.pinion, { x: 0, y: 0 }], [lab.wheel, wc]] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(gear.geometry.rb * MM, 0.25 * MM, 6, 160), lineMat);
      ring.position.set(centre.x * MM, centre.y * MM, this.front);
      tag(ring, 'gbx-lab-base-circle');
      this.content.add(ring);
    }
    const t1 = this.onLine(0);
    const t2 = this.onLine(lab.lineLength);
    this.content.add(tag(this.bar(t1, t2, 0.35, lineMat), 'gbx-lab-line'));
    const active = this.basic(new THREE.MeshBasicMaterial({ color: ACTIVE_COLOR }));
    this.content.add(tag(this.bar(this.onLine(lab.pathStart), this.onLine(lab.pathEnd), 0.8, active), 'gbx-lab-line'));

    // Contact lines across the face, contact dots on the front section, overlap points.
    const lineGeo = new THREE.CylinderGeometry(0.7 * MM, 0.7 * MM, 1, 8);
    this.lines = new THREE.InstancedMesh(lineGeo, this.basic(new THREE.MeshBasicMaterial({ color: CONTACT_COLOR })), MAX_LINES);
    this.lines.count = 0;
    this.lines.frustumCulled = false;
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1.6 * MM, 14, 10), this.basic(new THREE.MeshBasicMaterial({ color: CONTACT_COLOR })), MAX_LINES);
    this.dots.count = 0;
    this.dots.frustumCulled = false;
    this.overlapDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7 * MM, 8, 6), this.basic(new THREE.MeshBasicMaterial({ color: JAM })), MAX_OVERLAP);
    this.overlapDots.count = 0;
    this.overlapDots.frustumCulled = false;
    tag(this.lines, 'gbx-lab-contact');
    tag(this.dots, 'gbx-lab-contact');
    this.content.add(this.lines, this.dots, this.overlapDots);
    // The camera frames the two gears whole, or the wheel would stand behind the page's name: the box is their height
    // alone, as the widest of them is narrower than that. The mesh drawn large is the card's own figure.
    this.content.userData.noFit = true;
    this.mounted.add(this.content);
    const foot = -lab.pinion.geometry.ra;
    const top = wc.y + lab.wheel.geometry.ra;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(b * MM, (top - foot) * MM, b * MM), lineMat);
    frame.position.set(0, ((top + foot) / 2) * MM, 0);
    frame.visible = false;
    this.mounted.add(frame);
    this.setView('xray');
  }

  /** The overlay's unlit materials, disposed with the model. */
  private readonly basics: THREE.Material[] = [];

  private basic<T extends THREE.Material>(material: T): T {
    this.basics.push(material);
    return material;
  }

  override dispose(): void {
    super.dispose();
    for (const m of this.basics) m.dispose();
    this.basics.length = 0;
  }

  private gearMesh(gear: LabGear, material: THREE.Material, quality: MeshQuality): THREE.Mesh {
    const outline = generatedOutline(gear.geometry, gear.tooth, STEPS[quality], this.lab.thinning);
    const geometry = buildGearGeometry({ ...gear.shape, boreRadius: boreOf(gear) }, quality, outline);
    return new THREE.Mesh(geometry, material);
  }

  /** The point at distance s from T1 along the line of action, in the front plane, scene units (into `out`). */
  private onLine(s: number, out = new THREE.Vector3()): THREE.Vector3 {
    const g = this.lab.pinion.geometry;
    const t1 = -this.lab.pair.alphaWt;
    return out.set((g.rb * Math.sin(t1) + s * Math.cos(t1)) * MM, (g.rb * Math.cos(t1) - s * Math.sin(t1)) * MM, this.front);
  }

  private bar(a: THREE.Vector3, b: THREE.Vector3, radiusMm: number, material: THREE.Material): THREE.Mesh {
    const length = a.distanceTo(b);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusMm * MM, radiusMm * MM, Math.max(length, 1e-6), 8), material);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(this.up, this.dir.copy(b).sub(a).normalize());
    return mesh;
  }

  override setView(view: ViewMode): void {
    super.setView(view);
    const glass = view === 'xray';
    this.pinion.material = glass ? this.gearGlass[0]! : this.gearSolids[0]!;
    this.wheel.material = glass ? this.gearGlass[1]! : this.gearSolids[1]!;
    this.pinion.castShadow = this.wheel.castShadow = !glass;
  }

  update(frame: ToothPairFrame): void {
    const lab = this.lab;
    this.pinion.rotation.z = -frame.theta;
    this.wheel.rotation.z = -wheelAngle(lab, frame.theta as Radians);
    if (frame.jammed !== this.jammed) {
      this.jammed = frame.jammed;
      for (const m of this.gearSolids) {
        if (frame.jammed) m.emissive.copy(JAM).multiplyScalar(0.35);
        else m.emissive.setRGB(0, 0, 0);
      }
    }
    this.showContacts(frame.theta, frame.jammed);
    if (frame.overlap !== this.overlapShown) {
      this.overlapShown = frame.overlap;
      const n = Math.min(MAX_OVERLAP, frame.overlap.length);
      for (let i = 0; i < n; i++) {
        const [x, y] = frame.overlap[i]!;
        this.m.makeTranslation(x * MM, y * MM, this.front);
        this.overlapDots.setMatrixAt(i, this.m);
      }
      this.overlapDots.count = n;
      this.overlapDots.instanceMatrix.needsUpdate = true;
    }
  }

  /**
   * The contact lines: pair k's contact lies at s_k(z) = s_k + r_b·Δθ(z) along the line of action, Δθ(z) the turn of
   * the pinion's teeth at depth z (gear-mesh.ts twistAt), and is drawn where that stays inside the active stretch.
   */
  private showContacts(theta: number, jammed: boolean): void {
    const lab = this.lab;
    const g = lab.pinion.geometry;
    const b = LAB_PAIR.faceWidth;
    const half = b / 2;
    let lines = 0;
    let dots = 0;
    if (!jammed) {
      const alpha = lab.pair.alphaWt;
      const rw = g.rb / Math.cos(alpha);
      // As tooth-lab.ts contactCount: the driving flank of tooth k meets the line at s_k in the middle section.
      const s0 = g.rb * (theta + profileHalfAngle(g, lab.pinion.tooth, rw as Millimetres, lab.thinning) + Math.tan(alpha));
      const p = lab.pbt;
      const front = g.rb * twistAt(g, half);
      const back = g.rb * twistAt(g, -half);
      const lo = lab.pathStart;
      const hi = lab.pathEnd;
      const first = Math.floor((lo - Math.max(Math.abs(front), Math.abs(back)) - s0) / p) - 1;
      const last = Math.ceil((hi + Math.max(Math.abs(front), Math.abs(back)) - s0) / p) + 1;
      for (let k = first; k <= last && lines < MAX_LINES; k++) {
        const s = s0 + k * p;
        const sf = s + front;
        const sb = s + back;
        // Clip the segment from (sf, +half) to (sb, −half) to [lo, hi].
        let u0 = 0;
        let u1 = 1;
        const ds = sb - sf;
        if (Math.abs(ds) < 1e-9) {
          if (sf < lo || sf > hi) continue;
        } else {
          const a = (lo - sf) / ds;
          const c = (hi - sf) / ds;
          u0 = Math.max(u0, Math.min(a, c));
          u1 = Math.min(u1, Math.max(a, c));
          if (u0 >= u1) continue;
        }
        const pa = this.onLine(sf + ds * u0, this.pa);
        pa.z = (half - b * u0) * MM;
        const pb = this.onLine(sf + ds * u1, this.pb);
        pb.z = (half - b * u1) * MM;
        const length = pa.distanceTo(pb);
        this.v.copy(pa).add(pb).multiplyScalar(0.5);
        this.q.setFromUnitVectors(this.up, this.dir.copy(pb).sub(pa).normalize());
        this.scale.y = Math.max(length, 1e-4);
        this.m.compose(this.v, this.q, this.scale);
        this.lines.setMatrixAt(lines++, this.m);
        if (sf >= lo && sf <= hi) {
          this.m.makeTranslation(this.onLine(sf, this.v));
          this.dots.setMatrixAt(dots++, this.m);
        }
      }
    }
    this.lines.count = lines;
    this.dots.count = dots;
    this.lines.instanceMatrix.needsUpdate = true;
    this.dots.instanceMatrix.needsUpdate = true;
  }
}

/** A bore well inside the root circle, at most a 28 mm shaft. */
const boreOf = (gear: LabGear): number => Math.min(14, 0.4 * gear.geometry.rf);
