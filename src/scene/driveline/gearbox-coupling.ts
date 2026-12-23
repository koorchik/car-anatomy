// The coupling at the rear end of a longitudinal gearbox (stage W4): the plate pack that brings in the second axle, in a
// housing of its own right behind the gearbox's case, as Audi's quattro ultra and Porsche's Macan have it
// (docs/research/awd-layouts.md §1). A wet clutch pressed by an actuator, or a viscous unit a page puts in its place.
//
// Which part turns with which axle follows from the way forward:
//   the rear axle hangs    the gearbox's hollow shaft carries the drum and, through its front wall, the shaft forward; the
//                          hub on the propshaft follows as far as the plates hold
//   the front one hangs    beside the box: the gearbox's shaft goes straight through to the propshaft with the hub on it,
//                          and the drum turns the gear for the tube beside the box; inside the box: the drum is the way
//                          back and the hub sits on the thin shaft
//
// The plates have windows, holes in the drum's and slots in the hub's, so that their slip reads. Proportions are drawn to
// look right: neither maker publishes the pack.
//
// Frame: the unit's (centre-bodies.ts): Z along the shafts, backward, forward is a turn by +angle.

import * as THREE from 'three';
import type { AxleName } from '../../drivetrain/driveline-record.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { extrude, merge, MM, zCylinder } from '../geometry.ts';
import { band, IN, spinIn, windowed, type CentreTurn, type CentreUnitBody } from './centre-bodies.ts';
import type { ForwardPlan } from './plan.ts';
import { CENTRE_AHEAD_MM, wrap, type TrainKit } from './train.ts';

/** The pack: half its length, its drum's radius and the radius of the hub that carries the inner plates, mm. */
export const PACK = { half: 44, drumR: 82, hubR: 34, plates: 11 } as const;
/** The housing's radius and its rear end behind the middle of the pack, mm. */
const HOUSING_R = 104;
const HOUSING_BACK = 128;

export interface GearboxCouplingPlace {
  hung: AxleName;
  forward: ForwardPlan['kind'];
  body: 'coupling' | 'viscous';
}

export class GearboxCoupling implements CentreUnitBody {
  readonly group = new THREE.Group();
  /** Turns with the axle the gearbox drives directly. */
  private readonly own: THREE.Group;
  /** Turns with the axle that hangs. */
  private readonly hung: THREE.Group;
  private readonly hungAxle: AxleName;
  private readonly hold: (share: number) => void;

  constructor(kit: TrainKit, { hung, forward, body }: GearboxCouplingPlace) {
    const [own, other] = [spinIn(this.group), spinIn(this.group)];
    this.own = own;
    this.hung = other;
    this.hungAxle = hung;
    const { half, drumR, hubR, plates: count } = PACK;
    const part = body === 'viscous' ? 'viscous-unit' : 'gearbox-coupling';
    // The drum is on the gearbox's side unless its shaft goes on through the pack.
    const through = hung === 'front' && forward === 'side';
    const [drumSpin, hubSpin] = through ? [other, own] : [own, other];
    // Its bores let past what runs in the middle: the propshaft's end, or the gearbox's own shaft.
    const front = through ? 22 : hung === 'rear' ? 0 : 12;
    const back = hung === 'rear' || through ? 22 : 0;
    kit.drum(drumSpin, lathe([[front, -half - 8], [drumR - 8, -half - 8], [drumR, -half], [drumR, half], [drumR - 8, half + 8], [back, half + 8]], 44), part);

    const plate = kit.metal('#b08d57', 0.8, 0.4);
    const [outer, inner] = [windowed(hubR + 6, drumR - 3, 12, false), windowed(hubR, drumR - 10, 16, true)];
    const step = (2 * (half - 7)) / (count - 1);
    const [outers, inners]: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
    for (let k = 0; k < count; k++) (k % 2 === 0 ? outers : inners).push(extrude(k % 2 === 0 ? outer : inner, 2.2 * MM, undefined, 8).translate(0, 0, (k * step - half + 7) * MM));
    drumSpin.add(kit.mesh(merge(outers), plate, part));
    // The hub: a sleeve under the plates on a web to its shaft.
    const shaftR = through || hung === 'rear' ? 18 : 9;
    const web = through || hung === 'rear' ? [4, 14] : [-half + 4, -half + 12];
    hubSpin.add(kit.mesh(merge([...inners, band(hubR - 6, hubR, -half + 4, half - 4), band(shaftR - 0.5, hubR - 4, web[0]!, web[1]!)]), kit.darkSteel, part));

    // What brings the drive in from the gearbox's case, and what takes it on. The drum's walls are steel of their own, so
    // that what they carry holds together where the drum itself is not drawn (the mechanism view).
    const wall = (from: number, bore: number): THREE.BufferGeometry => band(bore, drumR - 10, from, from + 4, 40);
    const frontWall = wall(-half - 7, front);
    if (through) {
      own.add(kit.mesh(zCylinder(16 * MM, (6 - IN) * MM, 24, 0, 0, ((6 + IN) / 2) * MM), kit.steel, part));
      drumSpin.add(kit.mesh(merge([frontWall, band(20, 28, -78, -half - 6)]), kit.steel, part));
    } else {
      const steel = [frontWall, band(22, 28, IN, -half - 6)];
      // The drum is the way back: its rear wall turns the propshaft.
      if (hung === 'front') steel.push(wall(half + 3, 0), zCylinder(18 * MM, 26 * MM, 24, 0, 0, (half + 16) * MM));
      own.add(kit.mesh(merge(steel), kit.steel, part));
    }

    const a = -CENTRE_AHEAD_MM;
    kit.shell(this.group, lathe([[0, a], [HOUSING_R - 8, a], [HOUSING_R, a + 14], [HOUSING_R, half + 26], [62, HOUSING_BACK], [0, HOUSING_BACK]], 40), body === 'viscous' ? 'viscous-housing' : 'gearbox-coupling-housing', 260);
    this.hold = (share) => kit.glow(plate, share);
  }

  turn({ front, rear }: CentreTurn): void {
    this.own.rotation.z = wrap(this.hungAxle === 'rear' ? front : rear);
    this.hung.rotation.z = wrap(this.hungAxle === 'rear' ? rear : front);
  }

  state(_closed: boolean, hold: number): void {
    this.hold(hold);
  }
}
