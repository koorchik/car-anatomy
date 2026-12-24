// The steering box and the relay linkage of an independent front axle in 3D: the box over the left arm, the pitman arm
// on its shaft, the idler arm that mirrors it on the right, and the relay rod between them, which carries the inner
// joints of both tie rods. The two arms are equal and parallel, so the rod is the coupler of a parallelogram: it moves
// as the solver moves the joints (CornerSolver's `linkArcM`), across by `rack` and toward the arms' pivots.
//
// The hardpoints give only the tie rods' inner joints and the arms' length (src/suspension-designer/to-spec.ts). Where
// the rod's ends stand past the joints, the box, its mount and the idler's bracket are typical drawing, an estimate; the
// rod's step from the joint to the arm and the box over a vertical shaft are as Chevrolet draws the Corvair's linkage
// (1961 shop manual, fig. 4-2). Scene = (y, z, x)·10 of the axle's own frame.

import * as THREE from 'three';
import { tag } from '../model-types.ts';
import { merge } from '../geometry.ts';
import type { SteeringGear, SteeringGearKind } from '../../suspension/steering.ts';
import { boss, rodBetween, slab } from './geometry.ts';
import type { PartKey } from '../part-keys.ts';

/** A box on an independent axle: its kind and the length of its pitman and idler arms, m. */
export interface RelayGear {
  gear: Exclude<SteeringGearKind, 'rack'>;
  armM: number;
}

/** What the axle models draw for a gear: the box and its linkage, or null for a rack. */
export const relayGear = (gear: Pick<SteeringGear, 'kind' | 'pitmanArmM'>): RelayGear | null =>
  gear.kind === 'rack' ? null : { gear: gear.kind, armM: gear.pitmanArmM };

/** Sizes of the drawing, m: typical. */
const SIZE = {
  rodR: 0.011,
  jointR: 0.017,
  /** The rod's ends past the tie rods' joints: outboard, below, and away from the axle's line. */
  endOutM: 0.05,
  endDownM: 0.035,
  endAwayM: 0.045,
  armW: 0.03,
  armT: 0.014,
  eyeR: 0.02,
  shaftR: 0.014,
  /** The box: how high over the arm the worm runs, the worm housing's radius and length, how far inboard of the
   *  sector shaft, and the sector housing's radius. */
  wormUpM: 0.085,
  wormR: 0.036,
  wormM: 0.13,
  wormInM: 0.035,
  sectorR: 0.032,
  /** The idler's bracket: its boss's radius and height over the arm. */
  bracketR: 0.02,
  bracketUpM: 0.07,
};

const UP = new THREE.Vector3(0, 1, 0);
/** The worm runs along the steering shaft: up and back (steering-model.ts draws the shaft on from it). */
const WORM_DIR = new THREE.Vector3(0, 0.8, -0.6);

export interface RelayLooks {
  steel: THREE.Material;
  arm: THREE.Material;
  housing: THREE.Material;
  mount: THREE.Material;
}

export class RelayLinkage {
  readonly group = new THREE.Group();
  /** The box, and the mounts of the box and the idler on the subframe: with glass looks, the mounts gone in the
   *  mechanism view. */
  readonly box: THREE.Mesh;
  readonly mounts: THREE.Mesh;
  /** Where the steering shaft enters the box, axle frame, scene units. */
  readonly input: THREE.Vector3;
  private readonly rod: THREE.Mesh;
  private readonly arms: [THREE.Mesh, THREE.Mesh];
  private readonly armR: number;

  /** `joint`: the left tie rod's inner joint at design; `frame`: the subframe's point the left mount stands on. Both
   *  scene units. */
  constructor(gear: RelayGear, joint: THREE.Vector3, frame: THREE.Vector3, looks: RelayLooks, key: (k: PartKey) => PartKey) {
    const side = Math.sign(joint.z) || 1;
    const end = joint.clone().add(new THREE.Vector3(SIZE.endOutM * 10, -SIZE.endDownM * 10, side * SIZE.endAwayM * 10));
    const r = gear.armM * 10;
    this.armR = r;
    // The pivots are ahead of the rod (steering.ts, LINK_ARMS_AHEAD).
    const pivot = end.clone().add(new THREE.Vector3(0, 0, r));
    const mirror = (p: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(-p.x, p.y, p.z);

    const rod: THREE.BufferGeometry[] = [rodBetween(mirror(joint), joint, SIZE.rodR * 10, 14)];
    for (const [a, b] of [[joint, end], [mirror(joint), mirror(end)]] as const) {
      rod.push(rodBetween(a, b, SIZE.rodR * 10, 12));
      for (const p of [a, b]) rod.push(new THREE.SphereGeometry(SIZE.jointR * 10, 14, 10).translate(p.x, p.y, p.z));
    }
    this.rod = tag(new THREE.Mesh(merge(rod), looks.steel), key('susp.relay-rod'));

    // Each arm in its pivot's frame: the eye round the shaft and the bar back to the rod's end.
    const arm = merge([
      boss(new THREE.Vector3(0, 0, 0), UP, SIZE.eyeR * 10, 0.24, 18),
      slab(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -r), UP, SIZE.armW * 10, SIZE.armT * 10),
      boss(new THREE.Vector3(0, 0, -r), UP, SIZE.eyeR * 9, 0.22, 16),
    ]);
    const armAt = (at: THREE.Vector3, part: PartKey): THREE.Mesh => {
      const mesh = tag(new THREE.Mesh(arm, looks.arm), key(part));
      mesh.position.copy(at);
      return mesh;
    };
    this.arms = [armAt(pivot, 'susp.pitman-arm'), armAt(mirror(pivot), 'susp.idler-arm')];

    // The box: the sector shaft's housing over the pitman arm and the worm's housing across its top.
    const over = (p: THREE.Vector3, up: number): THREE.Vector3 => p.clone().addScaledVector(UP, up * 10);
    const worm = over(pivot, SIZE.wormUpM).add(new THREE.Vector3(-SIZE.wormInM * 10, 0, 0));
    this.input = worm.clone().addScaledVector(WORM_DIR, SIZE.wormM * 5);
    this.box = tag(
      new THREE.Mesh(
        merge([
          boss(over(pivot, SIZE.wormUpM / 2 + 0.008), UP, SIZE.sectorR * 10, SIZE.wormUpM * 10, 22),
          boss(worm, WORM_DIR, SIZE.wormR * 10, SIZE.wormM * 10, 24),
          boss(worm.clone().addScaledVector(WORM_DIR, -SIZE.wormM * 5), WORM_DIR, SIZE.wormR * 7, 0.2, 18),
        ]),
        looks.housing,
      ),
      key(gear.gear === 'worm-roller' ? 'susp.box-worm' : 'susp.box-ball'),
    );
    // Mounts: the box's foot and the idler's bracket, each on its side of the subframe.
    const seat = over(pivot, SIZE.bracketUpM);
    this.mounts = tag(
      new THREE.Mesh(
        merge([
          slab(frame, seat, UP, 0.5, 0.35),
          slab(mirror(frame), mirror(seat), UP, 0.5, 0.35),
          boss(mirror(over(pivot, SIZE.bracketUpM / 2)), UP, SIZE.bracketR * 10, SIZE.bracketUpM * 10, 18),
        ]),
        looks.mount,
      ),
      key('susp.subframe'),
    );
    this.group.add(this.rod, ...this.arms, this.box, this.mounts);
    for (const mesh of [this.rod, ...this.arms, this.box]) mesh.castShadow = true;
  }

  /** The rod moved across by `rack` (along +y, m), the arms turned to follow it. */
  update(rack: number): void {
    const r = this.armR;
    const s = Math.max(-1, Math.min(1, (rack * 10) / r));
    this.rod.position.set(s * r, 0, r - r * Math.sqrt(1 - s * s));
    for (const arm of this.arms) arm.rotation.y = -Math.asin(s);
  }
}
