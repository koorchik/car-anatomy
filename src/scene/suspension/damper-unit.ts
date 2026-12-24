// The spring and damper of a corner in 3D: a MacPherson strut, or a coilover between the body and an arm, a link or
// the knuckle. Both hang the same parts from the top mount along the unit's axis (local −Y of `top`): the chrome rod
// with its piston, the upper spring seat, the bump stop and the coil. The damper's body differs: a strut's tube is
// rigid with the knuckle (or a split knuckle's carrier), so the corner adds `tube` and `oil`, built in that frame, to
// it; a coilover's tube hangs from its lower eye in `bottom`, which points at the top mount each frame.
//
// Lengths along the unit come from the corner: the tube's top meets the bump stop exactly at the stop's contact length
// (resolveCorner), and the rod keeps the piston under the rod guide at top-out.
//
// An inverted (upside-down) strut turns the damper over: the thick body hangs from the top mount in `top`, and a chrome
// inner tube, thinner than the body and far thicker than a rod, is clamped in the knuckle with the piston on its upper
// end and the lower spring seat just above the clamp. The bump stop hangs under the body and lands on that seat, so the
// body's bottom meets it at the same contact length. The inner tube stays inside the body by the guide at top-out and
// its piston clear of the body's cap at full bump: with a strut's whole travel that needs the body to pass up through
// the top mount, as a body clamped in its mount does, so its cap stands above it.

import * as THREE from 'three';
import { tag } from '../model-types.ts';
import { merge } from '../geometry.ts';
import { boss, type CoilDetail, CoilSpring, lathe, latheAlong, placeAlong, ringProfile, rodBetween } from './geometry.ts';
import type { CornerMaterials } from './materials.ts';
import type { PartKey } from '../part-keys.ts';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

export interface DamperUnitSize {
  /** A MacPherson strut (tube on the knuckle, bearing in the top mount) or a coilover. */
  strut: boolean;
  /** Part of the damper's body: 'susp.strut' or 'susp.damper'. */
  part: PartKey;
  /** Radii of the tube and the rod, the coil's mean radius, its turns and closed end turns, scene units. */
  tubeR: number;
  rodR: number;
  springMeanR: number;
  springTurns: number;
  springEndTurns: number;
  /** How finely its wire is turned. */
  springDetail?: CoilDetail;
  /** Upper seat below the top mount and lower seat above the lower point, along the axis, scene units. */
  upperSeat: number;
  lowerSeat: number;
  /** The bump stop's length, the damper's length where the stop touches and at top-out, and its shortest length over
   *  the travel, scene units. */
  stopLength: number;
  contact: number;
  topOut: number;
  shortest: number;
  /** Rod guide at the top of the tube, scene units. */
  guide: number;
  /** Wire diameter of the coil, scene units; null: no coil on this unit (the spring sits elsewhere). */
  wire: number | null;
  /** Lower spring seat's outer radius, scene units. */
  seatR: number;
  /** A strut's damper upside-down: `tubeR` is then the body's radius, `innerR` the inner tube's, and the bump stop sits
   *  on the inner tube (`rodR` is not drawn). */
  inverted: boolean;
  innerR: number;
}

export class DamperUnit {
  /** Hung from the top mount: rod, piston, upper seat, bump stop, coil. Local −Y runs down the axis. */
  readonly top = new THREE.Group();
  readonly topMount: THREE.Mesh;
  /** The upper seat assembly and the rod (and the coil and stop), for the views. */
  readonly upper: THREE.Mesh;
  readonly rod: THREE.Mesh;
  readonly piston: THREE.Mesh;
  readonly bumpStop: THREE.Mesh;
  readonly spring: CoilSpring | null;
  readonly springMesh: THREE.Mesh | null;
  /** A coilover's tube, oil and lower eye hang here: origin at the lower point, +Y towards the top mount. */
  readonly bottom = new THREE.Group();
  /** The damper's body: a strut's or a coilover's tube, or an inverted strut's body (hung in `top`). */
  readonly tube: THREE.Mesh;
  readonly oil: THREE.Mesh;
  /** An inverted strut's lower spring seat on the inner tube; null otherwise (the seat is part of the tube). */
  readonly seat: THREE.Mesh | null;
  /** What a strut's corner hangs on the knuckle (or a split knuckle's carrier), built in that frame: the tube and its
   *  oil, or an inverted strut's inner tube (`rod`), piston and lower seat. Empty for a coilover. */
  readonly onKnuckle: THREE.Mesh[];
  readonly size: DamperUnitSize;
  /** Where the bump stop lands, above the lower point along the axis, scene units: the tube's top, or an inverted
   *  strut's lower seat. The damper and the stop push the knuckle's side there. */
  readonly stopSeat: number;
  /** Bottom of what the knuckle clamps (the tube, or the inner tube), above the lower point (negative: below), and the
   *  radius of the clamp round it, scene units. */
  readonly tubeBottom: number;
  readonly clampR: number;
  /** An inverted strut's body: its bottom below the top mount and its cap above it, and the inner tube's top above the
   *  lower point, scene units; 0 on any other unit. */
  readonly bodyBottom: number;
  readonly bodyTop: number;
  readonly innerTop: number;
  /** How far the bump stop is squeezed, 0..1 of its length, after update(). */
  squeeze = 0;
  /** Length top mount to lower point after update(), scene units. */
  length = 0;
  wire: number;
  private readonly d = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly x = new THREE.Vector3();
  private readonly z = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  /**
   * `tubeAt`: a strut's tube is built at the design lower point along the design axis, in the knuckle's frame; a
   * coilover's is built in `bottom` (pass null).
   */
  constructor(size: DamperUnitSize, m: CornerMaterials, tubeAt: { lower: THREE.Vector3; dir: THREE.Vector3 } | null) {
    this.size = size;
    const s = size;
    this.wire = s.wire ?? 0;

    // ---- Top mount on the body: rubber, with the bearing a strut turns on ----
    const k = s.strut ? 1 : 0.72;
    this.topMount = tag(
      new THREE.Mesh(
        merge([
          latheAlong(ringProfile(0.12, 0.72 * k, -0.12 * k, 0.05 * k), new THREE.Vector3(), UP, 32, true),
          latheAlong(ringProfile(0.12, 0.62 * k, 0.05 * k, 0.12 * k), new THREE.Vector3(), UP, 32, true),
        ]),
        m.rubber,
      ),
      'susp.top-mount',
    );
    this.top.name = s.strut ? 'strut-top' : 'damper-top';
    const seatR = s.seatR;
    const inverted = s.strut && s.inverted && tubeAt !== null;
    let rodLength = 0;

    let stopR: number;
    if (inverted) {
      // The body's bottom meets the stop on the seat exactly at the contact length; the inner tube stays the guide
      // inside it at top-out, and its piston (0.13 above the tube's top) clears the body's cap at full bump.
      const seatY = s.lowerSeat;
      this.stopSeat = seatY;
      this.bodyBottom = s.contact - s.stopLength - seatY;
      this.innerTop = s.topOut - this.bodyBottom + s.guide;
      this.bodyTop = Math.max(0.2, this.innerTop + 0.21 - s.shortest);
      this.tubeBottom = -0.3;
      this.clampR = s.innerR + 0.08;
      stopR = s.innerR + 0.05;
    } else {
      // The tube's top meets the bump stop exactly when the damper is as short as the stop's contact length.
      const tubeTop = s.contact - s.upperSeat - s.stopLength;
      this.stopSeat = tubeTop;
      // The rod is long enough to keep the piston under the guide at top-out.
      rodLength = s.topOut - tubeTop + s.guide + 0.1;
      this.tubeBottom = Math.min(-0.1, s.shortest - rodLength - 0.25);
      this.bodyBottom = 0;
      this.bodyTop = 0;
      this.innerTop = 0;
      this.clampR = s.tubeR + 0.08;
      stopR = s.rodR + 0.13;
    }

    // ---- Hung from the top: upper seat, rod (or an inverted strut's body), bump stop, coil ----
    const upperParts = inverted
      ? [
          // The bearing round the body, the upper spring seat on it, and the nut on the body's cap.
          latheAlong(ringProfile(s.tubeR, 0.5, -0.2, -0.12), new THREE.Vector3(), UP, 28, true),
          latheAlong(ringProfile(s.tubeR, seatR, -s.upperSeat, -s.upperSeat + 0.04), new THREE.Vector3(), UP, 36, true),
          boss(new THREE.Vector3(0, this.bodyTop + 0.05, 0), UP, 0.14, 0.1, 6),
        ]
      : s.strut
        ? [
            // Bearing under the mount, a neck down to the upper spring seat, and the seat itself.
            latheAlong(ringProfile(0.15, 0.5, -0.2, -0.12), new THREE.Vector3(), UP, 28, true),
            latheAlong(ringProfile(0.15, 0.36, -s.upperSeat + 0.04, -0.2), new THREE.Vector3(), UP, 28, true),
            latheAlong(ringProfile(0.15, seatR, -s.upperSeat, -s.upperSeat + 0.04), new THREE.Vector3(), UP, 36, true),
            // The nut on the rod's end above the mount: the same steel, so the same draw call.
            boss(new THREE.Vector3(0, 0.3, 0), UP, 0.17, 0.12, 6),
          ]
        : [
            latheAlong(ringProfile(s.rodR, 0.3, -s.upperSeat + 0.04, -0.1), new THREE.Vector3(), UP, 24, true),
            // The spring's upper seat, only when the coil is on this unit.
            ...(s.wire !== null ? [latheAlong(ringProfile(s.rodR, seatR, -s.upperSeat, -s.upperSeat + 0.04), new THREE.Vector3(), UP, 32, true)] : []),
            boss(new THREE.Vector3(0, 0.22, 0), UP, 0.14, 0.1, 6),
          ];
    this.upper = tag(new THREE.Mesh(merge(upperParts), m.steel), 'susp.top-mount');

    // Piston with its valve shims, along +Y about `y`; a rod's has its nut below.
    const pistonParts = (y: number, nut: boolean): THREE.BufferGeometry[] => {
      const pr = s.tubeR - 0.07;
      return [
        boss(new THREE.Vector3(0, y, 0), UP, pr, 0.1, 24),
        boss(new THREE.Vector3(0, y + 0.09, 0), UP, pr - 0.04, 0.025, 24),
        boss(new THREE.Vector3(0, y + 0.12, 0), UP, pr - 0.07, 0.02, 24),
        boss(new THREE.Vector3(0, y - 0.09, 0), UP, pr - 0.04, 0.025, 24),
        boss(new THREE.Vector3(0, y - 0.12, 0), UP, pr - 0.07, 0.02, 24),
        ...(nut ? [boss(new THREE.Vector3(0, y - 0.17, 0), UP, 0.08, 0.06, 6)] : []),
      ];
    };

    // Bump stop: corrugated, hung under the upper seat (or an inverted body's bottom), squeezed by scaling along the axis.
    const stopProfile: Array<[number, number]> = [];
    const folds = 4;
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      stopProfile.push([stopR + 0.06 * (0.5 - 0.5 * Math.cos(2 * Math.PI * folds * u)) + 0.03 * u, -u * s.stopLength]);
    }
    stopProfile.reverse();
    const stopIn = (inverted ? s.innerR : s.rodR) + 0.01;
    this.bumpStop = tag(new THREE.Mesh(lathe([[stopIn, -s.stopLength], ...stopProfile, [stopIn, 0]], 28), m.bumpStop), 'susp.bump-stop');
    this.bumpStop.position.y = inverted ? -this.bodyBottom : -s.upperSeat;

    if (inverted) {
      const at = tubeAt!;
      // The body in `top`: from its cap above the mount down to its bottom, the inner tube's seal there; oil inside.
      const R = s.tubeR;
      const bodyProfile: Array<[number, number]> = [
        [s.innerR + 0.02, -this.bodyBottom],
        [R - 0.04, -this.bodyBottom],
        [R, -this.bodyBottom + 0.04],
        [R, this.bodyTop - 0.06],
        [R - 0.06, this.bodyTop],
        [0.0001, this.bodyTop],
      ];
      this.tube = tag(new THREE.Mesh(lathe(bodyProfile, 32, true), m.strut), s.part);
      const oilProfile: Array<[number, number]> = [
        [s.innerR + 0.01, -this.bodyBottom + 0.06],
        [R - 0.04, -this.bodyBottom + 0.06],
        [R - 0.04, this.bodyTop - 0.08],
        [0.0001, this.bodyTop - 0.08],
      ];
      this.oil = tag(new THREE.Mesh(lathe(oilProfile, 24, true), m.oil), 'susp.damper-oil');
      // On the knuckle: the inner tube, its piston and the lower spring seat just above the clamp.
      const innerProfile: Array<[number, number]> = [
        [0.0001, this.tubeBottom],
        [s.innerR, this.tubeBottom],
        [s.innerR, this.innerTop - 0.02],
        [s.innerR - 0.02, this.innerTop],
        [0.0001, this.innerTop],
      ];
      this.rod = tag(new THREE.Mesh(latheAlong(innerProfile, at.lower, at.dir, 24, true), m.chrome), 'susp.strut-inner-tube');
      this.piston = tag(new THREE.Mesh(placeAlong(merge(pistonParts(this.innerTop, false)), at.lower, at.dir), m.piston), 'susp.damper-piston');
      this.seat = tag(new THREE.Mesh(latheAlong(ringProfile(s.innerR, seatR, s.lowerSeat - 0.05, s.lowerSeat), at.lower, at.dir, 36, true), m.strut), 'susp.strut-inner-tube');
      this.top.add(this.upper, this.tube, this.oil, this.bumpStop);
      this.onKnuckle = [this.rod, this.piston, this.seat];
    } else {
      this.rod = tag(new THREE.Mesh(rodBetween(new THREE.Vector3(0, s.strut ? 0.35 : 0.25, 0), new THREE.Vector3(0, -rodLength, 0), s.rodR, 16), m.chrome), 'susp.damper-rod');
      this.piston = tag(new THREE.Mesh(merge(pistonParts(-rodLength, true)), m.piston), 'susp.damper-piston');
      this.top.add(this.upper, this.rod, this.piston, this.bumpStop);

      // ---- The damper's body: tube with the lower spring seat, and the oil inside ----
      const tubeR = s.tubeR;
      const tubeTop = this.stopSeat;
      const tubeProfile: Array<[number, number]> = [
        [0.0001, this.tubeBottom],
        [tubeR, this.tubeBottom],
        [tubeR, tubeTop - 0.06],
        [tubeR - 0.06, tubeTop],
        [s.rodR + 0.02, tubeTop],
      ];
      const seat = ringProfile(tubeR, seatR, s.lowerSeat - 0.05, s.lowerSeat);
      const oilProfile: Array<[number, number]> = [
        [0.0001, this.tubeBottom + 0.04],
        [tubeR - 0.04, this.tubeBottom + 0.04],
        [tubeR - 0.04, tubeTop - 0.35],
        [0.0001, tubeTop - 0.35],
      ];
      const tubeParts: THREE.BufferGeometry[] = [];
      let oilGeo: THREE.BufferGeometry;
      if (tubeAt) {
        tubeParts.push(latheAlong(tubeProfile, tubeAt.lower, tubeAt.dir, 28, true));
        if (s.wire !== null) tubeParts.push(latheAlong(seat, tubeAt.lower, tubeAt.dir, 36, true));
        oilGeo = latheAlong(oilProfile, tubeAt.lower, tubeAt.dir, 24, true);
      } else {
        tubeParts.push(lathe(tubeProfile, 28, true));
        if (s.wire !== null) tubeParts.push(lathe(seat, 36, true));
        // The lower eye across the unit, on the arm's bolt, and the stem from the tube's bottom down to it.
        tubeParts.push(boss(new THREE.Vector3(), FORWARD, 0.2, 0.34, 20), rodBetween(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0, this.tubeBottom + 0.02, 0), 0.14, 16));
        oilGeo = lathe(oilProfile, 24, true);
      }
      this.tube = tag(new THREE.Mesh(merge(tubeParts), m.strut), s.part);
      this.oil = tag(new THREE.Mesh(oilGeo, m.oil), 'susp.damper-oil');
      this.seat = null;
      if (tubeAt) this.onKnuckle = [this.tube, this.oil];
      else {
        this.onKnuckle = [];
        this.bottom.add(this.tube, this.oil);
      }
    }
    this.oil.renderOrder = 1;

    if (s.wire !== null) {
      this.spring = new CoilSpring(s.springMeanR, s.springTurns, s.springEndTurns, ...(s.springDetail ?? []));
      this.springMesh = tag(new THREE.Mesh(this.spring.geometry, m.spring), 'susp.spring');
      this.springMesh.position.y = -s.upperSeat;
      this.springMesh.frustumCulled = false;
      this.top.add(this.springMesh);
    } else {
      this.spring = null;
      this.springMesh = null;
    }
  }

  /**
   * Poses the unit between the top mount and the lower point (body frame, scene): the rod hangs from `top` towards
   * `lower`, and a coilover's tube stands on `lower` towards `top`. Exploded, the top's parts go up the axis.
   */
  update(top: THREE.Vector3, lower: THREE.Vector3, explode: number, thinCoil: boolean): void {
    const s = this.size;
    const d = this.d.copy(lower).sub(top);
    const L = d.length();
    this.length = L;
    d.divideScalar(L);
    const e = explode;
    this.top.quaternion.setFromUnitVectors(DOWN, d);
    this.top.position.copy(top).addScaledVector(d, -e * 0.6 * L);
    this.topMount.position.copy(top).addScaledVector(UP, e * 0.6 * L + e * 1.2);
    if (!s.strut) {
      // The tube's eye stays on its bolt; the tube's axis points at the top mount, its eye's axis along the car.
      const up = this.w.copy(d).negate();
      const ref = Math.abs(up.z) > 0.9 ? UP : FORWARD;
      this.x.crossVectors(up, ref).normalize();
      this.z.crossVectors(this.x, up);
      this.bottom.quaternion.setFromRotationMatrix(this.m.makeBasis(this.x, up, this.z));
      this.bottom.position.copy(lower);
    }
    if (this.spring && this.springMesh) {
      this.spring.update(L - s.upperSeat - s.lowerSeat, thinCoil ? 0.035 : this.wire / 2);
      this.springMesh.position.y = -s.upperSeat + e * 2.2;
    }
    // Bump stop: squeezed by the tube's top (an inverted body's bottom on the seat) once the gap closes.
    const room = L - (s.contact - s.stopLength);
    this.squeeze = Math.min(0.85, Math.max(0, 1 - room / s.stopLength));
    this.bumpStop.scale.y = 1 - this.squeeze;
  }
}

/**
 * A coil that does not sit on the damper (its own points on the body and on an arm, a link or the knuckle): the coil
 * between two seat cups, hung from its body end along local −Y like a unit's top.
 */
export class LoneSpring {
  readonly group = new THREE.Group();
  readonly spring: CoilSpring;
  readonly mesh: THREE.Mesh;
  readonly seats: THREE.Mesh;
  readonly lowerSeat: THREE.Mesh;
  wire: number;
  length = 0;
  private readonly seat: number;
  private readonly d = new THREE.Vector3();

  constructor(meanR: number, turns: number, endTurns: number, wire: number, m: CornerMaterials, detail: CoilDetail = []) {
    this.wire = wire;
    this.seat = 0.04;
    this.spring = new CoilSpring(meanR, turns, endTurns, ...detail);
    this.mesh = tag(new THREE.Mesh(this.spring.geometry, m.spring), 'susp.spring');
    this.mesh.position.y = -this.seat;
    this.mesh.frustumCulled = false;
    const cup = (y0: number, y1: number): THREE.BufferGeometry => latheAlong(ringProfile(meanR - 0.12, meanR + 0.12, y0, y1), new THREE.Vector3(), UP, 32, true);
    this.seats = tag(new THREE.Mesh(cup(-this.seat, 0), m.steel), 'susp.spring');
    this.lowerSeat = tag(new THREE.Mesh(cup(0, this.seat), m.steel), 'susp.spring');
    this.group.add(this.mesh, this.seats, this.lowerSeat);
  }

  update(top: THREE.Vector3, lower: THREE.Vector3, explode: number, thinCoil: boolean): void {
    const d = this.d.copy(lower).sub(top);
    const L = d.length();
    this.length = L;
    d.divideScalar(L);
    this.group.quaternion.setFromUnitVectors(DOWN, d);
    this.group.position.copy(top).addScaledVector(d, -explode * 0.6 * L);
    this.spring.update(L - 2 * this.seat, thinCoil ? 0.035 : this.wire / 2);
    this.lowerSeat.position.y = -L;
  }
}
