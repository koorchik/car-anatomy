// The front and the rear brake of one car side by side, each in its own wheel of glass and in its true size: discs by
// CornerBrakeModel, drums by DrumBrakeModel, on one floor, the front one on the side the car goes to. A SceneModel, so
// that a stage shows them as one. The frame is the corner's: +X outboard, +Y up, +Z the way the car goes; the floor is
// y = 0, scene units.
//
// What this adds of its own: a drum's wheel, which its model leaves out, and the colour of a hot drum, whose materials
// know no heat: the whole drum takes the light of its mean temperature.

import * as THREE from 'three';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { Pa, type Rad } from '../../brakes/units.ts';
import { outerDiameterM, type TyreSize } from '../../vehicle/tyre-size.ts';
import { MM } from '../geometry.ts';
import { glassMaterial } from '../materials.ts';
import { tag, type SceneModel, type ViewMode } from '../model-types.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { lathe, tyreProfile } from '../suspension/geometry.ts';
import { wheelGeometry } from '../suspension/wheel-geometry.ts';
import { CornerBrakeModel, discCorner, FULL_PRESSURE_PA, type BrakeTemperatures } from './corner-brake.ts';
import { DrumBrakeModel } from './drum-brake.ts';
import { axialOf } from './drum-geometry.ts';
import { drumSetup, pressAt } from './drum-layout.ts';
import { glowOf, scaleColour, type HeatMode } from './heat-material.ts';
import type { PartKey } from '../part-keys.ts';

/** Between the two tyres, scene units. */
const APART = 0.7;
/** How far a drum's wheel goes when the brake is taken apart, as a disc's does. */
const WHEEL_AWAY = 4.6;
const RIM_SHARE = 0.86;
const RIM_WELL = 0.16;

export interface PairCorner {
  spin: number;
  pressure: Pa;
  /** Friction of the linings of a drum. */
  mu: number;
  temperatures: BrakeTemperatures;
}

/** Front and rear. */
export type PairFrame = readonly [PairCorner, PairCorner];

interface Corner {
  readonly group: THREE.Group;
  /** Where its caption stands, in the pair's frame. */
  readonly caption: THREE.Vector3;
  readonly parts: PartDictionary;
  update(f: PairCorner): void;
  setView(view: ViewMode): void;
  setExplode(x: number): void;
  setCut(on: boolean): void;
  setHeatMode(mode: HeatMode): void;
  resetPaint(): void;
  setFailure(part: string | null): void;
  dispose(): void;
}

/** A drum brake in a wheel, glowing by its temperature. */
class DrumCorner implements Corner {
  readonly group: THREE.Group;
  readonly caption = new THREE.Vector3();
  readonly parts: PartDictionary;
  private readonly model: DrumBrakeModel;
  private readonly wheel = new THREE.Group();
  private readonly hot: Array<{ material: THREE.MeshStandardMaterial; colour: THREE.Color }> = [];
  private readonly tint = new THREE.Color();
  private mode: HeatMode = 'glow';
  private celsius = 20;

  constructor(spec: BrakeSpec, axle: 'front' | 'rear', tyre: TyreSize) {
    const setup = drumSetup(spec, axle)!;
    this.model = new DrumBrakeModel(setup);
    this.group = this.model.group;
    this.parts = this.model.parts;
    this.model.setArrows(false);
    const seen = new Set<THREE.Material>();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh.userData.part !== 'brk.drum' && mesh.userData.part !== 'brk.lining')) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (seen.has(material)) return;
      seen.add(material);
      this.hot.push({ material, colour: material.color.clone() });
    });
    const [freeR, rimR, width] = [(outerDiameterM(tyre) / 2) * 10, ((tyre.rimIn * 25.4) / 2) * MM, tyre.widthMm * MM];
    const face = axialOf(this.model.layout).outside;
    const shell = (geometry: THREE.BufferGeometry, material: THREE.Material, part: PartKey, order: number): void => {
      const mesh = tag(new THREE.Mesh(geometry, material), part);
      mesh.renderOrder = order;
      this.wheel.add(mesh);
    };
    shell(wheelGeometry(rimR, width * RIM_SHARE, face, RIM_WELL), glassMaterial('#d8e3e8', 0.035, 0.34), 'brk.rim', 3);
    shell(lathe(tyreProfile(freeR, rimR, width, width * RIM_SHARE - 0.04), 96).rotateZ(-Math.PI / 2), glassMaterial('#4a5056', 0.05, 0.42), 'brk.corner-tyre', 4);
    this.group.add(this.wheel);
  }

  update({ spin, pressure, mu, temperatures }: PairCorner): void {
    const { fullForceN } = this.model.layout.setup;
    const { travel, forceN } = pressAt(pressure / FULL_PRESSURE_PA, fullForceN);
    this.wheel.rotation.x = spin;
    this.model.update({ angle: spin, forward: true, travel, forceN, by: 'cylinder', mu });
    this.celsius = temperatures.bulk;
    this.glow();
  }

  private glow(): void {
    if (this.mode === 'glow') this.tint.setRGB(...glowOf(this.celsius), THREE.LinearSRGBColorSpace);
    else this.tint.set(scaleColour(this.celsius));
    for (const { material, colour } of this.hot) {
      material.emissive.copy(this.tint);
      // The false scale is a paint: nothing of the iron's own colour shows through it.
      if (this.mode === 'scale') material.color.setScalar(0.02);
      else material.color.copy(colour);
    }
  }

  setHeatMode(mode: HeatMode): void {
    this.mode = mode;
    this.glow();
  }

  setView(view: ViewMode): void {
    this.model.setView(view);
    this.wheel.visible = view !== 'mechanism';
  }

  setExplode(x: number): void {
    this.model.setExplode(x);
    this.wheel.position.x = x * WHEEL_AWAY;
  }

  setCut(on: boolean): void {
    this.model.setCut(on);
  }

  resetPaint(): void {}

  setFailure(part: string | null): void {
    this.model.setFailure(part);
  }

  dispose(): void {
    for (const mesh of this.wheel.children as THREE.Mesh[]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.wheel.removeFromParent();
    this.model.dispose();
  }
}

/** A disc brake as its own model has it. */
class DiscCorner implements Corner {
  readonly group: THREE.Group;
  readonly caption = new THREE.Vector3();
  readonly parts: PartDictionary;
  private readonly model: CornerBrakeModel;

  constructor(spec: BrakeSpec, axle: 'front' | 'rear', tyre: TyreSize, detail: 'high' | 'low') {
    this.model = new CornerBrakeModel({ ...discCorner(spec, axle)!, tyre, detail });
    this.group = this.model.group;
    this.parts = this.model.parts;
  }

  update({ spin, pressure, temperatures }: PairCorner): void {
    this.model.update({ spin: spin as Rad, pressure, temperatures });
  }

  setView = (view: ViewMode): void => this.model.setView(view);
  setExplode = (x: number): void => this.model.setExplode(x);
  setCut = (on: boolean): void => this.model.setCut(on);
  setHeatMode = (mode: HeatMode): void => this.model.setHeatMode(mode);
  resetPaint = (): void => this.model.resetPaint();
  setFailure = (part: PartKey | null): void => this.model.setFailure(part);
  dispose = (): void => this.model.dispose();
}

export class BrakePairModel implements SceneModel<PairFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary;
  private readonly corners: readonly [Corner, Corner];

  constructor(spec: BrakeSpec, tyres: readonly [TyreSize, TyreSize], detail: 'high' | 'low' = 'high') {
    const corner = (axle: 'front' | 'rear', tyre: TyreSize): Corner => (spec[axle].kind === 'disc' ? new DiscCorner(spec, axle, tyre, detail) : new DrumCorner(spec, axle, tyre));
    this.corners = [corner('front', tyres[0]), corner('rear', tyres[1])];
    this.parts = { ...this.corners[1].parts, ...this.corners[0].parts };
    this.corners.forEach(({ group, caption }, i) => {
      const r = (outerDiameterM(tyres[i]!) / 2) * 10;
      const z = (i === 0 ? 1 : -1) * (r + APART / 2);
      group.position.set(0, r, z);
      caption.set(0, 0.3, z);
      this.group.add(group);
    });
  }

  /** Where the caption of the front or the rear brake stands, in the model's frame: low on its tyre, clear of the title. */
  caption(i: 0 | 1): THREE.Vector3 {
    return this.corners[i].caption;
  }

  update(frame: PairFrame): void {
    this.corners[0].update(frame[0]);
    this.corners[1].update(frame[1]);
  }

  setView(view: ViewMode): void {
    for (const c of this.corners) c.setView(view);
  }

  setExplode(amount: number): void {
    for (const c of this.corners) c.setExplode(amount);
  }

  /** Opens the calliper and the disc, or the drum's face. */
  setCut(on: boolean): void {
    for (const c of this.corners) c.setCut(on);
  }

  setHeatMode(mode: HeatMode): void {
    for (const c of this.corners) c.setHeatMode(mode);
  }

  /** Fresh temperature paint on the discs, for a new run. */
  resetPaint(): void {
    for (const c of this.corners) c.resetPaint();
  }

  setFailure(part: string | null): void {
    for (const c of this.corners) c.setFailure(part);
  }

  dispose(): void {
    for (const c of this.corners) c.dispose();
  }
}

/** A brake at rest in the workshop's air. */
export const coldCorner = (): PairCorner => ({
  spin: 0,
  pressure: Pa(0),
  mu: 0.38,
  temperatures: { surface: 20, bulk: 20, hub: 20, pad: 20, fluid: 20 } as unknown as BrakeTemperatures,
});
