// A drum brake in 3D (brakes plan, 3D → the drum): the drum cut open on the wheel's side, the back plate, two shoes with
// their linings, what presses them, the return springs, the adjuster and the parking lever with its cable. The drum
// inside a rear disc's hat, a parking brake, is the same model with the disc round it and the cable's expander for a
// cylinder. Everything is in the size of the brakes' record; which parts stand where follows from the layout's data in
// drum-layout.ts, and no code here asks whether it is a simplex, a duplex or a duo-servo.
//
// The shoes move by the travel the frame names, TRAVEL_SCALE times larger than life. The arrows are forces on the
// shoes: the drum's pressure on equal patches along each lining, from the integral that gives the torque; the drum's
// drag, orange where it pulls the shoe on and blue where it throws it off; and the push on each shoe's end. The
// pressure has one scale and the other three have another, both fixed by a leading shoe at the setup's full force, so
// that layouts of one size compare by eye.
//
// Scene units (1 = 100 mm) in the frame of the site's wheels: +X outwards along the axis, +Y up, +Z forwards, the
// linings' middle at the origin. A left wheel; the right one is its mirror image. Cards of the parts: drum-parts.ts.

import * as THREE from 'three';
import type { N } from '../../brakes/units.ts';
import { SCENE_PER_M } from '../../shared/units.ts';
import { arrowHeadGeometry, Arrows, arrowShaftGeometry, overlayMaterial } from '../arrows.ts';
import { castBumpTexture, glassMaterial } from '../materials.ts';
import { markDamaged, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { HIGHLIGHT, OVERLAY_WHITE, SHOE_FORCE } from '../palette.ts';
import {
  adjusterGeometry, axialOf, casingGeometry, cylinderGeometry, drumPort, holdDownGeometry, housingGeometry, leverGeometry, leverPlace, liningGeometry,
  pistonGeometry, plateGeometry, returnSpringGeometry, shoeGeometry, supportGeometry, trackGeometry, unitRodGeometry, type DrumAxial,
} from './drum-geometry.ts';
import { brakeMaterial, type BrakeLook } from './heat-material.ts';
import { DrumLayout, movedY, movedZ, newMotion, type DrumSetup, type Motion, type Pt, type Which } from './drum-layout.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { drumParts } from './drum-parts.ts';
import type { PartKey } from '../part-keys.ts';

const S = SCENE_PER_M;

export interface DrumFrame {
  /** Angle of the drum, rad, growing as the car goes forwards. */
  angle: number;
  /** Which way the wheel turns, or is about to. */
  forward: boolean;
  /** 0 the shoes at rest, 1 against the drum. */
  travel: number;
  /** Force on each shoe's end, from the cylinder or the cable. */
  forceN: N;
  /** What spreads the shoes: the cylinder's pistons, or the parking lever. */
  by: 'cylinder' | 'cable';
  /** Friction of the linings. */
  mu: number;
}

/** Arrows of the drum's pressure along each lining. */
export const PATCHES = 9;
/** Length of the longest arrows of a leading shoe at full force, scene units, on a drum of 115 mm. */
const PRESSURE_LENGTH = 0.36;
const FORCE_LENGTH = 0.6;
/**
 * No arrow is drawn longer than this, over the drum's radius: the second shoe of a duo-servo with a grippy lining, or
 * any shoe about to lock itself, would leave the stage. The pressures of such a shoe shrink together, so that their
 * run along the lining stays true.
 */
const LONGEST = { pressure: 1.1, force: 2 } as const;

/** The arrows after the patches of both shoes. */
const DRAG = 2 * PATCHES;
const PUSH = DRAG + 4;
const LINK = PUSH + 2;

/** One arrow as drawn: from a point along a vector, scene units, and the newtons it stands for. */
export interface DrawnForce {
  forceN: number;
  /** Shorter than its force asks: LONGEST. */
  capped: boolean;
}

interface Materials {
  iron: THREE.MeshStandardMaterial;
  ironGlass: THREE.MeshStandardMaterial;
  section: THREE.MeshStandardMaterial;
  hub: THREE.MeshStandardMaterial;
  plate: THREE.MeshStandardMaterial;
  shoe: THREE.MeshStandardMaterial;
  lining: THREE.MeshStandardMaterial;
  /** The second shoe's own, so that each can be marked by what the drum does to it (setShoeMark). */
  shoe1: THREE.MeshStandardMaterial;
  lining1: THREE.MeshStandardMaterial;
  cylinder: THREE.MeshStandardMaterial;
  cylinderGlass: THREE.MeshStandardMaterial;
  /** The same steel for each part that is made of it: a failure lights up one part, not all of its metal. */
  track: THREE.MeshStandardMaterial;
  support: THREE.MeshStandardMaterial;
  piston: THREE.MeshStandardMaterial;
  holdDown: THREE.MeshStandardMaterial;
  cable: THREE.MeshStandardMaterial;
  bright: THREE.MeshStandardMaterial;
  spring: THREE.MeshStandardMaterial;
  lever: THREE.MeshStandardMaterial;
  casing: THREE.MeshStandardMaterial;
}

function materials(): Materials {
  const bump = castBumpTexture();
  const steel = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: '#b9bdc1', metalness: 0.9, roughness: 0.3 });
  const shoe = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: '#a3acb3', metalness: 0.55, roughness: 0.45 });
  const lining = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: '#7a4f36', metalness: 0, roughness: 0.9 });
  return {
    iron: new THREE.MeshStandardMaterial({ color: '#5d6266', metalness: 0.75, roughness: 0.6, bumpMap: bump, bumpScale: 0.35 }),
    ironGlass: glassMaterial('#bcd9e4', 0.03, 0.4),
    /** The cut faces of a cutaway, painted as on a museum's. */
    section: new THREE.MeshStandardMaterial({ color: '#c9a86a', metalness: 0.1, roughness: 0.7 }),
    hub: new THREE.MeshStandardMaterial({ color: '#8d9093', metalness: 0.9, roughness: 0.35 }),
    plate: new THREE.MeshStandardMaterial({ color: '#2b3034', metalness: 0.4, roughness: 0.65 }),
    shoe: shoe(),
    lining: lining(),
    shoe1: shoe(),
    lining1: lining(),
    cylinder: new THREE.MeshStandardMaterial({ color: '#6b6f74', metalness: 0.7, roughness: 0.5, bumpMap: bump, bumpScale: 0.25 }),
    cylinderGlass: glassMaterial('#bcd9e4', 0.06, 0.55),
    track: steel(),
    support: steel(),
    piston: steel(),
    holdDown: steel(),
    cable: steel(),
    bright: new THREE.MeshStandardMaterial({ color: '#d8c48a', metalness: 0.8, roughness: 0.35 }),
    spring: new THREE.MeshStandardMaterial({ color: '#4c7fa8', metalness: 0.5, roughness: 0.4 }),
    lever: new THREE.MeshStandardMaterial({ color: '#c08a3e', metalness: 0.6, roughness: 0.45 }),
    casing: new THREE.MeshStandardMaterial({ color: '#232427', metalness: 0, roughness: 0.6 }),
  };
}

/** A mesh with a glass look for the X-ray. */
interface Shell {
  mesh: THREE.Mesh;
  solid: THREE.Material;
  glass: THREE.Material;
}

/** Where a return spring hooks in: a point of a shoe, or of the back plate. */
interface Hook {
  shoe: Which | null;
  z: number;
  y: number;
}

const SHOES: readonly Which[] = [0, 1];
const ALONG = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);

export class DrumBrakeModel implements SceneModel<DrumFrame> {
  readonly group = new THREE.Group();
  readonly layout: DrumLayout;
  readonly parts: PartDictionary;
  /** What each arrow stands for in the last frame: the patches of shoe 0, then those of shoe 1. */
  readonly pressures: readonly DrawnForce[] = Array.from({ length: DRAG }, () => ({ forceN: 0, capped: false }));
  /** The drum's drag on each shoe. */
  readonly drags: readonly [DrawnForce, DrawnForce] = [{ forceN: 0, capped: false }, { forceN: 0, capped: false }];
  private readonly x: DrumAxial;
  private readonly m = materials();
  /** Turns with the wheel. */
  private readonly spin = new THREE.Group();
  /** Back plate and what is bolted to it. */
  private readonly fixed = new THREE.Group();
  /** Shoes, springs, pins, adjuster and lever: in front of the plate, taken apart together. */
  private readonly middle = new THREE.Group();
  private readonly shoes: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private readonly motions: [Motion, Motion] = [newMotion(), newMotion()];
  private readonly shells: Shell[] = [];
  /** Shown only while the drum is cut open, and hidden in the mechanism view. */
  private readonly face: THREE.Mesh;
  private readonly section: THREE.Mesh;
  private readonly track: THREE.Mesh;
  private readonly notMechanism: THREE.Object3D[] = [];
  private readonly pistons: THREE.InstancedMesh;
  private readonly springs: THREE.InstancedMesh;
  private readonly holdDowns: THREE.InstancedMesh;
  private readonly hooks: Array<[Hook, Hook]> = [];
  private readonly link: THREE.Mesh | null;
  private readonly strut: THREE.Mesh | null;
  /** How far short of each shoe the strut ends once the shoes stand on the drum, metres as drawn. */
  private readonly strutSlack: number = 0;
  /** Per shoe, worked out once: the ways out to its patches and to its lining's middle, its pushed end, where the cable pushes it, its steady pin. */
  private readonly places: ReadonlyArray<{ patches: Pt[]; middle: Pt; toe: Pt; pulled: Pt; hold: Pt }>;
  private readonly lever: { mesh: THREE.Mesh; cable: THREE.Mesh; guide: THREE.Vector3; pin: Pt; eye: Pt; x: number } | null;
  private readonly arrows: Arrows;
  private readonly arrowMaterial = overlayMaterial(OVERLAY_WHITE);
  /** Scene units a newton: of the pressure's patches, and of the other forces. */
  readonly pressureScale: number;
  readonly forceScale: number;
  private view: ViewMode = 'solid';
  private cut = true;
  private explode = 0;
  private arrowsOn = true;
  private last: DrumFrame | null = null;
  private failures: Array<() => void> = [];
  private highlights: Array<() => void> = [];
  private readonly ghostBase = new Map<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean }>();
  private readonly orders = new Map<THREE.Object3D, number>();
  private readonly matrix = new THREE.Matrix4();
  private readonly from = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();

  constructor(setup: DrumSetup) {
    const layout = new DrumLayout(setup);
    this.layout = layout;
    this.parts = drumParts(layout.shoes.layout);
    const x = axialOf(layout);
    this.x = x;
    const m = this.m;
    const k = layout.k * 0.01;
    this.group.add(this.fixed, this.middle, this.spin);

    // ---- What turns with the wheel ----
    const housing = housingGeometry(layout, x, setup.disc);
    const drumKey = setup.disc ? 'brk.disc-hat' : 'brk.drum';
    const rim = this.mesh(this.spin, housing.rim, m.iron, drumKey, true);
    this.face = this.mesh(this.spin, housing.face, m.iron, drumKey, true);
    this.section = this.mesh(this.spin, housing.section, m.section, drumKey);
    const hub = this.mesh(this.spin, housing.hub, m.hub, 'brk.drum-hub', true);
    this.track = this.mesh(this.spin, trackGeometry(layout, x), m.track, drumKey);
    this.shells.push({ mesh: rim, solid: m.iron, glass: m.ironGlass });
    this.notMechanism.push(rim, hub);

    // ---- The back plate and what it carries ----
    const plate = this.mesh(this.fixed, plateGeometry(layout, x, setup.disc !== null), m.plate, 'brk.back-plate', true);
    this.notMechanism.push(plate);
    const support = supportGeometry(layout, x);
    if (support) this.mesh(this.fixed, support, m.support, layout.plan.adjuster === 'cams' ? 'brk.drum-adjuster' : 'brk.shoe-anchor');
    const pressed = setup.cylinderM === null ? 'brk.expander' : 'brk.wheel-cylinder';
    const cylinder = this.mesh(this.fixed, cylinderGeometry(layout, x), m.cylinder, pressed);
    this.shells.push({ mesh: cylinder, solid: m.cylinder, glass: m.cylinderGlass });

    // ---- The shoes ----
    for (const shoe of SHOES) {
      this.mesh(this.shoes[shoe], shoeGeometry(layout, shoe), shoe === 0 ? m.shoe : m.shoe1, 'brk.shoe', true);
      this.mesh(this.shoes[shoe], liningGeometry(layout, shoe), shoe === 0 ? m.lining : m.lining1, 'brk.lining');
      this.middle.add(this.shoes[shoe]);
    }
    this.pistons = tag(this.instances(pistonGeometry(layout), m.piston, 2), pressed);
    this.holdDowns = tag(this.instances(holdDownGeometry(layout, x), m.holdDown, 2), 'brk.hold-down');
    this.notMechanism.push(this.holdDowns);

    // ---- The springs between them ----
    for (const spring of layout.plan.springs) {
      const y = spring.y * layout.shoes.radiusM;
      const z = layout.webAt(0, layout.midR, y)[0];
      const front: Hook = { shoe: 0, z, y };
      const rear: Hook = { shoe: 1, z: -z, y };
      const pin: Hook = { shoe: null, z: 0, y: layout.pinY };
      if (spring.to === 'pin') this.hooks.push([front, pin], [rear, pin]);
      else this.hooks.push([rear, front]);
    }
    this.springs = tag(this.instances(returnSpringGeometry(layout.k), m.spring, this.hooks.length), 'brk.return-spring');

    // ---- The link that joins floating shoes, and the strut under the cylinder: the adjuster is on one of them, and a
    // parking lever needs the strut whatever the adjuster ----
    const { adjuster } = layout.plan;
    this.link = null;
    this.strut = null;
    if (adjuster === 'link') {
      const reach = layout.heelZ + 0.002 * layout.k;
      this.link = this.mesh(this.middle, adjusterGeometry(-reach, reach, -layout.footY, 0, layout.k), m.bright, 'brk.drum-adjuster');
    }
    if (adjuster === 'strut' || setup.lever) {
      this.strutSlack = layout.apart(1, true) / 2;
      const reach = layout.strutZ - this.strutSlack;
      // Half against the webs' edges and half against the lever's, which lies beside the web.
      this.strut = this.mesh(this.middle, adjusterGeometry(-reach, reach, layout.strutY, 2.6 * k, layout.k), m.bright, 'brk.drum-adjuster');
    }

    // ---- The parking lever on the second shoe, its strut and cable ----
    this.lever = null;
    if (setup.lever) {
      const place = leverPlace(layout);
      const lever = this.mesh(this.middle, leverGeometry(layout), m.lever, 'brk.parking-lever');
      const guide = new THREE.Vector3(x.plate + 3 * k, place.eye[1] * S, 0.28 * layout.shoes.radiusM * S);
      const cable = this.mesh(this.middle, unitRodGeometry(1.8 * k), m.cable, 'brk.parking-cable');
      this.mesh(this.fixed, casingGeometry(guide, layout.k), m.casing, 'brk.parking-cable');
      this.lever = { mesh: lever, cable, guide, pin: place.pin, eye: place.eye, x: place.x };
    } else if (setup.cylinderM === null) {
      const from = new THREE.Vector3(x.plate - 2 * k, layout.pushY * S, 0);
      this.mesh(this.fixed, casingGeometry(from, layout.k), m.casing, 'brk.parking-cable');
    }

    const { from: first, to: last } = layout.terms.pivot;
    this.places = ([0, 1] as const).map((shoe) => ({
      patches: Array.from({ length: PATCHES }, (_, i) => layout.at(shoe, 1, layout.patchAngle(i, PATCHES))),
      middle: layout.at(shoe, 1, (first + last) / 2),
      toe: layout.of(shoe, layout.toeZ, layout.pushY),
      pulled: layout.cablePoint(shoe),
      hold: layout.at(shoe, layout.midR, Math.PI / 2),
    }));

    // ---- The forces ----
    this.pressureScale = (PRESSURE_LENGTH * layout.k) / layout.referencePatch(PATCHES);
    this.forceScale = (FORCE_LENGTH * layout.k) / layout.referenceFriction();
    const colors: string[] = [];
    const widths: number[] = [];
    const add = (count: number, color: string, width: number): void => {
      for (let i = 0; i < count; i++) {
        colors.push(color);
        widths.push(width * layout.k);
      }
    };
    add(DRAG, SHOE_FORCE.pressure, 0.014);
    for (let i = 0; i < 2; i++) {
      add(1, SHOE_FORCE.dragOn, 0.028);
      add(1, SHOE_FORCE.dragOff, 0.028);
    }
    add(3, SHOE_FORCE.push, 0.024);
    this.arrows = new Arrows(arrowShaftGeometry(), arrowHeadGeometry(), this.arrowMaterial, colors, widths);
    this.group.add(this.arrows.shafts, this.arrows.heads);

    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) this.orders.set(o, o.renderOrder);
    });
    this.setView('solid');
    this.update({ angle: 0, forward: true, travel: 0, forceN: 0 as N, by: 'cylinder', mu: 0 });
  }

  private mesh(on: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, part: PartKey, shadow = false): THREE.Mesh {
    const mesh = tag(new THREE.Mesh(geometry, material), part);
    mesh.castShadow = shadow;
    on.add(mesh);
    return mesh;
  }

  private instances(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.middle.add(mesh);
    return mesh;
  }

  update(frame: DrumFrame): void {
    const f = (this.last ??= { ...frame });
    f.angle = frame.angle;
    f.forward = frame.forward;
    f.travel = frame.travel;
    f.forceN = frame.forceN;
    f.by = frame.by;
    f.mu = frame.mu;
    this.pose(f);
    this.drawForces(f);
  }

  private pose(f: DrumFrame): void {
    const { layout } = this;
    this.spin.rotation.x = f.angle;
    for (const shoe of SHOES) {
      const motion = layout.shoeMotion(shoe, f.travel, f.forward, this.motions[shoe]);
      const group = this.shoes[shoe];
      group.rotation.x = motion.angle;
      group.position.set(0, motion.y * S, motion.z * S);
    }

    // Each piston stands on the end of its own shoe; the cable leaves the cylinder's at rest, and an expander moves.
    const follow = f.by === 'cylinder' || layout.setup.cylinderM === null;
    for (const shoe of SHOES) {
      const { toe, hold } = this.places[shoe]!;
      const [tz, ty] = toe;
      const rest = Math.abs(tz) - layout.travelM;
      const z = follow ? Math.abs(movedZ(this.motions[shoe], tz, ty)) : rest;
      this.from.set(0, ty * S, Math.sign(tz) * z * S);
      this.turn.setFromAxisAngle(this.dir.set(1, 0, 0), tz < 0 ? Math.PI : 0);
      this.pistons.setMatrixAt(shoe, this.matrix.compose(this.from, this.turn, ONE));

      this.from.set(0, movedY(this.motions[shoe], hold[0], hold[1]) * S, movedZ(this.motions[shoe], hold[0], hold[1]) * S);
      this.holdDowns.setMatrixAt(shoe, this.matrix.compose(this.from, this.turn.identity(), ONE));
    }
    this.pistons.instanceMatrix.needsUpdate = true;
    this.holdDowns.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.hooks.length; i++) {
      const [a, b] = this.hooks[i]!;
      this.hookAt(a, this.from);
      this.hookAt(b, this.dir).sub(this.from);
      const length = this.dir.length();
      this.turn.setFromUnitVectors(ALONG, this.dir.divideScalar(length));
      this.springs.setMatrixAt(i, this.matrix.compose(this.from, this.turn, this.size.set(1, 1, length)));
    }
    this.springs.instanceMatrix.needsUpdate = true;

    const rear = this.motions[1];
    if (this.link) this.link.rotation.x = layout.drag(f.travel, f.forward);
    if (this.strut) {
      // The cylinder spreads the shoes away from the strut, which hangs between them; the lever pushes it forwards, so
      // that its front end stays on the front shoe.
      const { strutZ, strutY } = layout;
      const front = movedZ(this.motions[0], strutZ, strutY);
      this.strut.position.z = (f.by === 'cable' ? front - strutZ + this.strutSlack : (front + movedZ(rear, -strutZ, strutY)) / 2) * S;
    }

    if (this.lever) {
      const { mesh, cable, guide, pin, eye } = this.lever;
      const turn = rear.angle + (f.by === 'cable' ? layout.leverTurn(f.travel, f.forward) : 0);
      mesh.position.set(this.lever.x * S, movedY(rear, pin[0], pin[1]) * S, movedZ(rear, pin[0], pin[1]) * S);
      mesh.rotation.x = turn;
      const ez = (eye[0] - pin[0]) * S;
      const ey = (eye[1] - pin[1]) * S;
      this.from.set(this.lever.x * S, mesh.position.y + ey * Math.cos(turn) - ez * Math.sin(turn), mesh.position.z + ez * Math.cos(turn) + ey * Math.sin(turn));
      this.dir.copy(guide).sub(this.from);
      const length = this.dir.length();
      cable.position.copy(this.from);
      cable.quaternion.setFromUnitVectors(ALONG, this.dir.divideScalar(length));
      cable.scale.set(1, 1, length);
    }

    const e = this.explode;
    this.spin.position.x = e * 3;
    this.middle.position.x = e * 0.7;
    this.fixed.position.x = -e * 0.7;
    if (e > 0) {
      this.shoes[0].position.z += e * 0.7;
      this.shoes[1].position.z -= e * 0.7;
      this.shoes[0].position.x = this.shoes[1].position.x = e * 0.4;
    }
  }

  private hookAt(hook: Hook, out: THREE.Vector3): THREE.Vector3 {
    const x = 0.12 * this.layout.k;
    if (hook.shoe === null) return out.set(x, hook.y * S, hook.z * S);
    const motion = this.motions[hook.shoe];
    return out.set(x, movedY(motion, hook.z, hook.y) * S, movedZ(motion, hook.z, hook.y) * S);
  }

  /** Length of an arrow for a force, and what it stands for written down. */
  private lengthOf(force: number, scale: number, longest: number, note: DrawnForce | null): number {
    const length = force * scale;
    const most = longest * this.layout.shoes.radiusM * S;
    if (note) {
      note.forceN = force;
      note.capped = length > most;
    }
    return Math.min(length, most);
  }

  private drawForces(f: DrumFrame): void {
    const { layout, arrows } = this;
    // Nothing presses until the shoes stand on the drum, and a brake taken apart has no forces to show.
    const force = (f.travel >= 1 ? Math.max(0, f.forceN) : 0) as N;
    const shown = this.arrowsOn && this.explode === 0 && force > 0;
    arrows.shafts.visible = arrows.heads.visible = shown;
    const x = this.x.half;
    const r = layout.shoes.radiusM * S;
    const drag = layout.drag(f.travel, f.forward);
    for (const shoe of SHOES) {
      const place = this.places[shoe]!;
      let longest = 0;
      for (let i = 0; i < PATCHES; i++) {
        const patch = layout.patchForce(shoe, i, PATCHES, force, f.mu, f.forward);
        this.pressures[shoe * PATCHES + i]!.forceN = patch;
        if (patch > longest) longest = patch;
      }
      const fit = longest * this.pressureScale > LONGEST.pressure * r ? (LONGEST.pressure * r) / (longest * this.pressureScale) : 1;
      for (let i = 0; i < PATCHES; i++) {
        const n = shoe * PATCHES + i;
        const note = this.pressures[n]!;
        const length = note.forceN * this.pressureScale * fit;
        note.capped = fit < 1;
        this.outward(place.patches[i]!, drag);
        // Head on the lining, tail outside the drum: the drum presses the shoe inwards.
        const z = this.dir.z;
        const y = this.dir.y;
        arrows.set(n, x, y * (r + length), z * (r + length), 0, -y * length, -z * length);
      }
      // The drag along the lining's middle, the way the drum's surface runs there.
      const friction = layout.cStar(shoe, f.mu, f.forward) * force;
      const length = this.lengthOf(friction, this.forceScale, LONGEST.force, this.drags[shoe]);
      this.outward(place.middle, drag);
      const way = f.forward ? 1 : -1;
      const dz = this.dir.y * way;
      const dy = -this.dir.z * way;
      const rm = layout.backR * S;
      const on = layout.drawnIn(shoe, f.forward);
      arrows.hide(DRAG + 2 * shoe + (on ? 1 : 0));
      arrows.set(DRAG + 2 * shoe + (on ? 0 : 1), x, this.dir.y * rm - (dy * length) / 2, this.dir.z * rm - (dz * length) / 2, 0, dy * length, dz * length);
      // The push on its end, or where the parking lever and its strut push it, with the same moment about its pivot.
      const cable = f.by === 'cable';
      const [tz, ty] = cable ? place.pulled : place.toe;
      const push = this.lengthOf(cable ? layout.cableForce(shoe, force) : force, this.forceScale, LONGEST.force, null) * Math.sign(tz);
      arrows.set(PUSH + shoe, 0, movedY(this.motions[shoe], tz, ty) * S, movedZ(this.motions[shoe], tz, ty) * S, 0, 0, push);
    }
    // The first shoe of floating ones leans on the link, and that presses the second.
    const link = this.lengthOf(layout.linkForce(force, f.mu, f.forward), this.forceScale, LONGEST.force, null) * (f.forward ? -1 : 1);
    arrows.set(LINK, 0, -layout.footY * S, 0, 0, 0, link);
    arrows.commit();
  }

  /** The way out from the axis at a place of a shoe, with the drum's drag on floating shoes, into `dir`. */
  private outward([z, y]: Pt, drag: number): void {
    this.dir.set(0, y * Math.cos(drag) - z * Math.sin(drag), z * Math.cos(drag) + y * Math.sin(drag));
  }

  setView(view: ViewMode): void {
    this.view = view;
    const mechanism = view === 'mechanism';
    const xray = view === 'xray';
    for (const s of this.shells) {
      s.mesh.material = xray ? s.glass : s.solid;
      if (s.mesh.castShadow || s.solid === this.m.iron) s.mesh.castShadow = view === 'solid';
    }
    for (const o of this.notMechanism) o.visible = !mechanism;
    this.face.visible = !mechanism;
    this.face.material = xray || this.cut ? this.m.ironGlass : this.m.iron;
    this.face.castShadow = this.face.material === this.m.iron;
    this.section.visible = view === 'solid' && this.cut;
    this.track.visible = mechanism;
  }

  /** The wheel's side of the drum taken off, as it is at first, or closed as on the car. */
  setCut(on: boolean): void {
    this.cut = on;
    this.setView(this.view);
  }

  /**
   * Paints the drum, the shoes, the cylinder and the hub by the temperatures of a look (heat-material.ts), the glass of the
   * X-ray too. Once, before the first frame: the materials get their shaders then.
   */
  setHeat(look: BrakeLook): void {
    const { m, layout } = this;
    const rubbedR = layout.shoes.radiusM * S;
    const drum = { kind: 'drum', rubbedR, wall: 0.08 * layout.k, bore: 0.2 * rubbedR } as const;
    for (const material of [m.iron, m.ironGlass, m.section, m.track]) brakeMaterial(material, { look, heat: drum });
    brakeMaterial(m.hub, { look, heat: { kind: 'hub' } });
    for (const material of [m.shoe, m.lining]) brakeMaterial(material, { look, heat: { kind: 'pad' } });
    for (const material of [m.cylinder, m.cylinderGlass, m.piston]) brakeMaterial(material, { look, heat: { kind: 'fluid' } });
  }

  setArrows(on: boolean): void {
    this.arrowsOn = on;
    if (this.last) this.drawForces(this.last);
  }

  /**
   * Lights each shoe with a colour, its lining the brighter: `strength` 0 leaves it as it is. A failure or a highlight
   * set later goes over it, so set the marks before them.
   */
  setShoeMark(shoe: Which, color: string, strength: number): void {
    const { m } = this;
    const [web, lining] = shoe === 0 ? [m.shoe, m.lining] : [m.shoe1, m.lining1];
    web.emissive.set(color);
    web.emissiveIntensity = 0.22 * strength;
    lining.emissive.set(color);
    lining.emissiveIntensity = strength;
  }

  setExplode(amount: number): void {
    this.explode = Math.min(1, Math.max(0, amount));
    if (this.last) this.update(this.last);
  }

  setFailure(part: string | null): void {
    for (const undo of this.failures) undo();
    this.failures = [];
    if (!part) return;
    const seen = new Set<THREE.Material>();
    this.group.traverse((o) => {
      if (o.userData.part !== part) return;
      const shell = this.shells.find((s) => s.mesh === o);
      for (const material of shell ? [shell.solid, shell.glass] : [(o as THREE.Mesh).material as THREE.Material]) {
        if (seen.has(material)) continue;
        seen.add(material);
        this.failures.push(markDamaged(material as THREE.MeshStandardMaterial));
      }
    });
  }

  setHighlight(on: boolean): void {
    for (const undo of this.highlights) undo();
    this.highlights = [];
    if (!on) return;
    for (const material of Object.values(this.m) as THREE.MeshStandardMaterial[]) {
      const before = material.emissive.clone();
      const intensity = material.emissiveIntensity;
      material.emissive.set(HIGHLIGHT.suspension);
      material.emissiveIntensity = 0.28;
      this.highlights.push(() => {
        material.emissive.copy(before);
        material.emissiveIntensity = intensity;
      });
    }
  }

  setGhost(alpha: number): void {
    const a = Math.min(1, Math.max(0, alpha));
    for (const material of Object.values(this.m) as THREE.MeshStandardMaterial[]) {
      let base = this.ghostBase.get(material);
      if (!base) {
        base = { opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite };
        this.ghostBase.set(material, base);
      }
      const transparent = a < 1 || base.transparent;
      material.opacity = base.opacity * a;
      material.depthWrite = a < 1 ? false : base.depthWrite;
      if (material.transparent === transparent) continue;
      material.transparent = transparent;
      material.needsUpdate = true;
    }
  }

  setRenderBand(base: number): void {
    for (const [o, order] of this.orders) o.renderOrder = order + base;
  }

  /** Where the wheel bolts on, the wheel's centre as the linings have it, and the hose's port of a drum with a cylinder. */
  anchors(): Record<string, THREE.Vector3> {
    const out: Record<string, THREE.Vector3> = { hubFace: new THREE.Vector3(this.x.outside, 0, 0), centre: new THREE.Vector3() };
    if (this.layout.setup.cylinderM !== null) out.port = drumPort(this.layout, this.x);
    return out;
  }

  dispose(): void {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
    });
    for (const mesh of [this.pistons, this.springs, this.holdDowns]) mesh.dispose();
    this.arrows.dispose();
    this.arrowMaterial.dispose();
    for (const material of Object.values(this.m) as THREE.Material[]) material.dispose();
  }
}
