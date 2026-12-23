// The rubber a sliding tyre leaves on the road: a ribbon a wheel, laid in short pieces while its patch slides. Each wheel
// has a fixed number of pieces and lays the newest over its oldest, so a session of any length keeps the last of its
// marks and allocates nothing. Plan frame of the circuit (track-model.ts), one draw for all four wheels.

import * as THREE from 'three';
import type { Metres } from '../../shared/units.ts';
import { ROAD_UNIT, ROAD_Y, type RoadLook } from '../car/road-look.ts';
import type { CentrePoint } from '../car/track-model.ts';
import { SKID_MARK } from '../palette.ts';

/** Pieces a wheel keeps: with STEP_M, forty-odd metres of sliding, about as far as the road is drawn. */
const PIECES = 120;
/** Length of a piece along the lap. */
export const STEP_M = 0.4 as Metres;
/** How dark a mark of a patch that slides whole is [illustration]. */
const DARKEST = 0.5;
const WHEELS = 4;
/** Numbers a wheel keeps of its last piece's end. */
const END = 5;

/** A tread's place from the car's centre, m forward and left, and its width. */
export interface Foot {
  forward: number;
  left: number;
  width: number;
}

export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private readonly position: THREE.BufferAttribute;
  private readonly colour: THREE.BufferAttribute;
  /** The next piece of each wheel. */
  private readonly next = [0, 0, 0, 0];
  /** Where each wheel's last piece ended: its left and right edge on the plan, scene x and z, and how dark. */
  private readonly ends = new Float64Array(WHEELS * END);
  private readonly material: THREE.MeshBasicMaterial;

  constructor(look: RoadLook) {
    const vertices = WHEELS * PIECES * 4;
    this.position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colour = new THREE.BufferAttribute(new Float32Array(vertices * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    // Of a piece: left and right at its start, left and right at its end; facing up as RibbonBuilder's quads.
    for (let v = 0; v < vertices; v += 4) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.colour);
    geometry.setIndex(index);
    this.material = new THREE.MeshBasicMaterial({ color: SKID_MARK, vertexColors: true, transparent: true, depthWrite: false });
    look.fadeToo(this.material);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.name = 'marks';
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    // On the road and under the stage's floor, whose shadow falls on the marks and which writes depth above them.
    this.mesh.renderOrder = -1;
    this.clear();
  }

  clear(): void {
    const p = this.position.array;
    // An unused piece has no area; every vertex lies at the road's height for good.
    for (let i = 0; i < p.length; i++) p[i] = i % 3 === 1 ? ROAD_Y : 0;
    this.colour.array.fill(1);
    this.position.needsUpdate = this.colour.needsUpdate = true;
    this.ends.fill(0);
    this.mesh.visible = false;
  }

  /**
   * The car's centre has come to `at` on the plan. Each wheel's mark runs from its last point to here, as dark as its
   * patch slides at either end (`slide`, 0…1), unless neither end slides or the two are not one drive (`join` false).
   * All four wheels in one call on records: numbers passed one by one are boxed, a few hundred bytes a frame.
   */
  lay(at: CentrePoint, feet: readonly Foot[], slide: readonly number[], join: boolean): void {
    const ends = this.ends;
    const c = Math.cos(at.heading);
    const s = Math.sin(at.heading);
    let laid = false;
    for (let k = 0; k < WHEELS; k++) {
      const { forward, left, width } = feet[k]!;
      const e = k * END;
      const l = left + width / 2;
      const r = left - width / 2;
      const lx = (at.y + s * forward + c * l) * ROAD_UNIT;
      const lz = (at.x + c * forward - s * l) * ROAD_UNIT;
      const rx = (at.y + s * forward + c * r) * ROAD_UNIT;
      const rz = (at.x + c * forward - s * r) * ROAD_UNIT;
      const dark = DARKEST * Math.min(1, Math.max(0, slide[k]!));
      if (join && (dark > 0 || ends[e + 4]! > 0)) {
        const v = (k * PIECES + this.next[k]!) * 4;
        this.next[k] = (this.next[k]! + 1) % PIECES;
        const p = this.position.array;
        const alpha = this.colour.array;
        p[v * 3] = ends[e]!;
        p[v * 3 + 2] = ends[e + 1]!;
        p[v * 3 + 3] = ends[e + 2]!;
        p[v * 3 + 5] = ends[e + 3]!;
        p[v * 3 + 6] = lx;
        p[v * 3 + 8] = lz;
        p[v * 3 + 9] = rx;
        p[v * 3 + 11] = rz;
        alpha[v * 4 + 3] = alpha[v * 4 + 7] = ends[e + 4]!;
        alpha[v * 4 + 11] = alpha[v * 4 + 15] = dark;
        laid = true;
      }
      ends[e] = lx;
      ends[e + 1] = lz;
      ends[e + 2] = rx;
      ends[e + 3] = rz;
      ends[e + 4] = dark;
    }
    if (!laid) return;
    this.position.needsUpdate = this.colour.needsUpdate = true;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
