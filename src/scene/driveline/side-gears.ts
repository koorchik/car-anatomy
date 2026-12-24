// The gears at the ends of a shaft beside the gearbox (stage W4, ForwardPlan 'side'): one pair takes the drive from the
// unit behind the box to the tube, the other from the tube to the front pinion's shaft. The second is one to one, so the
// tube turns as fast as the pinion and the other way; so is the first unless the record gives its teeth (Audi's 35:31),
// and then the unit's gear runs ahead of the pinion by that ratio. Straight teeth: the real ones are helical, or conical
// for a tube that runs askew.
//
// Frame: the model's own; each gear turns about the car's length, forward by +angle about the scene's Z.

import * as THREE from 'three';
import { meshPhase } from '../../drivetrain/gear-geometry.ts';
import type { Degrees, Millimetres, Radians } from '../../shared/units.ts';
import { acquireGearGeometry } from '../gearbox/gear-mesh.ts';
import { extrude, hullShape, merge, MM } from '../geometry.ts';
import { band } from './centre-bodies.ts';
import type { ForwardPlan, SpurPlan } from './plan.ts';
import { wrap, type TrainKit } from './train.ts';

/** Width of the teeth, mm. */
const FACE = 14;
/** Radii of the bores: round the sleeve of the unit's front output, and round the pinion's shaft and the tube, mm. */
const BORE = { unit: 20, shaft: 16 } as const;

/** The case round a pair: its wall's inside over the teeth, its half length and its bevel, mm. */
const CASE = { gap: 5, half: 13, bevel: 4 } as const;

export class SideGears {
  /** Each gear with its turns per turn of the pinion, the tube's the other way. */
  private readonly gears: Array<{ spin: THREE.Group; turns: number }> = [];

  /** `glowing` is the material of the tube, so its gears light with the torque it carries. */
  constructor(kit: TrainKit, on: THREE.Object3D, { pairs }: Extract<ForwardPlan, { kind: 'side' }>, glowing: THREE.Material) {
    pairs.forEach((pair, end) => {
      const { teeth: [side, own], module } = pair;
      const cut = { module: module as Millimetres, helix: 0 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: FACE as Millimetres };
      const [tube, mate] = [kit.at(pair.tube), kit.at(pair.mate)];
      // Clockwise from up seen from behind the car (+Z), as the gears' own angles go.
      const phi = Math.atan2(mate.x - tube.x, mate.y - tube.y);
      const gear = (at: THREE.Vector3, teeth: number, bore: number, material: THREE.Material, phase: number, turns: number): void => {
        const spin = new THREE.Group();
        spin.position.copy(at);
        const mesh = kit.mesh(kit.keep(acquireGearGeometry({ ...cut, teeth, boreRadius: bore }, kit.quality)), material, 'side-gears');
        mesh.rotation.z = -phase;
        spin.add(mesh);
        on.add(spin);
        this.gears.push({ spin, turns });
      };
      gear(tube, side, BORE.shaft, glowing, 0, -1);
      gear(mate, own, end === 0 ? BORE.unit : BORE.shaft, kit.gearSteel, meshPhase(0 as Radians, side, own, phi as Radians), side / own);
      this.buildCase(kit, on, pair, tube, mate);
    });
  }

  private buildCase(kit: TrainKit, on: THREE.Object3D, { teeth: [side, own], module }: SpurPlan, tube: THREE.Vector3, mate: THREE.Vector3): void {
    const r = (teeth: number): number => ((teeth * module) / 2 + module + CASE.gap) * MM;
    const bodies = extrude(hullShape([{ x: mate.x - tube.x, y: mate.y - tube.y, r: r(own) }, { x: 0, y: 0, r: r(side) }]), 2 * CASE.half * MM, { thickness: CASE.bevel * MM, segments: 1 });
    const boss = band(20, 27, -CASE.half - 12, CASE.half + 12, 28);
    const holder = new THREE.Group();
    holder.position.copy(tube);
    on.add(holder);
    kit.shell(holder, merge([bodies, boss]), 'side-case', 200);
  }

  /** `angle` is the pinion's, forward positive, rad. */
  turn(angle: number): void {
    for (const { spin, turns } of this.gears) spin.rotation.z = wrap(angle * turns);
  }
}
