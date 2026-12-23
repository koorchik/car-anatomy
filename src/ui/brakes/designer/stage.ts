// The 3D of the brake designer (stage B8c): the front and the rear brake side by side in their true size
// (src/scene/brakes/brake-pair.ts), or the whole car from its side (balance-model.ts), of the design as it stands. A
// model is built anew only when what it draws has changed (modelKey), and the camera stays where the visitor put it.

import * as THREE from 'three';
import type { BrakeDesign } from '../../../brake-designer/design.ts';
import { modelKey } from '../../../brake-designer/model-key.ts';
import { brakesToSpec } from '../../../brake-designer/to-spec.ts';
import { wheelSizeOf } from '../../../data/brake-wheels.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { BalanceModel } from '../../../scene/brakes/balance-model.ts';
import { BrakePairModel, coldCorner, type PairCorner } from '../../../scene/brakes/brake-pair.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import type { ModelOptions, Stage } from '../../../scene/stage.ts';

/** Both brakes from outside their wheels, a little from the front and from above: the front one on the left. */
const PAIR_HOME = [0.93, 0.3, 0.2] as const;
/** The car from its right side, as in the scene 'Between the axles'. */
const CAR_HOME = [0.94, 0.36, -0.2] as const;
const FIT = { pair: 0.86, car: 0.8, phone: 0.98 } as const;

export type StageKind = 'pair' | 'car';

export class DesignStage {
  pair: BrakePairModel | null = null;
  car: BalanceModel | null = null;
  readonly corners: [PairCorner, PairCorner] = [coldCorner(), coldCorner()];
  /**
   * Models a newer one replaced. Shader programs live only as long as a material on them does, and compiling them anew
   * takes a second: the old model goes when the new one has been drawn and has taken its programs over.
   */
  private readonly spent: Array<BrakePairModel | BalanceModel> = [];
  private drawn = 0;
  /** Models built so far, for checks in the browser. */
  rebuilds = 0;
  private readonly tags: HTMLElement[];
  private readonly phone: boolean;
  private readonly at = new THREE.Vector3();
  private key = '';
  private kind: StageKind = 'pair';
  private view: ViewMode = 'solid';
  private explode = 0;
  private cut = true;
  private falseColour = false;
  private overlays = true;

  constructor(labels: HTMLElement, phone: boolean) {
    this.phone = phone;
    this.tags = [0, 1].map(() => {
      const tag = document.createElement('span');
      tag.className = 'bkd-tag';
      tag.hidden = true;
      labels.append(tag);
      return tag;
    });
  }

  /** Shows the design; true when the model had to be built anew. The camera stays unless `home`, or another scene. */
  show(stage: Stage, d: BrakeDesign, kind: StageKind, home: boolean): boolean {
    const key = `${kind}|${modelKey(d)}`;
    if (key === this.key) return false;
    const keep = !home && this.key !== '' && this.kind === kind;
    const spec = brakesToSpec(d);
    if (this.model) {
      stage.release(this.model);
      this.spent.push(this.model);
      this.drawn = 0;
    }
    this.pair = null;
    this.car = null;
    const { camera, controls } = stage;
    const was = keep ? { at: camera.position.clone(), to: controls.target.clone(), min: controls.minDistance, max: controls.maxDistance } : null;
    const options = (scene: StageKind): ModelOptions => ({ home: scene === 'pair' ? PAIR_HOME : CAR_HOME, fitScale: this.phone ? FIT.phone : FIT[scene], keepCamera: keep });
    if (kind === 'pair') {
      const pair = new BrakePairModel(spec, [wheelSizeOf(d.car, 'front'), wheelSizeOf(d.car, 'rear')], this.phone ? 'low' : 'high');
      pair.update(this.corners);
      stage.setModel(pair, options('pair'));
      this.pair = pair;
    } else {
      const car = new BalanceModel(carBodyById(d.car)!, spec, { phone: this.phone });
      stage.setModel(car, options('car'));
      this.car = car;
    }
    stage.setGround({ y: kind === 'pair' ? 0 : GROUND_UNDER_ROAD });
    if (was) {
      camera.position.copy(was.at);
      controls.target.copy(was.to);
      controls.minDistance = was.min;
      controls.maxDistance = was.max;
    }
    this.key = key;
    this.kind = kind;
    this.setView(this.view);
    this.setExplode(this.explode);
    this.setCut(this.cut);
    this.setFalseColour(this.falseColour);
    this.setOverlays(this.overlays);
    this.rebuilds++;
    return true;
  }

  private get model(): BrakePairModel | BalanceModel | null {
    return this.pair ?? this.car;
  }

  setView(view: ViewMode): void {
    this.view = view;
    this.model?.setView(view);
  }

  setExplode(x: number): void {
    this.explode = x;
    this.model?.setExplode(x);
  }

  setCut(on: boolean): void {
    this.cut = on;
    this.pair?.setCut(on);
  }

  /** The heat as a false scale over all the parts, or as the eye sees it. */
  setFalseColour(on: boolean): void {
    this.falseColour = on;
    this.pair?.setHeatMode(on ? 'scale' : 'glow');
  }

  setOverlays(on: boolean): void {
    this.overlays = on;
    this.car?.setOverlays(on);
  }

  /** Cold brakes at rest: no run is shown. */
  rest(): void {
    this.corners[0] = coldCorner();
    this.corners[1] = coldCorner();
    this.pair?.resetPaint();
    this.pair?.update(this.corners);
  }

  /** Puts the captions over the two brakes; `box` is the canvas's place in the labels' parent. */
  label(camera: THREE.Camera, box: { left: number; top: number; width: number; height: number }, texts: readonly [string, string] | null): void {
    const { pair } = this;
    const shown = pair !== null && this.explode < 0.02;
    this.tags.forEach((tag, i) => {
      if (tag.hidden === shown) tag.hidden = !shown;
      if (!shown) return;
      if (texts && tag.textContent !== texts[i]) tag.textContent = texts[i]!;
      pair.group.localToWorld(this.at.copy(pair.caption(i as 0 | 1))).project(camera);
      tag.style.transform = `translate(${(box.left + ((this.at.x + 1) / 2) * box.width).toFixed(1)}px, ${(box.top + ((1 - this.at.y) / 2) * box.height).toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  /** Called every frame, before it is drawn. */
  frame(): void {
    if (this.spent.length && ++this.drawn > 1) this.letGo();
  }

  private letGo(): void {
    for (const old of this.spent.splice(0)) old.dispose();
  }

  /** Takes the model off the stage: another page or section needs it. */
  hide(stage: Stage): void {
    const { model } = this;
    if (model) {
      stage.release(model);
      model.dispose();
    }
    this.letGo();
    this.pair = this.car = null;
    this.key = '';
    for (const tag of this.tags) tag.hidden = true;
  }
}

/** The shadow floor lies a hair under the road, scene units. */
const GROUND_UNDER_ROAD = -0.06;
