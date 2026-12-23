// The 3D of a layout page: the driveline in its car (src/scene/driveline/model.ts), the overlays of forces, slips and
// loads over it, and the torques written on the shafts. A scene of the page fills a DrivelineFrame and an OverlayFrame
// and calls draw(); where the parts stand comes from the model's own plan, so the overlays and the labels follow
// whatever car is shown.

import * as THREE from 'three';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import type { AxleName, DrivelineRecords } from '../../../drivetrain/driveline.ts';
import { engineById } from '../../../data/engines.ts';
import type { DrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { newOverlayFrame, overlayCarOf, twistEnergyJ, type OverlayCar, type OverlayClutch, type OverlayFrame, type OverlayShaft } from '../../../drive-layout/overlay-frame.ts';
import { buildEngine } from '../../../engine/kinematics.ts';
import { t } from '../../../i18n/t.ts';
import { drawCalls } from '../../../scene/car/detail.ts';
import { DrivelineModel } from '../../../scene/driveline/model.ts';
import { DrivelineOverlays, OVERLAY_LAYERS, overlayRoom, type OverlayLayer } from '../../../scene/driveline/overlays.ts';
import { hasEngine, type CarPlan } from '../../../scene/driveline/plan.ts';
import type { PartDictionary } from '../../../scene/parts-registry.ts';
import type { Stage } from '../../../scene/stage.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { drivingMassKg, type Vec3 } from '../../../vehicle/car.ts';
import { G } from '../../../vehicle/constants.ts';
import { gearboxToCar } from '../../../vehicle/gearbox-place.ts';
import type { Engine } from '../../../engine/kinematics.ts';
import { num } from '../words.ts';

/** Seen from the right side, a little from the front and above: every wheel, every load bar and both halfshafts of either axle are in sight. */
const HOME: [number, number, number] = [1, 0.5, -1.05];
const GROUND_Y = -0.2;
const FIT = 0.74;
const FIT_PHONE = 1.02;
/** Friction that lights a slipping clutch fully, and the plates of a differential, W: the hardest the scenes make (illustrative). */
const CLUTCH_FULL_W = 40e3;
const DEVICE_FULL_W = 5e3;
/** Half-shaft and propshaft radii for the glow's shells where the record has none, m. */
const HALF_RADIUS_M = 0.016;
/** Where a shaft's label may stand, a share of its own height from the middle of the shaft: hung under it first, for a propshaft. */
const PROP_RISES = [40, -140, 150, -250] as const;
const HALF_RISE = -140;
/** A label's size on the screen, px: near enough to keep two of them apart without measuring the page every frame. */
const LABEL_H = 21;
const labelWidth = (text: string): number => 14 + 7.5 * text.length;
/** Units pulled apart no longer stand where the overlays are drawn. */
const APART = 0.01;

/** The shafts the overlays label, in the order a FlowRig writes them: the halfshafts of the driven axles, then the propshafts. */
export function shaftsOf(plan: CarPlan, fullNm: { half: number; prop: number }, stiffness: { half: number; prop: number }): OverlayShaft[] {
  const shafts: OverlayShaft[] = [];
  for (const axle of [plan.front, plan.rear]) {
    if (!axle.drive) continue;
    const { inner, outer } = axle.drive;
    for (const s of [0, 1] as const) shafts.push({ id: `${axle.which}-${s === 0 ? 'left' : 'right'}`, points: [inner[s], outer[s]], radiusM: HALF_RADIUS_M, fullJ: twistEnergyJ(fullNm.half, stiffness.half) });
  }
  for (const { axle, chain, radiusMm } of plan.shafts) {
    shafts.push({ id: `prop-${axle}`, points: [chain.start, chain.end], radiusM: radiusMm / 1000, fullJ: twistEnergyJ(fullNm.prop, stiffness.prop) });
  }
  return shafts;
}

/**
 * The clutch between the engine and the gearbox and the device between the wheels, in FLOW_CLUTCHES' order; with both
 * axles driven, what stands between them and then each axle's device, as FOUR_CLUTCHES has them.
 */
export function clutchesOf(plan: CarPlan, engine: Engine): OverlayClutch[] {
  if (!hasEngine(plan)) throw new Error('a car with motors has no clutch before a gearbox');
  const toCar = gearboxToCar(plan.placed, engine, 0);
  const face = toCar([0, 0, 0]);
  const ahead = toCar([0, 0, 1000]);
  const length = Math.hypot(...face.map((v, i) => v - ahead[i]!));
  const clutch: OverlayClutch = { id: 'clutch', at: face, axis: face.map((v, i) => (v - ahead[i]!) / length) as unknown as Vec3, radiusM: 0.125, lengthM: 0.07, fullW: CLUTCH_FULL_W };
  const { centre } = plan;
  const device = (id: string, at: Vec3): OverlayClutch => ({ id, at, axis: [0, 1, 0], radiusM: 0.07, lengthM: 0.09, fullW: DEVICE_FULL_W });
  if (centre && plan.front.drive && plan.rear.drive) {
    const between: OverlayClutch = { id: 'centre', at: centre.coupling ?? centre.at, axis: [1, 0, 0], radiusM: 0.085, lengthM: 0.1, fullW: DEVICE_FULL_W };
    return [clutch, between, device('front-device', plan.front.drive.centre), device('rear-device', plan.rear.drive.centre)];
  }
  const drive = (plan.rear.drive ?? plan.front.drive)!;
  return [clutch, { id: 'device', at: drive.centre, axis: [0, 1, 0], radiusM: 0.07, lengthM: 0.09, fullW: DEVICE_FULL_W }];
}

/** Whether a label from `left` to `right` at `top` stands clear of those already placed (three numbers each). */
function clear(taken: readonly number[], left: number, top: number, right: number): boolean {
  for (let k = 0; k < taken.length; k += 3) if (left < taken[k + 2]! && right > taken[k]! && Math.abs(top - taken[k + 1]!) < LABEL_H) return false;
  return true;
}

export interface LayoutStageOptions {
  records: DrivelineRecords;
  parts: PartDictionary;
  phone: boolean;
  /** The element the shafts' labels stand in, over the stage. */
  labels: HTMLElement;
  fullNm: { half: number; prop: number };
  stiffness: { half: number; prop: number };
}

export class LayoutStage {
  readonly model: DrivelineModel & { parts?: PartDictionary };
  readonly overlays: DrivelineOverlays;
  readonly overlay: OverlayFrame;
  private readonly car: OverlayCar;
  private readonly restN: [number, number];
  private readonly weightN: number;
  private readonly phone: boolean;
  private readonly tags: HTMLElement[];
  private readonly texts: string[];
  /** The other halfshaft of the axle; a propshaft has none and names itself. */
  private readonly partner: readonly number[];
  /** Where each label's shaft is on the screen this frame. */
  private readonly screen: readonly THREE.Vector3[];
  /** Where the halfshafts' labels stand this frame, px from the canvas's corner: left, top, right. */
  private readonly taken: number[] = [];
  private apart = false;
  private view: ViewMode = 'xray';
  /** Turned off as a whole by the page's switch. */
  private on = true;

  constructor({ records, parts, phone, labels, fullNm, stiffness }: LayoutStageOptions) {
    const { car, driveline } = records;
    const engine = buildEngine(engineById(car.engine)!);
    this.phone = phone;
    this.model = Object.assign(new DrivelineModel({ car, driveline, engine, gearbox: gearboxSpec(records.gearbox) }, { quality: phone ? 'low' : 'high' }), { parts });
    const { plan } = this.model;
    const base = overlayCarOf(car, shaftsOf(plan, fullNm, stiffness), clutchesOf(plan, engine));
    this.weightN = drivingMassKg(car) * G;
    // The ticks of the load bars follow the visitor's own weight split, so the pair is kept to be written.
    this.restN = [...base.restN];
    this.car = { ...base, restN: this.restN, axlesXM: [plan.front.wheels[0][0], plan.rear.wheels[0][0]] };
    this.overlays = new DrivelineOverlays(this.car).seat('gearbox', plan.midX);
    this.overlay = newOverlayFrame(this.car);
    this.model.group.add(this.overlays.group);
    this.tags = this.overlays.labels.map(({ id }) => {
      const tag = document.createElement('span');
      tag.className = 'dlp-shaft';
      tag.dataset.shaft = id;
      tag.hidden = true;
      return tag;
    });
    this.texts = this.tags.map(() => '');
    this.partner = this.overlays.labels.map(({ id }, i) => (id.endsWith('-left') ? i + 1 : id.endsWith('-right') ? i - 1 : i));
    this.screen = this.overlays.labels.map(() => new THREE.Vector3());
    labels.replaceChildren(...this.tags);
  }

  /** Puts the model on the stage, framed the way every layout page is. */
  show(stage: Stage): void {
    stage.setModel(this.model, { home: HOME, fitScale: this.phone ? FIT_PHONE : FIT });
    stage.setGround({ y: GROUND_Y });
    this.fit();
  }

  /** The share of the weight on the front axle, which the ticks at rest stand at. */
  setFrontShare(share: number): void {
    this.restN[0] = this.weightN * share;
    this.restN[1] = this.weightN * (1 - share);
  }

  /** The axles whose shaft from the centre is drawn, in the order of the overlays' shafts after the halfshafts. */
  get props(): AxleName[] {
    return this.model.plan.shafts.map((s) => s.axle);
  }

  setView(view: ViewMode): void {
    this.view = view;
    this.model.setView(view);
    this.fit();
  }

  setExplode(x: number): void {
    this.model.setExplode(x);
    this.apart = x > APART;
    this.overlays.group.visible = this.on && !this.apart;
  }

  setOverlays(on: boolean): void {
    this.on = on;
    this.overlays.group.visible = on && !this.apart;
  }

  setLayer(layer: OverlayLayer, on: boolean): void {
    this.overlays.setLayer(layer, on);
    this.fit();
  }

  /** On a phone the overlays take only the draw calls the model leaves; each view leaves another number. */
  private fit(): void {
    if (!this.phone) return;
    const { group } = this.overlays;
    this.model.group.remove(group);
    const calls = drawCalls(this.model.group);
    this.model.group.add(group);
    this.overlays.fit(overlayRoom(calls));
  }

  draw(frame: DrivelineFrame): void {
    this.model.update(frame);
    this.overlays.update(this.overlay);
  }

  /** Writes the torques of the frame drawn last on the shafts' labels: a scene calls it with its figures, so the two agree. */
  caption(): void {
    this.overlays.labels.forEach(({ torqueNm }, i) => {
      const text = t('{nm} Н·м', { nm: num(torqueNm) });
      if (text !== this.texts[i]) this.tags[i]!.textContent = this.texts[i] = text;
    });
  }

  /** Puts the labels where the shafts are on the screen; `box` is the canvas's place in the labels' parent. */
  label(camera: THREE.Camera, box: { left: number; top: number; width: number; height: number }): void {
    const shown = this.on && !this.apart && this.view !== 'solid';
    if (shown) this.overlays.labels.forEach(({ at }, i) => this.overlays.group.localToWorld(this.screen[i]!.copy(at)).project(camera));
    this.taken.length = 0;
    // The halfshafts first: a propshaft's label then stands clear of them.
    this.tags.forEach((tag, i) => {
      if (tag.hidden === shown) tag.hidden = !shown;
      if (!shown) return;
      const at = this.screen[i]!;
      const other = this.screen[this.partner[i]!]!;
      // The two halfshafts of an axle meet at the differential: their labels lean outwards, apart.
      const lean = at.x < other.x ? -80 : at.x > other.x ? -20 : -50;
      const [x, y] = [((at.x + 1) / 2) * box.width, ((1 - at.y) / 2) * box.height];
      const width = labelWidth(this.texts[i]!);
      const left = x + (lean / 100) * width;
      const top = (rise: number): number => y + (rise / 100) * LABEL_H;
      const { taken } = this;
      let rise: number = HALF_RISE;
      if (this.partner[i] === i) rise = PROP_RISES.find((r) => clear(taken, left, top(r), left + width)) ?? PROP_RISES[0];
      taken.push(left, top(rise), left + width);
      tag.style.transform = `translate(${(box.left + x).toFixed(1)}px, ${(box.top + y).toFixed(1)}px) translate(${lean}%, ${rise}%)`;
    });
  }

  /** Takes the model off the stage: another page or section needs it. */
  hide(stage: Stage): void {
    stage.release(this.model);
    this.dispose();
    this.model.dispose();
  }

  /** What the shell's stage does not know of: it disposes the model itself when another one takes its place. */
  dispose(): void {
    this.overlays.dispose();
    for (const tag of this.tags) tag.remove();
  }
}

export { OVERLAY_LAYERS };
