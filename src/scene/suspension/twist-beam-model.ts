// A twist beam in 3D (stage P6a): two trailing arms on body bushes, welded to a cross member open at the bottom that
// bends little and twists easily, with the anti-roll bar inside it when the axle has one, and two wheels that do not
// steer. It is an AxleModel (axle-model.ts), so a chassis and the roll scene hold it as they hold an independent axle.
//
// Every frame the two arms' poses come from the twist beam's own closed form (solve-twist-beam.ts, warm from the last
// frame) at the travels the frame asks for. Each arm with its stub axle, wheel, brake, spring pad and damper eye is one
// rigid group posed by its solution; the right arm is the left one's group mirrored across the car's centre line (scale
// x = −1, scene x being ISO y), as the independent axle mirrors its corner. The beam is not rigid: each of its vertices
// is carried by both arms and blended along the beam, wholly the left arm's at the left joint and wholly the right's at
// the right one, so a bump under one wheel twists it, and a stripe along its top shows the twist. The bar inside turns
// the same way. The kinematics are the research's analogy of two axes (docs/suspension-model.md), not an elastic beam:
// the drawing blends the two arms' turns linearly along the beam, as a beam of even section twists.
//
// With `construction` on (the travel scene) the model also draws each arm's roll axis, from its bush to the beam's
// shear centre, and the roll centre the scene computes (setRollCentre). The roll scene draws its own construction.
//
// Sizes not in the hardpoints (the beam's section, the arm tube, the bar, the floor) are typical drawing, an estimate.
// Scene = (y, z, x)·10 of the axle's own frame (origin on the road under the middle of the axle), like a corner's.

import * as THREE from 'three';
import { markDamaged, tag, type ViewMode } from '../model-types.ts';
import { BAR_STRIPE, HIGHLIGHT, ROLL_CENTRE } from '../palette.ts';
import { merge } from '../geometry.ts';
import { glassMaterial } from '../materials.ts';
import type { PartInfo } from '../parts-info.ts';
import { inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { TwistBeamSolver } from '../../suspension/solve-twist-beam.ts';
import { POSE_SIZE } from '../../suspension/solve.ts';
import type { AxleSpec, TwistBeamLinkage, Vec3 } from '../../suspension/spec.ts';
import { mirrorY } from '../../suspension/vec.ts';
import { axleFrame, type AxleFrame, type AxleModel } from './axle-model.ts';
import { spacedKey } from './corner-model.ts';
import { DRAWING, springWireM } from './drawing.ts';
import { boss, CoilSpring, lathe, latheAlong, ringProfile, rodBetween, slab, toScene, tyreProfile } from './geometry.ts';
import { SPRING_COLOR } from './materials.ts';
import { twistBeamParts } from './twist-beam-parts.ts';
import { caliperGeometry, discGeometry, wheelGeometry } from './wheel-geometry.ts';
import type { AxleSpace, PartKey } from '../part-keys.ts';

export interface TwistBeamModelOptions {
  which: 'front' | 'rear';
  spec: AxleSpec<TwistBeamLinkage>;
  /** Wheel: rim radius and width, tyre section width, m. The tyre is drawn at the loaded radius (the wheel centre's
   *  height), so it stands on the road without the pressed tyre of a corner. */
  wheel: { rimRadiusM: number; rimWidthM: number; tyreWidthM: number };
  /** Outside diameter of the anti-roll bar inside the beam, mm (the axle's swayBar); 0 where it carries none. */
  barMm: number;
  /** A space put into every part key (corner-model.ts' partSpace), or none on a page of its own. */
  partSpace?: AxleSpace;
  /** Each arm's roll axis and the roll centre (the travel scene). */
  construction?: boolean;
  /** The glass floor over the axle with its brackets and cups; off where a body section stands (the roll scene). */
  body?: boolean;
}

const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

/** Drawing sizes, m: typical. */
export const BEAM_SIZE = {
  /** The beam's section, an inverted U open at the bottom: its width along the car, height and wall. */
  widthM: 0.1,
  heightM: 0.075,
  wallM: 0.006,
  /** Sections along the beam: enough for the blend of the two arms' turns to read as a smooth twist. */
  sections: 32,
  /** The stripe along its top: width; and the ticks across it, how many, how wide along the beam, how far they reach
   *  past the beam's sides, so the twist reads as a fan of ticks. */
  stripeM: 0.032,
  ticks: 11,
  tickM: 0.014,
  tickOverM: 0.025,
  /** The bar inside the profile: how far under the middle of the section its axis runs. */
  barDownM: 0.006,
  /** The arm: a tube from the bush to a stub plate this far inboard of the wheel centre. */
  armR: 0.027,
  stubInM: 0.09,
  bushR: 0.04,
  bushM: 0.08,
  coilR: 0.055,
  damperR: 0.022,
  damperRodR: 0.009,
  /** Glass floor over the axle: this far over the highest body point, this thick. */
  floorGapM: 0.03,
  floorM: 0.012,
} as const;

interface Materials {
  beam: THREE.MeshStandardMaterial;
  beamGlass: THREE.MeshStandardMaterial;
  stripe: THREE.MeshStandardMaterial;
  bar: THREE.MeshStandardMaterial;
  arm: THREE.MeshStandardMaterial;
  armGlass: THREE.MeshStandardMaterial;
  bush: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  spring: THREE.MeshStandardMaterial;
  damper: THREE.MeshStandardMaterial;
  damperGlass: THREE.MeshStandardMaterial;
  body: THREE.MeshStandardMaterial;
  bodyXray: THREE.MeshStandardMaterial;
  wheel: THREE.MeshStandardMaterial;
  wheelGlass: THREE.MeshStandardMaterial;
  tyre: THREE.MeshStandardMaterial;
  tyreGlass: THREE.MeshStandardMaterial;
  disc: THREE.MeshStandardMaterial;
  caliper: THREE.MeshStandardMaterial;
}

function materials(): Materials {
  const beamGlass = glassMaterial('#bcd9e4', 0.06, 0.5);
  beamGlass.side = THREE.DoubleSide;
  return {
    beam: new THREE.MeshStandardMaterial({ color: '#6f757b', metalness: 0.65, roughness: 0.5, side: THREE.DoubleSide }),
    beamGlass,
    stripe: new THREE.MeshStandardMaterial({ color: BAR_STRIPE, metalness: 0.2, roughness: 0.5, emissive: BAR_STRIPE, emissiveIntensity: 0.25 }),
    bar: new THREE.MeshStandardMaterial({ color: '#c9cdd1', metalness: 0.85, roughness: 0.35 }),
    arm: new THREE.MeshStandardMaterial({ color: '#3a3e43', metalness: 0.6, roughness: 0.5 }),
    armGlass: glassMaterial('#bcd9e4', 0.05, 0.42),
    bush: new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0, roughness: 0.75 }),
    steel: new THREE.MeshStandardMaterial({ color: '#8d9093', metalness: 0.85, roughness: 0.45 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#e4e7ea', metalness: 1, roughness: 0.12 }),
    spring: new THREE.MeshStandardMaterial({ color: SPRING_COLOR, metalness: 0.35, roughness: 0.42 }),
    damper: new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 0.6, roughness: 0.45 }),
    damperGlass: glassMaterial('#bcd9e4', 0.05, 0.42),
    body: glassMaterial('#bcd9e4', 0.07, 0.5),
    bodyXray: glassMaterial('#bcd9e4', 0.03, 0.32),
    wheel: new THREE.MeshStandardMaterial({ color: '#c9ccce', metalness: 0.9, roughness: 0.3 }),
    wheelGlass: glassMaterial('#d8e3e8', 0.03, 0.38),
    tyre: new THREE.MeshStandardMaterial({ color: '#1e1f21', metalness: 0, roughness: 0.85 }),
    tyreGlass: glassMaterial('#4a5056', 0.04, 0.45),
    disc: new THREE.MeshStandardMaterial({ color: '#8d9093', metalness: 0.8, roughness: 0.5 }),
    caliper: new THREE.MeshStandardMaterial({ color: '#6b6f74', metalness: 0.7, roughness: 0.55 }),
  };
}

/** One closed outline, [x, z] of the section in ISO m about the sweep's (x0, z0), swept from y = y0 to y1 in sections. */
interface SweepPiece {
  outline: ReadonlyArray<readonly [number, number]>;
  y0: number;
  y1: number;
  sections: number;
}

/**
 * Closed outlines swept straight across the car (along ISO y) in sections, all in one geometry so they cost one draw
 * call, their vertices rewritten each frame: the beam, its stripe with the ticks, and the bar. Each edge of an outline
 * has its own two vertices per section, so the faces stay flat across the outline's corners and smooth along the beam.
 * `rest` holds the design positions in scene units.
 */
class Sweep {
  readonly geometry = new THREE.BufferGeometry();
  readonly rest: Float32Array;
  private readonly positions: Float32Array;

  constructor(pieces: readonly SweepPiece[], x0: number, z0: number) {
    const count = pieces.reduce((n, p) => n + (p.sections + 1) * p.outline.length * 2, 0);
    this.rest = new Float32Array(count * 3);
    this.positions = new Float32Array(count * 3);
    const index: number[] = [];
    let base = 0;
    for (const { outline, y0, y1, sections } of pieces) {
      const edges = outline.length;
      for (let i = 0; i <= sections; i++) {
        const y = y0 + ((y1 - y0) * i) / sections;
        for (let k = 0; k < edges; k++) {
          for (let j = 0; j < 2; j++) {
            const [dx, dz] = outline[(k + j) % edges]!;
            const o = 3 * (base + (i * edges + k) * 2 + j);
            this.rest[o] = y * 10;
            this.rest[o + 1] = (z0 + dz) * 10;
            this.rest[o + 2] = (x0 + dx) * 10;
          }
        }
      }
      for (let i = 0; i < sections; i++) {
        for (let k = 0; k < edges; k++) {
          const a = base + (i * edges + k) * 2;
          const c = base + ((i + 1) * edges + k) * 2;
          index.push(a, c, a + 1, a + 1, c, c + 1);
        }
      }
      base += (sections + 1) * edges * 2;
    }
    this.positions.set(this.rest);
    this.geometry.setIndex(index);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.computeVertexNormals();
  }

  /** Writes every vertex through `place(rest x, y, z, out)` and recomputes the normals. */
  update(place: (x: number, y: number, z: number, out: THREE.Vector3) => void, scratch: THREE.Vector3): void {
    const R = this.rest;
    const P = this.positions;
    for (let o = 0; o < R.length; o += 3) {
      place(R[o]!, R[o + 1]!, R[o + 2]!, scratch);
      P[o] = scratch.x;
      P[o + 1] = scratch.y;
      P[o + 2] = scratch.z;
    }
    this.geometry.attributes.position!.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }
}

/** A mesh with a solid and a glass look. */
interface Shell {
  mesh: THREE.Mesh;
  solid: THREE.Material;
  glass: THREE.Material;
}

/** One arm's rigid group and the meshes in it that the views treat apart. */
interface ArmSide {
  /** Posed by the arm's solution; the right one sits in a holder mirrored across the centre line. */
  group: THREE.Group;
  hub: THREE.Group;
  spin: THREE.Group;
  pose: Float64Array;
  q: THREE.Quaternion;
  pos: THREE.Vector3;
}

export class TwistBeamModel implements AxleModel {
  readonly group = new THREE.Group();
  readonly which: 'front' | 'rear';
  readonly parts: Record<string, PartInfo>;
  readonly spec: AxleSpec<TwistBeamLinkage>;
  readonly solver: TwistBeamSolver;
  /** The solved state shown (heave and roll angles), warm for the next frame. */
  readonly state: Float64Array;
  /** Half the beam's span between the arms' tubes, m: where each end is wholly one arm's. */
  readonly beamHalfM: number;
  private readonly m = materials();
  private readonly sides: [ArmSide, ArmSide];
  private readonly beam: Sweep;
  /** The stripe along the beam's top and the ticks across it, one geometry. */
  private readonly stripe: Sweep;
  private readonly bar: Sweep | null;
  private readonly beamMeshes: THREE.Mesh[] = [];
  private readonly coils: Array<{ side: 0 | 1; coil: CoilSpring; mesh: THREE.Mesh; seat: Vec3; top: THREE.Vector3; wire: number }> = [];
  private readonly dampers: Array<{ side: 0 | 1; tube: THREE.Mesh; rod: THREE.Mesh; lower: Vec3; top: THREE.Vector3 }> = [];
  private readonly floor = new THREE.Group();
  private readonly shells: Shell[] = [];
  /** Meshes hidden in the mechanism view (wheels, tyres, brakes, springs and dampers, the body). */
  private readonly notMechanism: THREE.Object3D[] = [];
  private readonly construction: { lines: THREE.LineSegments; positions: Float32Array; rc: THREE.Mesh; sc: THREE.Mesh; materials: THREE.Material[] } | null;
  private rollCentreM: number | null = null;
  private readonly frame = axleFrame();
  private explode = 0;
  private readonly shown: [number, number] = [Number.NaN, Number.NaN];
  private failures: Array<() => void> = [];
  private highlightUndo: Array<() => void> = [];
  private readonly ghostBase = new Map<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean }>();
  private readonly orders = new Map<THREE.Object3D, number>();
  // Scratch
  private readonly p = new Float64Array(3);
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly v3 = new THREE.Vector3();
  private readonly tp = new THREE.Vector3();
  private readonly tt = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly c0Scene: THREE.Vector3;
  private readonly place: (x: number, y: number, z: number, out: THREE.Vector3) => void;
  private readonly key: (k: PartKey) => PartKey;

  constructor(options: TwistBeamModelOptions) {
    this.which = options.which;
    this.spec = options.spec;
    const key = (k: PartKey): PartKey => spacedKey(k, options.partSpace);
    this.key = key;
    const spec = options.spec;
    const link = spec.linkage;
    const m = this.m;
    this.solver = new TwistBeamSolver(spec);
    this.state = TwistBeamSolver.rest();
    const W = spec.wheelCentre;
    const zW = W[2];
    const B = link.bush;
    this.c0Scene = toScene(W);

    // ---- Where the beam meets the arms: the shear centre's share of the way from the bush to the wheel ----
    const share = (link.bush[0] - link.shearCentre[0]) / link.bush[0];
    const stub: Vec3 = [W[0], W[1] - BEAM_SIZE.stubInM, zW];
    const tubeAt = (u: number): Vec3 => [B[0] + u * (stub[0] - B[0]), B[1] + u * (stub[1] - B[1]), B[2] + u * (stub[2] - B[2])];
    const joint = tubeAt(share);
    this.beamHalfM = joint[1];

    // ---- One arm, drawn at design in the left side's frame; the right arm reuses its geometry ----
    const armGeo = merge([
      rodBetween(toScene(B), toScene(stub), BEAM_SIZE.armR * 10, 16),
      boss(toScene(B), X, BEAM_SIZE.bushR * 10, BEAM_SIZE.bushM * 10, 20),
      // The stub plate the hub's axle is welded to, square to the axle.
      new THREE.BoxGeometry(0.14, 1.3, 1.3).translate(stub[1] * 10 + 0.07, zW * 10, stub[0] * 10),
      // A gusset where the beam is welded on, so the joint reads as one part.
      slab(toScene([joint[0] + 0.05, joint[1], joint[2]]), toScene([joint[0] - 0.05, joint[1], joint[2]]), X, BEAM_SIZE.heightM * 10, 0.12),
    ]);
    const seat = spec.spring.wheel as Vec3;
    const damperLow = spec.damper.wheel as Vec3;
    const onArm = (p: Vec3): Vec3 => tubeAt(Math.min(1, Math.max(0, (B[0] - p[0]) / (B[0] - stub[0]))));
    const padGeo = merge([
      latheAlong([[0.0001, 0], [(BEAM_SIZE.coilR + 0.012) * 10, 0], [(BEAM_SIZE.coilR + 0.012) * 10, 0.1], [0.0001, 0.1]], toScene(seat), UP, 24, true),
      slab(toScene(seat), toScene(onArm(seat)), UP, 0.9, 0.12),
      boss(toScene(damperLow), X, 0.18, 0.5, 14),
      slab(toScene(damperLow), toScene(onArm(damperLow)), UP, 0.4, 0.12),
    ]);
    const bushGeo = boss(toScene(B), X, BEAM_SIZE.bushR * 7, BEAM_SIZE.bushM * 10 + 0.04, 16);

    // ---- Wheels with their brakes, on the arms' stubs ----
    const rimR = options.wheel.rimRadiusM * 10;
    const rimW = options.wheel.rimWidthM * 10;
    const tyreW = options.wheel.tyreWidthM * 10;
    const face = DRAWING.wheelOffsetM * 10;
    const ringOut = face - DRAWING.hatDepthM * 10;
    const ringIn = ringOut - DRAWING.discThickM * 10;
    const tyreGeo = lathe(tyreProfile(zW * 10, rimR, tyreW, rimW), 96).rotateZ(-Math.PI / 2);
    const wheelGeo = wheelGeometry(rimR, rimW, face);
    const discGeo = discGeometry(face, ringIn, ringOut);
    const caliperGeo = caliperGeometry(ringIn, ringOut, Math.PI - 0.5);
    const hubGeo = merge([lathe(ringProfile(0.12, 0.7, face - 0.19, face - 0.07), 36, true), lathe(ringProfile(0.12, 0.34, -0.6, face - 0.19), 28, true)]).rotateZ(-Math.PI / 2);

    const makeSide = (): ArmSide => {
      const group = new THREE.Group();
      const arm = tag(new THREE.Mesh(armGeo, m.arm), key(link.armPart as PartKey));
      const pad = tag(new THREE.Mesh(padGeo, m.arm), key(link.armPart as PartKey));
      const bush = tag(new THREE.Mesh(bushGeo, m.bush), key('susp.bush'));
      arm.castShadow = true;
      pad.castShadow = true;
      group.add(arm, pad, bush);
      this.shells.push({ mesh: arm, solid: m.arm, glass: m.armGlass }, { mesh: pad, solid: m.arm, glass: m.armGlass });
      const hub = new THREE.Group();
      hub.position.copy(toScene(W));
      const tyre = tag(new THREE.Mesh(tyreGeo, m.tyre), key('susp.tyre'));
      const wheel = tag(new THREE.Mesh(wheelGeo, m.wheel), key('susp.wheel'));
      const disc = tag(new THREE.Mesh(discGeo, m.disc), key('susp.brake-disc'));
      const caliper = tag(new THREE.Mesh(caliperGeo, m.caliper), key('susp.caliper'));
      const hubMesh = tag(new THREE.Mesh(hubGeo, m.steel), key('susp.hub'));
      for (const o of [tyre, wheel, disc, caliper, hubMesh]) o.castShadow = true;
      const spin = new THREE.Group();
      spin.add(tyre, wheel, disc, hubMesh);
      hub.add(spin, caliper);
      group.add(hub);
      this.shells.push({ mesh: tyre, solid: m.tyre, glass: m.tyreGlass }, { mesh: wheel, solid: m.wheel, glass: m.wheelGlass });
      this.notMechanism.push(tyre, wheel, disc, caliper);
      return { group, hub, spin, pose: new Float64Array(POSE_SIZE), q: new THREE.Quaternion(), pos: new THREE.Vector3() };
    };
    const left = makeSide();
    const right = makeSide();
    this.group.add(left.group);
    // The right arm is the left one mirrored across the centre line, posed in the left side's frame.
    const holder = new THREE.Group();
    holder.scale.x = -1;
    holder.add(right.group);
    this.group.add(holder);
    this.sides = [left, right];

    // ---- The beam, its stripe and the bar inside, carried by both arms ----
    const { widthM: bw, heightM: bh, wallM: t } = BEAM_SIZE;
    // An inverted U, open at the bottom (the Golf 7's light axle is «a transverse profile open at the bottom»).
    const u: Array<[number, number]> = [
      [-bw / 2, -bh / 2], [-bw / 2, bh / 2], [bw / 2, bh / 2], [bw / 2, -bh / 2],
      [bw / 2 - t, -bh / 2], [bw / 2 - t, bh / 2 - t], [-bw / 2 + t, bh / 2 - t], [-bw / 2 + t, -bh / 2],
    ];
    const half = this.beamHalfM;
    const n = BEAM_SIZE.sections;
    this.beam = new Sweep([{ outline: u, y0: -half, y1: half, sections: n }], joint[0], joint[2]);
    const sw = BEAM_SIZE.stripeM / 2;
    const top = bh / 2;
    const stripe: SweepPiece[] = [{ outline: [[-sw, top + 0.001], [-sw, top + 0.004], [sw, top + 0.004], [sw, top + 0.001]], y0: 0.03 - half, y1: half - 0.03, sections: n }];
    // Ticks across the top and down the sides, evenly along the beam: each turns with the beam where it sits.
    const tw = bw / 2 + BEAM_SIZE.tickOverM;
    const tick: Array<[number, number]> = [[-tw, top - 0.02], [-tw, top + 0.005], [tw, top + 0.005], [tw, top - 0.02], [tw - 0.004, top - 0.02], [tw - 0.004, top + 0.001], [-tw + 0.004, top + 0.001], [-tw + 0.004, top - 0.02]];
    for (let i = 0; i < BEAM_SIZE.ticks; i++) {
      const y = -half + 0.05 + ((2 * half - 0.1) * i) / (BEAM_SIZE.ticks - 1);
      stripe.push({ outline: tick, y0: y - BEAM_SIZE.tickM / 2, y1: y + BEAM_SIZE.tickM / 2, sections: 1 });
    }
    this.stripe = new Sweep(stripe, joint[0], joint[2]);
    const beamMesh = tag(new THREE.Mesh(this.beam.geometry, m.beam), key(link.beamPart as PartKey));
    beamMesh.castShadow = true;
    this.shells.push({ mesh: beamMesh, solid: m.beam, glass: m.beamGlass });
    this.beamMeshes.push(beamMesh, tag(new THREE.Mesh(this.stripe.geometry, m.stripe), key(link.beamPart as PartKey)));
    if (options.barMm > 0) {
      const r = options.barMm / 2000;
      const ring: Array<[number, number]> = [];
      for (let i = 0; i < 12; i++) ring.push([r * Math.cos((i / 12) * 2 * Math.PI), -BEAM_SIZE.barDownM + r * Math.sin((i / 12) * 2 * Math.PI)]);
      this.bar = new Sweep([{ outline: ring, y0: -half, y1: half, sections: n }], joint[0], joint[2]);
      const barMesh = tag(new THREE.Mesh(this.bar.geometry, m.bar), key('susp.twist-beam-bar'));
      this.beamMeshes.push(barMesh);
    } else this.bar = null;
    for (const mesh of this.beamMeshes) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.place = (x, y, z, out) => this.beamPoint(x, y, z, out);

    // ---- Coils and dampers, between the arms and the body ----
    const wire = springWireM(spec.spring.rate, BEAM_SIZE.coilR) * 10;
    for (const side of [0, 1] as const) {
      const top = toScene(side === 0 ? spec.spring.body : mirrorY(spec.spring.body));
      const coil = new CoilSpring(BEAM_SIZE.coilR * 10, DRAWING.springTurns, DRAWING.springEndTurns);
      const mesh = tag(new THREE.Mesh(coil.geometry, m.spring), key('susp.spring'));
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.coils.push({ side, coil, mesh, seat, top, wire });
      this.notMechanism.push(mesh);
      const dTop = toScene(side === 0 ? (spec.damper.body as Vec3) : mirrorY(spec.damper.body as Vec3));
      const tube = tag(new THREE.Mesh(new THREE.CylinderGeometry(BEAM_SIZE.damperR * 10, BEAM_SIZE.damperR * 10, 1, 16).translate(0, 0.5, 0), m.damper), key('susp.damper'));
      const rod = tag(new THREE.Mesh(new THREE.CylinderGeometry(BEAM_SIZE.damperRodR * 10, BEAM_SIZE.damperRodR * 10, 1, 10).translate(0, 0.5, 0), m.chrome), key('susp.damper'));
      tube.castShadow = true;
      this.group.add(tube, rod);
      this.shells.push({ mesh: tube, solid: m.damper, glass: m.damperGlass });
      this.dampers.push({ side, tube, rod, lower: damperLow, top: dTop });
      this.notMechanism.push(tube, rod);
    }

    // ---- The body: a glass floor over the axle, a bracket down to each bush, a cup over each spring and damper ----
    if (options.body !== false) this.buildFloor(B, W);

    // ---- The construction: each arm's roll axis, the shear centre and the roll centre ----
    if (options.construction) {
      const positions = new Float32Array(4 * 3);
      const geo = outOfFrame(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
      const lineMat = new THREE.LineBasicMaterial({ color: ROLL_CENTRE.instant, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9, toneMapped: false });
      const lines = new THREE.LineSegments(geo, lineMat);
      lines.frustumCulled = false;
      lines.renderOrder = ON_TOP;
      lines.raycast = () => {};
      const rcMat = overlayMaterial(ROLL_CENTRE.roll);
      const scMat = overlayMaterial(ROLL_CENTRE.instant);
      const rc = inert(new THREE.Mesh(outOfFrame(new THREE.SphereGeometry(0.13, 18, 14)), rcMat), ON_TOP + 1);
      const sc = inert(new THREE.Mesh(outOfFrame(new THREE.SphereGeometry(0.08, 14, 10)), scMat));
      this.group.add(lines, rc, sc);
      this.construction = { lines, positions, rc, sc, materials: [lineMat, rcMat, scMat] };
    } else this.construction = null;

    this.parts = twistBeamParts(options.barMm > 0, key);
    this.group.traverse((o) => {
      if (!this.orders.has(o)) this.orders.set(o, o.renderOrder);
    });
    this.setView('solid');
    this.update(this.frame);
  }

  /** The glass floor over the axle, a bracket either side of each bush, a cup over each spring and damper top. */
  private buildFloor(B: Vec3, W: Vec3): void {
    const spec = this.spec;
    const m = this.m;
    const key = this.key;
    const bushes: Vec3[] = [B, mirrorY(B)];
    const tops: Vec3[] = [spec.spring.body, mirrorY(spec.spring.body), spec.damper.body as Vec3, mirrorY(spec.damper.body as Vec3)];
    const all = [...bushes, ...tops];
    const floorZ = Math.max(...all.map((p) => p[2])) + BEAM_SIZE.floorGapM;
    const xs = all.map((p) => p[0]);
    const x0 = Math.min(...xs) - 0.12;
    const x1 = Math.max(...xs) + 0.12;
    const floorHalf = W[1] - 0.14;
    const floorGeo: THREE.BufferGeometry[] = [new THREE.BoxGeometry(floorHalf * 20, BEAM_SIZE.floorM * 10, (x1 - x0) * 10).translate(0, (floorZ + BEAM_SIZE.floorM / 2) * 10, ((x0 + x1) / 2) * 10)];
    for (const b of bushes) {
      const at = toScene(b);
      // A bracket either side of the bush's eye, from the floor down to its bolt.
      for (const s of [1, -1]) {
        const side = new THREE.Vector3(at.x + s * (BEAM_SIZE.bushM * 5 + 0.08), at.y, at.z);
        floorGeo.push(slab(side, new THREE.Vector3(side.x, floorZ * 10, side.z), X, 0.6, 0.12));
      }
    }
    for (const p of tops) floorGeo.push(rodBetween(toScene(p), new THREE.Vector3(p[1] * 10, floorZ * 10, p[0] * 10), (BEAM_SIZE.coilR + 0.015) * 10, 20));
    const floorMesh = tag(new THREE.Mesh(merge(floorGeo), m.body), key('susp.body'));
    floorMesh.renderOrder = 2;
    this.floor.add(floorMesh);
    this.shells.push({ mesh: floorMesh, solid: m.body, glass: m.bodyXray });
    this.notMechanism.push(this.floor);
    this.group.add(this.floor);
  }

  /** The design point `k` of the left arm carried by `side`'s arm, scene units (the right one mirrored). */
  private armPoint(side: 0 | 1, k: Vec3, out: THREE.Vector3): THREE.Vector3 {
    this.solver.point(this.sides[side].pose, k, this.p);
    return out.set((side === 0 ? 1 : -1) * this.p[1] * 10, this.p[2] * 10, this.p[0] * 10);
  }

  /** A scene point of the beam at design carried by one arm's rigid turn: the left's, or the right's mirrored. */
  private carried(side: 0 | 1, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.sides[side];
    out.set(side === 0 ? x : -x, y, z).applyQuaternion(s.q).add(s.pos);
    if (side === 1) out.x = -out.x;
    return out;
  }

  /** A beam vertex: the two arms' turns blended along the beam, the left's wholly at its joint. */
  private beamPoint(x: number, y: number, z: number, out: THREE.Vector3): void {
    const half = this.beamHalfM * 10;
    const w = Math.min(1, Math.max(0, (x + half) / (2 * half)));
    const a = this.carried(0, x, y, z, this.v1);
    const b = this.carried(1, x, y, z, this.v2);
    out.set(b.x + (a.x - b.x) * w, b.y + (a.y - b.y) * w, b.z + (a.z - b.z) * w);
  }

  update(frame: AxleFrame): void {
    if (frame !== this.frame) {
      this.frame.travel[0] = frame.travel[0];
      this.frame.travel[1] = frame.travel[1];
      this.frame.spin[0] = frame.spin[0];
      this.frame.spin[1] = frame.spin[1];
    }
    const f = this.frame;
    let moved = false;
    if (f.travel[0] !== this.shown[0] || f.travel[1] !== this.shown[1]) {
      // Off the arms' reach the axle keeps the last pose it could take.
      if (this.solver.solve(this.state, f.travel[0], f.travel[1], 30).ok) moved = true;
      this.shown[0] = f.travel[0];
      this.shown[1] = f.travel[1];
    }
    this.sides[0].spin.rotation.x = f.spin[0];
    this.sides[1].spin.rotation.x = f.spin[1];
    if (moved || !this.posed) this.pose();
  }

  private posed = false;

  /** The beam's twist shown, rad: the left arm's turn relative to the right one, positive with the left wheel up. */
  get twist(): number {
    return this.solver.twist(this.state);
  }

  /** The roll centre the scene computed, m above the road on the centre line in the wheels' plane; null hides it. */
  setRollCentre(heightM: number | null): void {
    this.rollCentreM = heightM;
    this.poseConstruction();
  }

  private pose(): void {
    this.posed = true;
    const e = this.explode;
    const c = this.c0Scene;
    for (const k of [0, 1] as const) {
      const s = this.sides[k];
      this.solver.pose(this.state, k === 0 ? 'left' : 'right', s.pose);
      const P = s.pose;
      // Scene axes are ISO's turned (y, z, x): the quaternion's vector part turns with them.
      s.q.set(P[4]!, P[5]!, P[3]!, P[6]!);
      const turned = this.v3.copy(c).applyQuaternion(s.q);
      s.pos.set(c.x + P[1]! * 10 - turned.x, c.y + P[2]! * 10 - turned.y, c.z + P[0]! * 10 - turned.z);
      s.group.quaternion.copy(s.q);
      s.group.position.copy(s.pos);
      s.group.position.y -= e * 1.5;
      // Exploded, the wheels come off outward along their axles.
      s.hub.position.x = this.spec.wheelCentre[1] * 10 + e * 3.5;
    }
    this.beam.update(this.place, this.tp);
    this.stripe.update(this.place, this.tp);
    this.bar?.update(this.place, this.tp);
    for (const mesh of this.beamMeshes) mesh.position.y = -e * 2.5;
    const drop = this.v3.set(0, -e * 1.5, 0);
    for (const cl of this.coils) {
      const seat = this.armPoint(cl.side, cl.seat, this.tp).add(drop);
      // The coil is built down from its upper seat along −Y.
      const top = this.tt.copy(cl.top).addScaledVector(UP, e * 2);
      const dir = this.d.copy(seat).sub(top);
      const len = dir.length();
      cl.mesh.position.copy(top);
      cl.mesh.quaternion.setFromUnitVectors(DOWN, dir.divideScalar(len));
      cl.coil.update(len, cl.wire);
    }
    for (const dm of this.dampers) {
      const lower = this.armPoint(dm.side, dm.lower, this.tp).add(drop);
      const top = this.tt.copy(dm.top).addScaledVector(UP, e * 2);
      const dir = this.d.copy(top).sub(lower);
      const len = dir.length();
      dir.divideScalar(len);
      const tubeLen = Math.min(len * 0.62, DRAWING.coiloverLowerSeatM * 10 + 2.2);
      dm.tube.position.copy(lower);
      dm.tube.quaternion.setFromUnitVectors(UP, dir);
      dm.tube.scale.set(1, tubeLen, 1);
      dm.rod.position.copy(lower).addScaledVector(dir, tubeLen);
      dm.rod.quaternion.copy(dm.tube.quaternion);
      dm.rod.scale.set(1, len - tubeLen, 1);
    }
    this.floor.position.y = e * 4;
    this.poseConstruction();
  }

  /** Each arm's roll axis from its bush to the shear centre (where the twisted beam carries it), and the roll centre. */
  private poseConstruction(): void {
    const k = this.construction;
    if (!k || !this.posed) return;
    const link = this.spec.linkage;
    const S = link.shearCentre;
    const sc = toScene(S, this.tt);
    // The shear centre sits on the centre line, where the beam is half the left arm's and half the right's.
    this.beamPoint(sc.x, sc.y, sc.z, this.tp);
    const P = k.positions;
    const bl = this.armPoint(0, link.bush, this.v1);
    const br = this.armPoint(1, link.bush, this.v2);
    bl.toArray(P, 0);
    this.tp.toArray(P, 3);
    br.toArray(P, 6);
    this.tp.toArray(P, 9);
    (k.lines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    k.sc.position.copy(this.tp);
    k.rc.visible = this.rollCentreM !== null && Number.isFinite(this.rollCentreM);
    if (k.rc.visible) k.rc.position.set(0, this.rollCentreM! * 10, this.spec.wheelCentre[0] * 10);
  }

  setView(view: ViewMode): void {
    for (const s of this.shells) s.mesh.material = view === 'xray' ? s.glass : s.solid;
    const mech = view === 'mechanism';
    for (const o of this.notMechanism) o.visible = !mech;
    for (const s of this.shells) s.mesh.castShadow = view === 'solid' && !s.solid.transparent;
  }

  setExplode(amount: number): void {
    this.explode = Math.min(1, Math.max(0, amount));
    this.pose();
  }

  private meshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
    });
    return out;
  }

  setFailure(part: string | null): void {
    for (const undo of this.failures) undo();
    this.failures = [];
    if (!part) return;
    const seen = new Set<THREE.Material>();
    for (const mesh of this.meshes()) {
      if (mesh.userData.part !== part) continue;
      const looks = [mesh.material as THREE.Material, ...this.shells.filter((s) => s.mesh === mesh).flatMap((s) => [s.solid, s.glass])];
      for (const mat of looks) {
        if (seen.has(mat) || !(mat instanceof THREE.MeshStandardMaterial)) continue;
        seen.add(mat);
        this.failures.push(markDamaged(mat));
      }
    }
  }

  setHighlight(on: boolean): void {
    for (const undo of this.highlightUndo) undo();
    this.highlightUndo = [];
    if (!on) return;
    for (const mat of Object.values(this.m)) {
      const before = mat.emissive.clone();
      const intensity = mat.emissiveIntensity;
      mat.emissive.set(HIGHLIGHT.suspension);
      mat.emissiveIntensity = 0.28;
      this.highlightUndo.push(() => {
        mat.emissive.copy(before);
        mat.emissiveIntensity = intensity;
      });
    }
  }

  setGhost(alpha: number): void {
    const a = Math.min(1, Math.max(0, alpha));
    for (const mat of Object.values(this.m)) {
      let base = this.ghostBase.get(mat);
      if (!base) {
        base = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite };
        this.ghostBase.set(mat, base);
      }
      const ghost = a < 1;
      mat.opacity = base.opacity * a;
      if (mat.transparent !== (ghost || base.transparent)) {
        mat.transparent = ghost || base.transparent;
        mat.needsUpdate = true;
      }
      mat.depthWrite = ghost ? false : base.depthWrite;
    }
  }

  setRenderBand(base: number): void {
    for (const [o, order] of this.orders) o.renderOrder = order + base;
  }

  anchors(): Record<string, THREE.Vector3> {
    const W = this.spec.wheelCentre;
    return {
      'left.wheelCentre': this.armPoint(0, W, new THREE.Vector3()),
      'right.wheelCentre': this.armPoint(1, W, new THREE.Vector3()),
    };
  }

  /** A design point of the beam (scene units, as built) where the beam carries it now, before any explode. For tests. */
  beamPointAt(rest: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    this.beamPoint(rest.x, rest.y, rest.z, out);
    return out;
  }

  dispose(): void {
    const seen = new Set<THREE.BufferGeometry>();
    for (const mesh of this.meshes()) {
      if (seen.has(mesh.geometry)) continue;
      seen.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (this.construction) {
      this.construction.lines.geometry.dispose();
      for (const mat of this.construction.materials) mat.dispose();
    }
    for (const mat of Object.values(this.m)) mat.dispose();
  }
}
