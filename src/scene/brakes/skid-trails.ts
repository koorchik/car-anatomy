// The marks a recorded stop leaves on the road (src/brakes/runs/stop-record.ts): a ribbon along the way of every wheel
// that stands while the car goes, laid out at once for the whole run and shown up to a moment by the length of the draw
// range, so a car that swings round draws the curves its wheels really took. One mesh, one draw call.
//
// In the frame of the balance model (balance-model.ts): forward is −Z and left −X, the origin under the centre of mass at
// the moment shown, which show() moves the ribbons to.

import * as THREE from 'three';
import { STOP_STRIDE, stopCarAt, stopWheelAt, type StopRows } from '../../brakes/runs/stop-record.ts';
import { SCENE_PER_M } from '../../shared/units.ts';
import { SKID_MARK } from '../palette.ts';

/** Over the road, as the other marks (balance-model.ts). */
const Y = -0.025;
/** A wheel that stands, turning slower than this, rad/s, or is past this slip, of either sign, as the car may slide tail first, or goes sideways this much, m/s, rubs the road; slower than CREEP it leaves nothing. */
const STANDS_RAD_S = 0.3;
const RUBS = 0.9;
const SIDEWAYS_MS = 2;
const CREEP_MS = 0.4;
/** A ribbon has a cross line every so many metres at most. */
const STEP_M = 0.12;

export interface TrailWheel {
  /** From the centre of mass, m: ahead of it, to its left; the mark's width. */
  ahead: number;
  left: number;
  width: number;
}

export class SkidTrails {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Per sample: how much of the index is laid by then. */
  private readonly until: Uint32Array;
  private readonly sampleS: number;

  constructor(record: StopRows, wheels: readonly TrailWheel[]) {
    const { data, samples, sampleS } = record;
    this.sampleS = sampleS;
    this.until = new Uint32Array(samples);
    const position: number[] = [];
    const index: number[] = [];
    const [cu, cv, cx, cy, cyaw, crate, cslip, comega] = [stopCarAt('u'), stopCarAt('v'), stopCarAt('x'), stopCarAt('y'), stopCarAt('yaw'), stopCarAt('yawRate'), stopWheelAt('slip', 0), stopWheelAt('omega', 0)];
    /** By wheel: the last cross line, its place on the road and its first vertex; null while the wheel rolls. */
    const last: Array<{ x: number; y: number; vertex: number } | null> = wheels.map(() => null);
    for (let i = 0; i < samples; i++) {
      const row = i * STOP_STRIDE;
      const yaw = data[row + cyaw]!;
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      wheels.forEach(({ ahead, left, width }, w) => {
        // The patch over the road, in the car's frame.
        const along = data[row + cu]! - data[row + crate]! * left;
        const across = data[row + cv]! + data[row + crate]! * ahead;
        const rubs = Math.hypot(along, across) > CREEP_MS && (Math.abs(data[row + comega + w]!) < STANDS_RAD_S || Math.abs(data[row + cslip + w]!) > RUBS || Math.abs(across) > SIDEWAYS_MS);
        if (!rubs) {
          last[w] = null;
          return;
        }
        const x = data[row + cx]! + ahead * c - left * s;
        const y = data[row + cy]! + ahead * s + left * c;
        const before = last[w];
        if (before && Math.hypot(x - before.x, y - before.y) < STEP_M) return;
        const vertex = position.length / 3;
        // Across the wheel's own way over the road, wherever the wheel points.
        const speed = Math.hypot(along, across);
        const [wx, wy] = [(along * c - across * s) / speed, (along * s + across * c) / speed];
        for (const side of [1, -1]) position.push(-(y + (side * wx * width) / 2) * SCENE_PER_M, 0, -(x - (side * wy * width) / 2) * SCENE_PER_M);
        if (before) index.push(before.vertex, before.vertex + 1, vertex, before.vertex + 1, vertex + 1, vertex);
        last[w] = { x, y, vertex };
      });
      this.until[i] = index.length;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: SKID_MARK, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.userData.noFit = true;
    this.mesh.raycast = () => {};
    this.mesh.position.y = Y;
  }

  /** The marks laid by `t`, s of the record, with the centre of mass at x along the road and y to its left, m. */
  show(t: number, x: number, y: number): void {
    const i = Math.min(this.until.length - 1, Math.max(0, Math.floor(t / this.sampleS)));
    const count = this.until[i]!;
    this.mesh.visible = count > 0;
    this.mesh.geometry.setDrawRange(0, count);
    this.mesh.position.x = y * SCENE_PER_M;
    this.mesh.position.z = this.base + x * SCENE_PER_M;
  }

  /** Where the centre of mass stands in the model along Z, scene units. */
  base = 0;

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
