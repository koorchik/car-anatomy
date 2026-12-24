// The scene 'Heat' on the stage: one brake of the car close up, or two beside each other, the remembered one and the one
// set now. Each is the model of its own kind (corner-brake.ts, drum-brake.ts), painted by its temperatures, with what
// moves round it over it (heat-flows.ts). It draws moments of a record of the heat runs and works nothing out.
//
// The two stand across the view the scene opens with, so that neither is nearer to the eye: a bigger disc looks bigger.

import * as THREE from 'three';
import type { HeatMoment } from '../../brakes/runs/heat-record.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { clampArea } from '../../brakes/friction.ts';
import { EVEN_DISC, type DiscShape } from '../../brakes/pedal-pulse.ts';
import type { Celsius, N, Pa, Rad } from '../../brakes/units.ts';
import { RL } from '../../vehicle/wheel-bus.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { OVERLAY_WHITE } from '../palette.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { CornerBrakeModel, discCorner, type BrakeFrame } from './corner-brake.ts';
import { DrumBrakeModel, type DrumFrame } from './drum-brake.ts';
import { drumSetup } from './drum-layout.ts';
import { discPlaces, drumPlaces, HeatFlows } from './heat-flows.ts';
import type { HeatWays } from './heat-legend.ts';
import { newBrakeLook, RING_NODES, type HeatMode } from './heat-material.ts';
import { TOUCH_PA } from './layout.ts';

export type BrakeAxle = 'front' | 'rear';

/** Direction of the camera at first: over the calliper's side of the wheel, into the section. */
export const HEAT_HOME = [0.92, 0.32, -0.26] as const;
/** From behind, along the disc: what wobbles sideways, and the pads that go with it, are seen only from here. */
export const HEAT_EDGE = [0.18, 0.3, -1] as const;
/** Along the screen from left to right in that view. */
const ACROSS = new THREE.Vector3(HEAT_HOME[2], 0, -HEAT_HOME[0]).normalize();
/** Air between two brakes, scene units: room for the arrows of both. */
const BETWEEN = 1.6;
/** Of the words under them, scene units. */
const NAME_HEIGHT = 0.34;

/** The nodes of the drawing between the recorded depths, 0, 1/3, 2/3 and 1 of the cheek. */
export function nodesOf(m: HeatMoment, wheel: number, out: Float32Array): Float32Array {
  out[0] = m.surface[wheel]!;
  out[1] = m.third[wheel]!;
  out[2] = m.twoThirds[wheel]!;
  out[3] = m.inside[wheel]!;
  return out;
}

/** A brake of either kind, as the scene moves it. */
interface Unit {
  readonly group: THREE.Group;
  readonly model: CornerBrakeModel | DrumBrakeModel;
  readonly flows: HeatFlows;
  readonly parts: PartDictionary;
  /** How far it reaches from its axis across the view. */
  readonly reach: number;
  update(m: HeatMoment, wheel: number, spin: number): void;
  setMode(mode: HeatMode): void;
  setShape(shape: DiscShape): void;
}

function discUnit(spec: BrakeSpec, axle: BrakeAxle, detail: 'high' | 'low'): Unit {
  const corner = discCorner(spec, axle)!;
  const model = new CornerBrakeModel({ ...corner, tyre: null, detail });
  const { layout } = model;
  const flows = new HeatFlows(discPlaces(layout, corner.brake.vanes > 0, corner.brake.calliper.kind === 'floating'), detail, (y, z) => model.cutsAt(y, z));
  const nodes = new Float32Array(4);
  const frame: BrakeFrame = {
    spin: 0 as Rad,
    pressure: 0 as Pa,
    temperatures: { surface: 20 as Celsius, bulk: 20 as Celsius, hub: 20 as Celsius, pad: 20 as Celsius, fluid: 20 as Celsius, nodes, hottest: 20 as Celsius },
  };
  const t = frame.temperatures;
  return {
    group: new THREE.Group().add(model.group, flows.group),
    model,
    flows,
    parts: model.parts,
    reach: layout.bodyR[1],
    update(m, wheel, spin) {
      frame.spin = spin as Rad;
      frame.pressure = m.pressure[wheel]! as Pa;
      nodesOf(m, wheel, nodes);
      t.surface = m.surface[wheel]! as Celsius;
      t.bulk = m.bulk[wheel]! as Celsius;
      t.hub = m.hub[wheel]! as Celsius;
      t.pad = m.pad[wheel]! as Celsius;
      t.fluid = m.fluid[wheel]! as Celsius;
      t.hottest = m.hottest[wheel]! as Celsius;
      model.update(frame);
    },
    setMode: (mode) => model.setHeatMode(mode),
    setShape: (shape) => model.setShape(shape),
  };
}

function drumUnit(spec: BrakeSpec, axle: BrakeAxle, detail: 'high' | 'low'): Unit {
  const brake = spec[axle];
  if (brake.kind !== 'drum') throw new Error('not a drum');
  const model = new DrumBrakeModel(drumSetup(spec, axle)!);
  const look = newBrakeLook();
  model.setHeat(look);
  model.setArrows(false);
  const flows = new HeatFlows(drumPlaces(model), detail);
  const nodes = new Float32Array(4);
  const area = clampArea({ kind: 'floating', pistonsM: [brake.cylinderM] });
  const frame: DrumFrame = { angle: 0, forward: true, travel: 0, forceN: 0 as N, by: 'cylinder', mu: 0.3 };
  return {
    group: new THREE.Group().add(model.group, flows.group),
    model,
    flows,
    parts: model.parts,
    reach: 10 * brake.radiusM + 0.3,
    update(m, wheel, spin) {
      const pressure = m.pressure[wheel]!;
      frame.angle = spin;
      frame.travel = Math.min(1, Math.max(0, pressure / TOUCH_PA));
      frame.forceN = (pressure * area) as N;
      frame.mu = m.mu[wheel]!;
      model.update(frame);
      nodesOf(m, wheel, nodes);
      const last = RING_NODES - 1;
      for (let i = 0; i <= last; i++) {
        const at = (3 * i) / last;
        const k = Math.min(2, Math.floor(at));
        look.uNodes.value[i] = nodes[k]! + (nodes[k + 1]! - nodes[k]!) * (at - k);
      }
      look.uBulk.value = m.bulk[wheel]!;
      look.uHub.value = m.hub[wheel]!;
      look.uPad.value = m.pad[wheel]!;
      look.uFluid.value = m.fluid[wheel]!;
    },
    setMode: (mode) => (look.uScale.value = mode === 'scale' ? 1 : 0),
    // A drum has no faces for a pad to print on.
    setShape: () => undefined,
  };
}

export interface HeatModelFrame {
  /** Of the wheel, rad, and how far it turned on the screen since the last frame. */
  spin: number;
  turned: number;
  /** The screen's own time, s. */
  dt: number;
  /** A moment for each brake, in the order they were given. */
  moments: readonly HeatMoment[];
}

export interface HeatModelOptions {
  /** One, or two to compare: they stand from left to right. */
  specs: readonly BrakeSpec[];
  axle: BrakeAxle;
  detail: 'high' | 'low';
  /** A word under each, when there are two to tell apart. */
  names?: readonly string[];
}

/** A word under a brake, facing the camera and as big as it is wherever that stands. */
function nameSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  const font = '600 44px Fira Sans, sans-serif';
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 32;
  canvas.height = 64;
  c.font = font;
  c.textBaseline = 'middle';
  c.fillStyle = OVERLAY_WHITE;
  c.fillText(text, 16, 33);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
  sprite.scale.set((canvas.width / canvas.height) * NAME_HEIGHT, NAME_HEIGHT, 1);
  sprite.raycast = () => undefined;
  return sprite;
}

export class HeatModel implements SceneModel<HeatModelFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary;
  readonly units: readonly Unit[];
  private readonly names: THREE.Sprite[] = [];
  private readonly wheel: number;
  private readonly ways: HeatWays = { vanes: 0, air: 0, light: 0, hub: 0, pads: 0, fluid: 0 };

  constructor({ specs, axle, detail, names }: HeatModelOptions) {
    this.wheel = axle === 'front' ? 0 : RL;
    this.units = specs.map((spec) => (spec[axle].kind === 'drum' ? drumUnit : discUnit)(spec, axle, detail));
    // Two of a kind have one set of cards, and a kind has no part of the other's.
    this.parts = Object.assign({}, ...this.units.map((u) => u.parts)) as PartDictionary;
    let at = 0;
    for (const [i, unit] of this.units.entries()) {
      if (i > 0) at += this.units[i - 1]!.reach + unit.reach + BETWEEN;
      unit.group.position.copy(ACROSS).multiplyScalar(at);
      this.group.add(unit.group);
    }
    for (const [i, unit] of this.units.entries()) {
      unit.group.position.addScaledVector(ACROSS, -at / 2);
      if (!names) continue;
      const name = nameSprite(names[i]!);
      name.position.set(0, -unit.reach - 0.25, 0);
      unit.group.add(name);
      this.names.push(name);
    }
  }

  update({ spin, turned, dt, moments }: HeatModelFrame): void {
    const { wheel, ways } = this;
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i]!;
      const m = moments[i]!;
      unit.update(m, wheel, spin);
      ways.vanes = m.toVanes[wheel]!;
      ways.air = m.toAir[wheel]!;
      ways.light = m.toLight[wheel]!;
      ways.hub = m.toHub[wheel]!;
      ways.pads = m.toPads[wheel]!;
      ways.fluid = m.toFluid[wheel]!;
      unit.flows.update(ways, m.bulk[wheel]!, m.vapour[wheel]!, turned, dt);
    }
  }

  setHeatMode(mode: HeatMode): void {
    for (const unit of this.units) unit.setMode(mode);
  }

  /** How uneven each disc is, in the order they were given. */
  setShapes(shapes: readonly DiscShape[]): void {
    for (const [i, unit] of this.units.entries()) unit.setShape(shapes[i] ?? EVEN_DISC);
  }

  /** How much of the print on the last disc lies under its pads with the wheel at `spin`, 0 to 1. */
  printUnder(spin: number): number {
    const { model } = this.units.at(-1)!;
    return model instanceof CornerBrakeModel ? model.printUnder(spin) : 0;
  }

  setCut(on: boolean): void {
    for (const { model } of this.units) model.setCut(on);
  }

  /** The heat's arrows and the air. */
  setOverlays(on: boolean): void {
    for (const { flows } of this.units) flows.setShown(on);
  }

  setView(view: ViewMode): void {
    for (const { model } of this.units) model.setView(view);
  }

  setExplode(amount: number): void {
    for (const { model, flows } of this.units) {
      model.setExplode(amount);
      flows.setApart(amount > 0.02);
    }
  }

  setFailure(part: string | null): void {
    for (const { model } of this.units) model.setFailure(part);
  }

  dispose(): void {
    for (const { model, flows } of this.units) {
      model.dispose();
      flows.dispose();
    }
    for (const { material } of this.names) {
      material.map!.dispose();
      material.dispose();
    }
  }
}
