// What the scene of the self-servo effect puts on the stage: one drum brake of any layout (drum-brake.ts) or the disc
// brake that it is set against (corner-brake.ts), the way the wheel turns as an arrow round its rim, and the slope a
// parked car stands on as a tilt of the whole brake. The disc gets arrows of the drum's kind and to the drum's scale:
// the push on each pad and the disc's drag on it, white, for it neither helps nor hinders the pad.
//
// Scene units (1 = 100 mm) in the frame of the site's wheels: +X outwards along the axis, +Y up, +Z forwards.

import * as THREE from 'three';
import type { DiscBrake } from '../../brakes/spec.ts';
import { Celsius, type N, type Pa, type Rad } from '../../brakes/units.ts';
import { arrowHeadGeometry, Arrows, arrowShaftGeometry, inert, outOfFrame, overlayMaterial } from '../arrows.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { DAMAGE, OVERLAY_WHITE, SHOE_FORCE } from '../palette.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { CornerBrakeModel, type BrakeFrame } from './corner-brake.ts';
import { DrumBrakeModel, type DrumFrame } from './drum-brake.ts';
import type { DrumSetup } from './drum-layout.ts';

export interface ServoFrame {
  /** Angle of the wheel, rad, growing as the car goes forwards, and which way it turns or would. */
  angle: number;
  forward: boolean;
  /** 0 the shoes or pads off, 1 against the drum or the disc. */
  travel: number;
  /** On the end of each shoe, and the same on each pad. */
  forceN: N;
  by: 'cylinder' | 'cable';
  mu: number;
  /** The pressure behind the disc's pistons that gives that force. */
  discPa: Pa;
  /** Which of the two shoes hold themselves; the forces then have no size to draw. */
  locked: readonly [boolean, boolean];
  /** The slope, rad, the nose up positive. */
  tilt: number;
}

/**
 * The arrow of the way: its arc from the top backwards, where the page's title does not stand over it, rad; its radius
 * over the drum's or the disc's; its thickness and its head, scene units.
 */
const WAY = { from: -1.05, to: -0.15, radius: { drum: 1.36, disc: 1.14 }, width: 0.022, head: 0.085 } as const;
/** How brightly the harder working shoe is lit, from a leading shoe's drag at full size on; a shoe that holds itself glows. */
const MARK = { most: 0.55, held: 1.1 } as const;
const COLD = Celsius(20);
const STILL: BrakeFrame['temperatures'] = { surface: COLD, bulk: COLD, hub: COLD, pad: COLD, fluid: COLD };

type Side = -1 | 1;
const SIDES: readonly Side[] = [-1, 1];

export class ServoModel implements SceneModel<ServoFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary;
  readonly drum: DrumBrakeModel | null;
  readonly disc: CornerBrakeModel | null;
  private readonly way = new THREE.Group();
  /** Forwards and backwards. */
  private readonly heads: readonly [THREE.Mesh, THREE.Mesh];
  private readonly wayGeometries: readonly THREE.BufferGeometry[];
  private readonly discArrows: Arrows | null = null;
  private readonly discPart: DiscBrake;
  /** Scene units a newton, the drum's. */
  private readonly forceScale: number;
  /** The length of a leading shoe's drag at the force the arrows are sized by. */
  private readonly fullDrag: number;
  private readonly material = overlayMaterial(OVERLAY_WHITE);
  private readonly drumFrame: DrumFrame;
  private readonly discFrame: BrakeFrame = { spin: 0 as Rad, pressure: 0 as Pa, temperatures: STILL };
  private overlays = true;
  private explode = 0;

  /** `setup` is the drum's, with the layout to show; with `kind` 'disc' it gives the arrows their scale alone. */
  constructor(kind: 'drum' | 'disc', setup: DrumSetup, disc: DiscBrake, phone: boolean) {
    this.discPart = disc;
    this.drumFrame = { angle: 0, forward: true, travel: 0, forceN: 0 as N, by: 'cylinder', mu: 0 };
    const drum = new DrumBrakeModel(setup);
    this.forceScale = drum.forceScale;
    this.fullDrag = drum.layout.referenceFriction() * drum.forceScale;
    if (kind === 'drum') {
      this.drum = drum;
      this.disc = null;
      this.parts = drum.parts;
      this.group.add(drum.group);
    } else {
      drum.dispose();
      this.drum = null;
      const corner = new CornerBrakeModel({ brake: disc, tyre: null, detail: phone ? 'low' : 'high' });
      this.disc = corner;
      this.parts = corner.parts;
      const colors = [SHOE_FORCE.push, SHOE_FORCE.push, SHOE_FORCE.dragPlain, SHOE_FORCE.dragPlain];
      this.discArrows = new Arrows(arrowShaftGeometry(), arrowHeadGeometry(), this.material, colors, [0.024, 0.024, 0.028, 0.028]);
      this.group.add(corner.group, this.discArrows.shafts, this.discArrows.heads);
    }

    // Along the arc from behind towards the top, the way a wheel turns as the car goes forwards; a head at each end.
    const r = 10 * (kind === 'drum' ? setup.shoes.radiusM * WAY.radius.drum : (disc.outerM / 2) * WAY.radius.disc);
    const at = (a: number): THREE.Vector3 => new THREE.Vector3(0, r * Math.cos(a), r * Math.sin(a));
    const points = Array.from({ length: 25 }, (_, i) => at(WAY.from + ((WAY.to - WAY.from) * i) / 24));
    const line = inert(new THREE.Mesh(outOfFrame(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, WAY.width, 8, false)), this.material));
    const cone = outOfFrame(new THREE.ConeGeometry(WAY.head, WAY.head * 2.6, 20).translate(0, WAY.head * 1.3, 0));
    const head = (a: number, way: Side): THREE.Mesh => {
      const mesh = inert(new THREE.Mesh(cone, this.material));
      mesh.position.copy(at(a));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -way * Math.sin(a), way * Math.cos(a)));
      return mesh;
    };
    this.heads = [head(WAY.to, 1), head(WAY.from, -1)];
    this.way.add(line, ...this.heads);
    this.wayGeometries = [line.geometry, cone];
    this.group.add(this.way);
  }

  /** Whether an arrow is drawn shorter than its force asks (drum-brake.ts, LONGEST). */
  get capped(): boolean {
    const { drum } = this;
    return drum !== null && (drum.drags.some((d) => d.capped) || drum.pressures.some((p) => p.capped));
  }

  update(frame: ServoFrame): void {
    const { drum, disc } = this;
    this.group.rotation.x = -frame.tilt;
    // The arrow of the way stays where the page leaves room for it, however the brake leans.
    this.way.rotation.x = frame.tilt;
    const held = frame.locked[0] || frame.locked[1];
    // A wheel that its own shoe holds goes no way at all.
    this.way.visible = this.overlays && this.explode === 0 && !held;
    this.heads[0].visible = frame.forward;
    this.heads[1].visible = !frame.forward;
    if (drum) {
      const f = this.drumFrame;
      f.angle = frame.angle;
      f.forward = frame.forward;
      f.travel = frame.travel;
      // A shoe that holds itself has no force to draw: its lining is lit instead.
      f.forceN = held ? (0 as N) : frame.forceN;
      f.by = frame.by;
      f.mu = frame.mu;
      drum.update(f);
      this.mark(frame);
    }
    if (disc) {
      this.discFrame.spin = frame.angle as Rad;
      this.discFrame.pressure = frame.discPa;
      disc.update(this.discFrame);
      this.drawDisc(frame);
    }
  }

  /**
   * Each shoe in the colour of what the drum does to it, the harder working one the brighter and the other by its share
   * of it: both shoes of a duo-servo are pulled on, and one of them does three times the work.
   */
  private mark(frame: ServoFrame): void {
    const drum = this.drum!;
    const shown = this.overlays && frame.travel >= 1 && !frame.locked[0] && !frame.locked[1];
    const most = Math.max(drum.drags[0].forceN, drum.drags[1].forceN);
    const level = shown && most > 0 ? MARK.most * Math.min(1, (most * this.forceScale) / this.fullDrag) : 0;
    for (const shoe of [0, 1] as const) {
      if (frame.locked[shoe]) {
        drum.setShoeMark(shoe, DAMAGE, MARK.held);
        continue;
      }
      drum.setShoeMark(shoe, drum.layout.drawnIn(shoe, frame.forward) ? SHOE_FORCE.dragOn : SHOE_FORCE.dragOff, level > 0 ? (level * drum.drags[shoe].forceN) / most : 0);
    }
  }

  private drawDisc(frame: ServoFrame): void {
    const arrows = this.discArrows!;
    const shown = this.overlays && this.explode === 0 && frame.travel >= 1 && frame.forceN > 0;
    arrows.shafts.visible = arrows.heads.visible = shown;
    if (!shown) return;
    const { layout } = this.disc!;
    const z = -this.discPart.effectiveRadiusM * 10;
    const middle = (layout.ringIn + layout.ringOut) / 2;
    const half = (layout.ringOut - layout.ringIn) / 2;
    const push = frame.forceN * this.forceScale;
    // Behind the axle a disc turning forwards runs upwards, and takes the pads with it.
    const drag = frame.mu * push * (frame.forward ? 1 : -1);
    SIDES.forEach((side, i) => {
      const face = middle + side * half;
      arrows.set(i, face + side * push, 0, z, -side * push, 0, 0);
      arrows.set(2 + i, face + side * 0.05, -drag / 2, z, 0, drag, 0);
    });
    arrows.commit();
  }

  setView(view: ViewMode): void {
    this.drum?.setView(view);
    this.disc?.setView(view);
  }

  setExplode(amount: number): void {
    this.explode = amount;
    this.drum?.setExplode(amount);
    this.disc?.setExplode(amount);
  }

  setOverlays(on: boolean): void {
    this.overlays = on;
    this.drum?.setArrows(on);
  }

  setFailure(part: string | null): void {
    this.drum?.setFailure(part);
    this.disc?.setFailure(part);
  }

  dispose(): void {
    this.drum?.dispose();
    this.disc?.dispose();
    this.discArrows?.shafts.geometry.dispose();
    this.discArrows?.heads.geometry.dispose();
    this.discArrows?.dispose();
    for (const geometry of this.wayGeometries) geometry.dispose();
    this.material.dispose();
  }
}
