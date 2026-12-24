// The push of the burning gas on one piston, an arrow from its crown down the bore: what the first two steps of «How a
// car works» speak of. It rides in the cylinder's own frame, is drawn over the metal like every force of the site
// (arrows.ts), and its length is the caller's share of the most the gas ever pushes with.

import { pistonPin, type Cylinder, type Engine } from '../../engine/kinematics.ts';
import type { CrankDegrees } from '../../shared/units.ts';
import { arrowHeadGeometry, arrowShaftGeometry, Arrows, overlayMaterial } from '../arrows.ts';
import { MM } from '../geometry.ts';
import { ARROW_RIM, GAS_PUSH, OVERLAY_WHITE } from '../palette.ts';
import type { CylinderAnchor } from '../systems/anchors.ts';

/** The longest arrow and its shaft, of the bore. */
const LONGEST = 1.15;
const WIDTH = 0.055;
/** The dark rim round it, of the bore: the piston it stands on is as light as the arrow when it is lit. */
const RIM = 0.016;
/** Shorter than this, of the bore, there is no arrow: its rim alone would lie on the crown as a dark stub. */
const SHORTEST = 0.02;
/** The crown over the pin, of the stroke, as piston-engine.ts draws it. */
const CROWN = 0.42;

/** Height of the piston's crown over the crank's axis at a crank angle, scene units, in the cylinder's own frame. */
export const crownHeight = (engine: Engine, cylinder: Cylinder, theta: number): number => (pistonPin(engine, cylinder, theta as CrankDegrees) + engine.spec.stroke * CROWN) * MM;

export class PushArrow {
  private readonly shaft = arrowShaftGeometry();
  private readonly head = arrowHeadGeometry();
  private readonly material = overlayMaterial(OVERLAY_WHITE);
  private readonly arrows: Arrows;
  private readonly engine: Engine;
  private readonly cylinder: Cylinder;
  private readonly bore: number;

  constructor(engine: Engine, cylinder: Cylinder, anchor: CylinderAnchor) {
    this.engine = engine;
    this.cylinder = cylinder;
    this.bore = engine.spec.bore * MM;
    this.arrows = new Arrows(this.shaft, this.head, this.material, [ARROW_RIM, GAS_PUSH], [this.bore * (WIDTH + RIM), this.bore * WIDTH]);
    anchor.frame.add(this.arrows.shafts, this.arrows.heads);
    this.show(false);
  }

  /** Its two draws. */
  get draws(): number {
    return this.arrows.shafts.visible ? 2 : 0;
  }

  show(on: boolean): void {
    this.arrows.shafts.visible = this.arrows.heads.visible = on;
  }

  /** `share` of the longest arrow, at the crank angle drawn. */
  update(theta: number, share: number): void {
    const crown = crownHeight(this.engine, this.cylinder, theta);
    const length = share * LONGEST * this.bore;
    const rim = RIM * this.bore;
    if (length < SHORTEST * this.bore) {
      this.arrows.hide(0);
      this.arrows.hide(1);
    } else {
      this.arrows.set(0, 0, crown + rim, 0, 0, -length - 3 * rim, 0);
      this.arrows.set(1, 0, crown, 0, 0, -length, 0);
    }
    this.arrows.commit();
  }

  dispose(): void {
    for (const mesh of [this.arrows.shafts, this.arrows.heads]) mesh.removeFromParent();
    this.arrows.dispose();
    this.shaft.dispose();
    this.head.dispose();
    this.material.dispose();
  }
}
