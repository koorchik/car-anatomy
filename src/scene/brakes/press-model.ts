// The picture of the scene 'Pedal' (stage B5a): the car's hydraulics (hydraulics.ts) with its four brakes at the ends of
// the lines, brought together so that a foot and what it does are in one view. Everything stands cut open; the brakes
// near the camera are cut too, the far ones whole. Over it the foot's force at the pedal and the force each wheel gives
// the road, each to its own scale, for one is a hundred times the other: the scene's legend says both.
//
// The model works out nothing: update() takes the state of PedalChain (src/brakes/press.ts). `spots` are where the
// page's labels stand; the foot's moves with the pedal. Nothing is allocated in a frame.

import * as THREE from 'three';
import type { HydraulicFaults } from '../../brakes/hydraulics.ts';
import type { PedalState } from '../../brakes/press.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import type { N, Pa, S } from '../../brakes/units.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import { arrowHeadGeometry, Arrows, arrowShaftGeometry, overlayMaterial } from '../arrows.ts';
import { MM } from '../geometry.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { DRIVE_OVERLAY, FOOT_FORCE } from '../palette.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { CornerBrakeModel, discCorner } from './corner-brake.ts';
import { DrumBrakeModel } from './drum-brake.ts';
import { drumSetup, pressAt } from './drum-layout.ts';
import { HydraulicsModel, type HydraulicsFrame } from './hydraulics.ts';
import { pressPlacement } from './hydraulics-layout.ts';
import { M_TO_SCENE } from './layout.ts';

/** Scene units for a newton of the foot and of the road: 100 N = 40 mm, 1 kN = 30 mm (the legend, press-legend.ts). */
export const FOOT_SCALE = 0.4 / 100;
export const ROAD_SCALE = 0.3 / 1000;
/** Radii of the arrows' shafts. */
const WIDTH = { foot: 7 * MM, road: 6 * MM } as const;
/** The floor the road's arrows lie on, under every brake: a tyre's radius would push the four apart [illustration]. */
const ROAD_Y = 0.04;
/** What brings a shoe to its drum, Pa, and the share of pressAt()'s press that is that travel. */
const SHOES_MEET_PA = 3e5;
const SHOES_MEET = 0.25;
/** A drum's drawn drag follows its lining; the arrows that show it are off here, so only the travel is seen. */
const DRUM_MU = 0.35;
/** Beyond this the arrows and labels no longer stand where the parts are. */
const APART_HIDES = 0.01;

/** The wheels on the camera's side, the right ones: the lines that break are theirs too. */
export const NEAR = { front: 1, rear: 3 } as const;
const FAR = { front: 0, rear: 2 } as const;
/** What the camera can come close to. */
export type PressPlace = 'pedal' | 'brake';
/** Where the page's labels stand. */
export type PressSpot = 'foot' | 'rod' | 'booster' | 'master' | 'lineBooster' | 'pump' | 'front' | 'rear';

export interface PressFrame {
  state: Readonly<PedalState>;
  footN: N;
  faults: Readonly<HydraulicFaults>;
  time: S;
}

interface SeatedBrake {
  readonly model: CornerBrakeModel | DrumBrakeModel;
  draw(pressure: number): void;
}

function brakeOf(spec: BrakeSpec, wheel: number): SeatedBrake {
  const axle = wheel < RL ? 'front' : 'rear';
  const disc = discCorner(spec, axle);
  if (disc) {
    const model = new CornerBrakeModel({ ...disc, tyre: null, detail: 'low' });
    return { model, draw: (p) => model.setPressures(p as Pa) };
  }
  const model = new DrumBrakeModel(drumSetup(spec, axle)!);
  model.setArrows(false);
  const { fullForceN } = model.layout.setup;
  let drawn = -1;
  return {
    model,
    draw: (p) => {
      // Once the shoes touch the drum, more pressure moves nothing.
      const press = Math.min(1, p / SHOES_MEET_PA) * SHOES_MEET;
      if (press === drawn) return;
      drawn = press;
      model.update({ angle: 0, forward: true, by: 'cylinder', mu: DRUM_MU, ...pressAt(press, fullForceN) });
    },
  };
}

export class PressModel implements SceneModel<PressFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary;
  readonly hydraulics: HydraulicsModel;
  /** In the group's frame; a spot the car's system has nothing at is not there. */
  readonly spots: Partial<Record<PressSpot, THREE.Vector3>> = {};
  private readonly brakes: readonly SeatedBrake[];
  private readonly arrowLook = overlayMaterial('#ffffff');
  private readonly shaft = arrowShaftGeometry();
  private readonly head = arrowHeadGeometry();
  /** The foot's and the road's of the wheels near the camera, over everything; the far wheels' stand behind what hides them. */
  private readonly near: Arrows;
  private readonly far: Arrows;
  private readonly farLook = overlayMaterial('#ffffff');
  private readonly seats: readonly THREE.Vector3[];
  private readonly frame: HydraulicsFrame;
  private overlaysOn = true;
  private apart = 0;
  /** What stands on the picture: a system nothing moves in is not drawn anew. */
  private readonly drawn = new Float64Array(11).fill(NaN);

  constructor(spec: BrakeSpec) {
    this.hydraulics = new HydraulicsModel({ spec, placement: pressPlacement(spec) });
    this.hydraulics.setCut(true);
    this.group.add(this.hydraulics.group);
    this.brakes = Array.from({ length: WHEELS }, (_, w) => {
      const brake = brakeOf(spec, w);
      this.hydraulics.seat(brake.model.group, w);
      if (w === NEAR.front || w === NEAR.rear) brake.model.setCut(true);
      this.group.add(brake.model.group);
      return brake;
    });
    // The first kind of brake a part belongs to speaks for it: a disc and a drum share no key.
    this.parts = { ...this.brakes[0]!.model.parts, ...this.brakes[RL]!.model.parts, ...this.hydraulics.parts };

    const { placement, pedal, servo, electric, lineServo, simulator, block, master } = this.hydraulics.layout;
    this.seats = placement.wheels.map((w) => w.origin.clone());
    const { unit } = placement;
    const depth = servo ? servo.depth : electric ? electric.depth : 0;
    const wide = servo ? servo.radius : electric ? electric.radius : 0;
    this.spots.foot = new THREE.Vector3();
    this.spots.rod = unit.clone().add(new THREE.Vector3(0, 0, pedal.pivot[1]));
    if (depth > 0) this.spots.booster = unit.clone().add(new THREE.Vector3(0, -wide, depth / 2));
    this.spots.master = unit.clone().add(new THREE.Vector3(0, 0, master.end));
    if (lineServo) this.spots.lineBooster = lineServo.from.clone().add(new THREE.Vector3(0, 0, lineServo.shell.depth));
    if (simulator && block) this.spots.pump = block.at.clone();
    this.spots.front = this.seats[NEAR.front]!.clone().setY(ROAD_Y);
    this.spots.rear = this.seats[NEAR.rear]!.clone().setY(ROAD_Y);

    const { along } = DRIVE_OVERLAY;
    this.farLook.depthTest = true;
    this.near = new Arrows(this.shaft, this.head, this.arrowLook, [FOOT_FORCE, along, along], [WIDTH.foot, WIDTH.road, WIDTH.road]);
    this.far = new Arrows(this.shaft, this.head, this.farLook, [along, along], [WIDTH.road, WIDTH.road]);
    this.group.add(this.near.shafts, this.near.heads, this.far.shafts, this.far.heads);
    this.frame = { state: null as never, faults: null as never, wheelPa: null, valves: null, vapourM3: null, time: 0 as S };
    this.placeFoot(0);
  }

  /** The middle of the pedal's pad when the pushrod has gone in by `travel`. */
  private placeFoot(travel: number): void {
    const { pedal, placement } = this.hydraulics.layout;
    const lean = Math.asin(Math.min(1, Math.max(-1, Math.sin(pedal.rest) - travel / pedal.lever)));
    this.spots.foot!.copy(placement.unit);
    this.spots.foot!.y += pedal.pivot[0] - pedal.arm * Math.cos(lean);
    this.spots.foot!.z += pedal.pivot[1] - pedal.arm * Math.sin(lean) - 0.3;
  }

  /** Notes a number of the frame, and says whether the picture has another one there. */
  private note(i: number, value: number): boolean {
    if (this.drawn[i] === value) return false;
    this.drawn[i] = value;
    return true;
  }

  /** Notes the frame, and says whether it shows anything the picture does not. */
  private moved({ state, footN, faults }: PressFrame): boolean {
    const { stroke, pressure } = state.line;
    let changed = this.note(0, footN);
    changed = this.note(1, faults.boosterFailed ? 1 : 0) || changed;
    changed = this.note(2, (faults.broken[0] ? 1 : 0) + (faults.broken[1] ? 2 : 0)) || changed;
    changed = this.note(3, stroke[0]!) || changed;
    changed = this.note(4, stroke[1]!) || changed;
    changed = this.note(5, faults.airM3[0]) || changed;
    changed = this.note(6, faults.airM3[1]) || changed;
    for (let w = 0; w < WHEELS; w++) changed = this.note(7 + w, pressure[w]!) || changed;
    return changed;
  }

  update(frame: PressFrame): void {
    const { state, footN, faults, time } = frame;
    const f = this.frame;
    f.state = state.line;
    f.faults = faults;
    f.time = time;
    if (!this.moved(frame)) {
      if (faults.broken[0] || faults.broken[1]) this.hydraulics.drip(f);
      return;
    }
    this.hydraulics.update(f);
    const { pressure, stroke } = state.line;
    for (let w = 0; w < WHEELS; w++) this.brakes[w]!.draw(pressure[w]!);
    const most = this.hydraulics.layout.master.stroke;
    this.placeFoot(Math.min(most, stroke[0]! * M_TO_SCENE) + Math.min(most, stroke[1]! * M_TO_SCENE));
    if (!this.showsForces) return;
    const { foot } = this.spots;
    const long = footN * FOOT_SCALE;
    this.near.set(0, foot!.x, foot!.y, foot!.z - long, 0, 0, long);
    this.push(this.near, 1, NEAR.front, state);
    this.push(this.near, 2, NEAR.rear, state);
    this.push(this.far, 0, FAR.front, state);
    this.push(this.far, 1, FAR.rear, state);
    this.near.commit();
    this.far.commit();
  }

  /** Arrow i of a set: what the road gives a wheel, backwards. */
  private push(arrows: Arrows, i: number, wheel: number, state: Readonly<PedalState>): void {
    const at = this.seats[wheel]!;
    arrows.set(i, at.x, ROAD_Y, at.z, 0, 0, -state.roadN[wheel]! * ROAD_SCALE);
  }

  /** What the camera comes close to: the pedal with its servo and master cylinder, or the front brake on this side. */
  boxOf(place: PressPlace): THREE.Box3 {
    if (place === 'brake') return new THREE.Box3().setFromObject(this.brakes[NEAR.front]!.model.group);
    const { placement, pedal, master } = this.hydraulics.layout;
    const { x, y, z } = placement.unit;
    return new THREE.Box3(new THREE.Vector3(x - 1, y + pedal.pivot[0] - pedal.arm, z + pedal.pivot[1] - 0.6), new THREE.Vector3(x + 1, y + 1, z + master.end));
  }

  /** Whether the forces are drawn now, for the labels that stand with them. */
  get showsForces(): boolean {
    return this.near.shafts.visible;
  }

  setOverlays(on: boolean): void {
    this.overlaysOn = on;
    this.drawn.fill(NaN);
    const shown = on && this.apart <= APART_HIDES;
    for (const mesh of [this.near.shafts, this.near.heads, this.far.shafts, this.far.heads]) mesh.visible = shown;
  }

  setView(view: ViewMode): void {
    this.hydraulics.setView(view);
    for (const { model } of this.brakes) model.setView(view);
  }

  setExplode(amount: number): void {
    this.apart = amount;
    this.hydraulics.setExplode(amount);
    for (const { model } of this.brakes) model.setExplode(amount);
    this.setOverlays(this.overlaysOn);
  }

  setFailure(part: string | null): void {
    this.hydraulics.setFailure(part);
    for (const { model } of this.brakes) model.setFailure(part);
  }

  dispose(): void {
    for (const { model } of this.brakes) {
      model.group.removeFromParent();
      model.dispose();
    }
    this.hydraulics.group.removeFromParent();
    this.hydraulics.dispose();
    for (const arrows of [this.near, this.far]) {
      arrows.shafts.removeFromParent();
      arrows.heads.removeFromParent();
      arrows.dispose();
    }
    this.shaft.dispose();
    this.head.dispose();
    this.arrowLook.dispose();
    this.farLook.dispose();
  }
}
