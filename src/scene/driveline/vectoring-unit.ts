// The parts of an axle with a clutch for each wheel (stage V6c), built onto an AxleUnit's turning groups: the two plate
// packs of either unit, and the superposition stages of a sport differential. What stands where is vectoring-plan.ts's.
//
// The steel plates turn with what drives the clutch (the crown wheel's drum, or the stage's), the friction plates with the
// halfshaft, so an open or a slipping clutch shows as two speeds in one pack. The steel plates are of a material of their
// own per wheel, which glows with the clutch's clamp; the heat is the overlays' (vectoringClutches).
//
// Local frame: the axle's, X to the car's right, forward a turn about −X. The gears stand in a frame whose Z is that X, so
// forward is a positive turn in gear-geometry.ts's sense (clockwise seen from the right).

import * as THREE from 'three';
import { internalMeshPhase } from '../../drivetrain/gear-geometry.ts';
import type { Degrees, Millimetres, Radians } from '../../shared/units.ts';
import { ringX } from '../gearbox/diff-gears.ts';
import { acquireGearGeometry } from '../gearbox/gear-mesh.ts';
import { acquireRingGeometry } from '../gearbox/ring-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge, MM } from '../geometry.ts';
import { wrap, type TrainKit } from './train.ts';
import { eccentricMm, PACKS, PISTONS, ringRate, STAGE_RIM_R, STAGE_ROWS, stageLead, type StagePlan, type VectoringPlan } from './vectoring-plan.ts';

/** Lugs that hold the steel plates in their drum: without them nothing would show the pack turning. */
const LUGS = 6;
/** How far the lugs stand out of the steel plates, mm. */
const LUG = 3;
/** Radius of the bore every part on the halfshaft leaves for it, mm. */
const OVER_SHAFT = 18;

export type SidePair<T> = readonly [T, T];
const signOf = (s: number): -1 | 1 => (s === 0 ? -1 : 1);

/** Radius at `x` mm along the axle of a housing round the stages and their clutches, its profile from left to right. */
export const STAGED_HOUSING: Array<[number, number]> = [[0, -128], [64, -128], [78, -112], [100, -74], [108, -40], [117, -20], [112, 50], [100, 74], [78, 112], [64, 128], [0, 128]];

/** The case of an open differential with a stage's sun on each of its hubs. */
export const stagedCase = (radius: number, half: number): Array<[number, number]> => [
  [22, -half - 14], [29, -half - 14], [29, -half], [radius, -half + 4], [radius, half - 4], [29, half], [29, half + 14], [22, half + 14],
];

/** The plate packs with their hubs, and the pistons that clamp them. `drums` carry the steel plates, `sides` the halfshafts. */
export function buildSideClutches(kit: TrainKit, kind: VectoringPlan['kind'], on: THREE.Object3D, drums: SidePair<THREE.Object3D>, sides: SidePair<THREE.Object3D>, steel: SidePair<THREE.Material>): void {
  const pack = PACKS[kind];
  const pistons: THREE.BufferGeometry[] = [];
  const layers = 2 * pack.plates + 1;
  const pitch = (pack.to - pack.from) / layers;
  const middle = (pack.from + pack.to) / 2;
  for (const s of [0, 1] as const) {
    const sign = signOf(s);
    const [outer, inner]: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
    for (let k = 0; k < layers; k++) {
      const x = sign * (pack.from + (k + 0.5) * pitch);
      if (k % 2 === 0) outer.push(ringX(pack.hubR + 5, pack.outerR - LUG, pitch * 0.62, x));
      else inner.push(ringX(pack.hubR - 1, pack.innerR, pitch * 0.62, x));
    }
    for (let k = 0; k < LUGS; k++) {
      const lug = new THREE.BoxGeometry((pack.to - pack.from) * MM, 2 * LUG * MM, 12 * MM);
      lug.translate(sign * middle * MM, (pack.outerR - LUG) * MM, 0);
      outer.push(lug.rotateX((k * Math.PI * 2) / LUGS));
    }
    inner.push(ringX(OVER_SHAFT - 3, pack.hubR, pack.to - pack.from + 4, sign * middle));
    drums[s].add(kit.mesh(merge(outer), steel[s], 'side-clutch'));
    sides[s].add(kit.mesh(merge(inner), kit.darkSteel, 'side-clutch'));
    const p = PISTONS[kind];
    pistons.push(ringX(p.rIn, p.rOut, p.to - p.from, (sign * (p.from + p.to)) / 2));
  }
  const still = kit.mesh(merge(pistons), kit.metal('#8a9096', 0.9, 0.35), 'clutch-piston');
  kit.still(still);
  on.add(still);
}

/** The two stages of a sport differential, turned by its case alone: whatever the wheels do, the drums run ahead of it. */
export class SuperpositionStages {
  /** Each clutch's drum with the stage's second sun, left and right, turning about the axle's X. */
  readonly drums: SidePair<THREE.Group>;
  private readonly rings: SidePair<THREE.Group> = [new THREE.Group(), new THREE.Group()];
  private readonly stage: StagePlan;

  constructor(kit: TrainKit, on: THREE.Object3D, caseSpin: THREE.Object3D, stage: StagePlan) {
    this.stage = stage;
    this.drums = [new THREE.Group(), new THREE.Group()];
    const { caseSun, caseRing, drumRing, drumSun, module } = stage;
    const common = { module: module as Millimetres, helix: 0 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: STAGE_ROWS.face as Millimetres };
    const sun = (teeth: number, boreRadius: number): THREE.BufferGeometry => kit.keep(acquireGearGeometry({ ...common, teeth, boreRadius }, kit.quality));
    const row = (teeth: number): THREE.BufferGeometry => kit.keep(acquireRingGeometry({ ...common, teeth, outerRadius: STAGE_RIM_R }, kit.quality));
    const ringSteel = kit.metal('#7d8a96', 0.95, 0.35);
    for (const s of [0, 1] as const) {
      const sign = signOf(s);
      const at = (z: number): number => sign * z * MM;
      /** A frame with its Z along the axle's X, on `parent`. */
      const frame = (parent: THREE.Object3D): THREE.Group => {
        const g = new THREE.Group();
        g.rotation.y = Math.PI / 2;
        parent.add(g);
        return g;
      };
      const first = kit.mesh(sun(caseSun, 29), kit.gearSteel, 'stage-sun');
      first.position.z = at(STAGE_ROWS.case);
      frame(caseSpin).add(first);
      // The ring stands above the axle's line, where the crown wheel's pinion leaves it room.
      const ringFrame = frame(on);
      ringFrame.position.y = eccentricMm(stage) * MM;
      const ring = this.rings[s];
      ringFrame.add(ring);
      const [rowA, rowB] = [kit.mesh(row(caseRing), ringSteel, 'stage-ring'), kit.mesh(row(drumRing), ringSteel, 'stage-ring')];
      rowA.position.z = at(STAGE_ROWS.case);
      rowA.rotation.z = -internalMeshPhase(0 as Radians, caseSun, caseRing, 0 as Radians, false);
      rowB.position.z = at(STAGE_ROWS.drum);
      ring.add(rowA, rowB, this.web(kit, ringSteel, sign));
      const drum = this.drums[s];
      on.add(drum);
      const second = kit.mesh(sun(drumSun, OVER_SHAFT), kit.gearSteel, 'stage-drum');
      second.position.z = at(STAGE_ROWS.drum);
      second.rotation.z = -internalMeshPhase(0 as Radians, drumRing, drumSun, Math.PI as Radians, true);
      frame(drum).add(second);
      const pack = PACKS.superposition;
      const back = STAGE_ROWS.drum + STAGE_ROWS.face / 2;
      const shell: Array<[number, number]> = [[OVER_SHAFT, back], [OVER_SHAFT + 6, back], [OVER_SHAFT + 6, back + 3], [pack.outerR + 4, back + 3], [pack.outerR + 4, pack.to + 2], [pack.outerR + 0.5, pack.to + 2], [pack.outerR + 0.5, back + 6], [OVER_SHAFT, back + 6], [OVER_SHAFT, back]];
      const cup = lathe(shell, 40).rotateY(Math.PI / 2);
      kit.drum(drum, sign > 0 ? cup : cup.rotateY(Math.PI), 'stage-drum');
    }
    this.turn(0);
  }

  /** Joins the ring's two rows, whose teeth are cut to different depths, into one body. */
  private web(kit: TrainKit, material: THREE.Material, sign: -1 | 1): THREE.Mesh {
    const { drumRing, caseRing, module } = this.stage;
    const gap = STAGE_ROWS.drum - STAGE_ROWS.case - STAGE_ROWS.face;
    const inner = (Math.max(drumRing, caseRing) / 2 + 1.25) * module;
    const g = lathe([[inner, -gap / 2], [STAGE_RIM_R, -gap / 2], [STAGE_RIM_R, gap / 2], [inner, gap / 2], [inner, -gap / 2]], 60);
    g.translate(0, 0, (sign * (STAGE_ROWS.case + STAGE_ROWS.drum) * MM) / 2);
    return kit.mesh(g, material, 'stage-ring');
  }

  /** Turns both stages for the case's angle, rad, forward positive. */
  turn(diffCase: number): void {
    const ring = -wrap(ringRate(this.stage) * diffCase);
    const drum = -wrap((1 + stageLead(this.stage)) * diffCase);
    this.rings[0].rotation.z = this.rings[1].rotation.z = ring;
    this.drums[0].rotation.x = this.drums[1].rotation.x = drum;
  }
}
