// The dog that cuts one halfshaft of an axle behind a coupling (stage W4; `decoupler` of the record): Audi's quattro ultra
// has it at the rear axle (docs/research/awd-layouts.md §1.2). It stands between the differential and the inner joint of
// that halfshaft: a toothed rim on the differential's stub, another on the shaft to the joint, and a sleeve over the
// second one that slides over both. Out, the wheel turns its halfshaft and the sleeve alone, and with the coupling open
// too nothing drives the crown wheel and the propshaft: they stand. Its size is drawn to look right, not data.
//
// Frame: the axle's (axle-unit.ts): X to the car's right, `sign` toward the side that is cut.

import * as THREE from 'three';
import { extrude, gearShape, merge, MM, zCylinder } from '../geometry.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { band } from './centre-bodies.ts';
import type { TrainKit } from './train.ts';

/** From the end of the differential's case to the joint's cup, mm from the axle's middle: the least the dog is drawn in. */
const FROM = 84;
const LEAST = 30;
/** How the length between them is shared: the stub's rim, then the shaft's, and the sleeve on them open and closed. */
const SHARE = { stub: 0.36, shaft: 0.42, open: [0.52, 0.94], closed: [0.14, 0.56] } as const;
const RIM = { tip: 27, root: 24, teeth: 22 } as const;

export interface DecouplerPlace {
  /** What the case and the rims are put on: the axle's carrier, its stub and the shaft beyond the cut. */
  carrier: THREE.Object3D;
  stub: THREE.Object3D;
  shaft: THREE.Object3D;
  sign: 1 | -1;
  /** Where the joint's cup begins, mm from the axle's middle. */
  cupAt: number;
}

export class Decoupler {
  /** Where the stub's own shaft ends and the one beyond the cut begins, mm from the axle's middle. */
  readonly stubTo: number;
  readonly shaftFrom: number;
  private readonly sleeve: THREE.Mesh;
  private readonly throwMm: number;
  private readonly light: (closed: boolean) => void;
  private closed = true;

  constructor(kit: TrainKit, { carrier, stub, shaft, sign, cupAt }: DecouplerPlace) {
    const length = Math.max(LEAST, cupAt - FROM);
    const at = (share: number): number => FROM + share * length;
    /** Laid along X, outward on the cut side. */
    const laid = (g: THREE.BufferGeometry): THREE.BufferGeometry => (sign > 0 ? g.rotateY(Math.PI / 2) : g.rotateY(-Math.PI / 2));
    this.stubTo = at(SHARE.stub);
    this.shaftFrom = at(SHARE.shaft);
    const rim = (from: number, to: number): THREE.BufferGeometry =>
      laid(extrude(gearShape(RIM.tip * MM, RIM.root * MM, RIM.teeth, 15 * MM), (to - from) * MM).translate(0, 0, ((from + to) / 2) * MM));
    stub.add(kit.mesh(rim(FROM, this.stubTo), kit.gearSteel, 'decoupler'));
    shaft.add(kit.mesh(rim(this.shaftFrom, at(1)), kit.gearSteel, 'decoupler'));
    const gold = kit.metal('#c9a64a', 0.9, 0.35);
    const [a, b] = SHARE.closed.map(at) as [number, number];
    const groove = (b - a) / 3;
    const profile: Array<[number, number]> = [[RIM.tip + 0.6, a], [39, a], [39, a + groove], [34, a + groove], [34, b - groove], [39, b - groove], [39, b], [RIM.tip + 0.6, b], [RIM.tip + 0.6, a]];
    // A lug, so that its turning reads beside a stub that stands.
    const lug = new THREE.BoxGeometry(6 * MM, 6 * MM, groove * MM).translate(0, 40 * MM, (a + groove / 2) * MM);
    this.sleeve = kit.mesh(laid(merge([lathe(profile, 36), lug])), gold, 'decoupler');
    shaft.add(this.sleeve);
    this.throwMm = sign * (at(SHARE.open[0]) - a);
    // The housing's side grows a barrel round the dog; its actuator sits on top.
    const barrel = band(46, 52, FROM + 20, Math.max(cupAt, FROM + LEAST) - 2, 32);
    const actuator = zCylinder(17 * MM, 46 * MM, 20, 0, 62 * MM, (FROM + 30) * MM);
    kit.shell(carrier, laid(merge([barrel, actuator])), 'decoupler-case', 170);
    this.light = (on) => kit.glow(gold, on ? 1 : 0);
    this.light(true);
  }

  set(closed: boolean): void {
    if (closed === this.closed) return;
    this.closed = closed;
    this.light(closed);
    this.sleeve.position.x = closed ? 0 : this.throwMm * MM;
  }
}
