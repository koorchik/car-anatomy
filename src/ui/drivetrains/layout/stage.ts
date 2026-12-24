// The 3D of a layout page: the driveline in its car (src/scene/driveline/model.ts), the overlays of forces, slips and
// loads over it, and the torques written on the shafts. A scene of the page fills a DrivelineFrame and an OverlayFrame
// and calls draw(); where the parts stand comes from the model's own plan, so the overlays and the labels follow
// whatever car is shown.

import * as THREE from 'three';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import type { AxleName, Driveline } from '../../../drivetrain/driveline.ts';
import { hasMotors, type LayoutRecords } from '../../../data/electric-records.ts';
import { carEngineSpec } from '../../../data/car-engine.ts';
import { hungAxle, type CentreBody, type DrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { BRAKE_FULL_W, newOverlayFrame, overlayCarOf, twistEnergyJ, type OverlayCar, type OverlayClutch, type OverlayFrame, type OverlayShaft } from '../../../drive-layout/overlay-frame.ts';
import type { BodyLean } from '../../../drive-layout/ramp-pose.ts';
import { buildEngine } from '../../../engine/kinematics.ts';
import { t } from '../../../i18n/t.ts';
import { toScene } from '../../../scene/car/car-frame.ts';
import { drawCalls } from '../../../scene/car/detail.ts';
import { leanBody } from '../../../scene/driveline/car-body.ts';
import { DrivelineModel } from '../../../scene/driveline/model.ts';
import { DrivelineOverlays, OVERLAY_LAYERS, overlayRoom, type OverlayGain, type OverlayLayer } from '../../../scene/driveline/overlays.ts';
import { hasEngine, type CarPlan } from '../../../scene/driveline/plan.ts';
import { vectoringClutches } from '../../../scene/driveline/vectoring-plan.ts';
import type { PartDictionary } from '../../../scene/parts-registry.ts';
import type { Stage } from '../../../scene/stage.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { Metres, Millimetres, NewtonMetres, NewtonMetresPerRad, Newtons, Watts } from '../../../shared/units.ts';
import { drivingMassKg, type Vec3 } from '../../../vehicle/car.ts';
import { G } from '../../../vehicle/constants.ts';
import { gearboxToCar } from '../../../vehicle/gearbox-place.ts';
import { narrowStage } from '../../../shell/phone.ts';
import type { Engine } from '../../../engine/kinematics.ts';
import { num } from '../words.ts';
import { LABEL_H, labelTop } from './label-place.ts';

/** Seen from the right side, a little from the front and above: every wheel, every load bar and both halfshafts of either axle are in sight. */
const HOME: [number, number, number] = [1, 0.5, -1.05];
const GROUND_Y = -0.2;
const FIT = 0.74;
/** Beside a demonstration's card the free place is narrow and the car is wider than high: it keeps clear of both sides. */
const FIT_BESIDE = 0.89;
const FIT_PHONE = 1.02;
/** Over a demonstration's sheet on a phone the free band is wide and low, as the car is: it may fill more than the band's height. */
const FIT_SHEET = 0.62;
/** Friction that lights a slipping clutch fully, and the plates of a differential, W: the hardest the scenes make (illustrative). */
const CLUTCH_FULL_W = 40e3;
const DEVICE_FULL_W = 5e3;
/** Half-shaft and propshaft radii for the glow's shells where the record has none, m. */
const HALF_RADIUS_M = 0.016;
/** Where a shaft's label may stand, a share of its own height from the middle of the shaft: hung under it first, for a propshaft. */
const PROP_RISES = [40, -140, 150, -250] as const;
const HALF_RISE = -140;
/** A label's width on the screen, px: near enough to keep two of them apart without measuring the page every frame. */
const labelWidth = (text: string): number => 14 + 7.5 * text.length;
/** Units pulled apart no longer stand where the overlays are drawn. */
const APART = 0.01;

/** The shafts the overlays label, in the order a FlowRig writes them: the halfshafts of the driven axles, then the propshafts. */
export function shaftsOf(plan: CarPlan, fullNm: { half: number; prop: number }, stiffness: { half: number; prop: number }): OverlayShaft[] {
  const shafts: OverlayShaft[] = [];
  for (const axle of [plan.front, plan.rear]) {
    if (!axle.drive) continue;
    const { inner, outer } = axle.drive;
    for (const s of [0, 1] as const) shafts.push({ id: `${axle.which}-${s === 0 ? 'left' : 'right'}`, points: [inner[s], outer[s]], radiusM: Metres(HALF_RADIUS_M), fullJ: twistEnergyJ(NewtonMetres(fullNm.half), NewtonMetresPerRad(stiffness.half)) });
  }
  for (const { axle, chain, radiusMm } of plan.shafts) {
    shafts.push({ id: `prop-${axle}`, points: [chain.start, chain.end], radiusM: Metres(radiusMm / 1000), fullJ: twistEnergyJ(NewtonMetres(fullNm.prop), NewtonMetresPerRad(stiffness.prop)) });
  }
  return shafts;
}

/**
 * The clutch between the engine and the gearbox and the device between the wheels, in FLOW_CLUTCHES' order; with both
 * axles driven, what stands between them and then each axle's device, as FOUR_CLUTCHES has them, and behind them the
 * clutch of each wheel by the core's id, on an axle that has them. None with motors.
 */
export function clutchesOf(plan: CarPlan, engine: Engine | null, driveline?: Driveline): OverlayClutch[] {
  // A motor drives its axle through gears alone.
  if (!engine || !hasEngine(plan)) return [];
  const toCar = gearboxToCar(plan.placed, engine, Millimetres(0));
  const face = toCar([0, 0, 0]);
  const ahead = toCar([0, 0, 1000]);
  const length = Math.hypot(...face.map((v, i) => v - ahead[i]!));
  const clutch: OverlayClutch = { id: 'clutch', at: face, axis: face.map((v, i) => (v - ahead[i]!) / length) as unknown as Vec3, radiusM: Metres(0.125), lengthM: Metres(0.07), fullW: Watts(CLUTCH_FULL_W) };
  const { centre } = plan;
  const device = (id: string, at: Vec3): OverlayClutch => ({ id, at, axis: [0, 1, 0], radiusM: Metres(0.07), lengthM: Metres(0.09), fullW: Watts(DEVICE_FULL_W) });
  if (centre && plan.front.drive && plan.rear.drive) {
    const between: OverlayClutch = { id: 'centre', at: centre.coupling ?? centre.at, axis: [1, 0, 0], radiusM: Metres(0.085), lengthM: Metres(0.1), fullW: Watts(DEVICE_FULL_W) };
    return [clutch, between, device('front-device', plan.front.drive.centre), device('rear-device', plan.rear.drive.centre), ...(driveline ? vectoringClutches(plan, driveline) : [])];
  }
  const drive = (plan.rear.drive ?? plan.front.drive)!;
  return [clutch, { id: 'device', at: drive.centre, axis: [0, 1, 0], radiusM: Metres(0.07), lengthM: Metres(0.09), fullW: Watts(DEVICE_FULL_W) }];
}

export interface LayoutStageOptions {
  records: LayoutRecords;
  parts: PartDictionary;
  phone: boolean;
  /** The element the shafts' labels stand in, over the stage. */
  labels: HTMLElement;
  fullNm: { half: number; prop: number };
  stiffness: { half: number; prop: number };
  /** The driven axle's inner joints in place of the record's, for a scene that tries other halfshafts. */
  innerJoints?: readonly [Vec3, Vec3];
  /** Units between the axles a scene of the page draws in place of the car's own. */
  centres?: readonly CentreBody[];
}

/**
 * How a scene looks at the car: from where, and at which part of it, between two points of the car's front-axle frame, m.
 * Without a part it sees all the camera frames: the whole car and what the scene stands beside it.
 */
export interface CloseUp {
  home: readonly [number, number, number];
  from?: Vec3;
  to?: Vec3;
}

/** What a scene draws over the car beside the overlays, in their frame, with a label of its own. */
export interface StageExtra {
  readonly group: THREE.Group;
  readonly labelAt: THREE.Vector3;
}

export class LayoutStage {
  readonly model: DrivelineModel & { parts?: PartDictionary };
  readonly overlays: DrivelineOverlays;
  readonly overlay: OverlayFrame;
  private readonly car: OverlayCar;
  private readonly restN: [Newtons, Newtons];
  private readonly weightN: number;
  private readonly phone: boolean;
  private readonly tags: HTMLElement[];
  private readonly texts: string[];
  /** The other halfshaft of the axle; a propshaft has none and names itself. */
  private readonly partner: readonly number[];
  /** Where each label's shaft is on the screen this frame. */
  private readonly screen: readonly THREE.Vector3[];
  /** Where the labels stand this frame, px from the canvas's corner: left, top, right, bottom. */
  private readonly taken: number[] = [];
  /** The places one label may have, from the top, this frame. */
  private readonly tops: number[] = [];
  private readonly extraAt = new THREE.Vector3();
  private apart = false;
  /** Draw calls a scene adds beside the model, for the phone's budget. */
  private extraCalls = 0;
  private view: ViewMode = 'xray';
  /** Turned off as a whole by the page's switch. */
  private on = true;
  private extra: { on: StageExtra; tag: HTMLElement } | null = null;
  private readonly labels: HTMLElement;

  constructor({ records, parts, phone, labels, fullNm, stiffness, innerJoints, centres }: LayoutStageOptions) {
    const { car, driveline } = records;
    const engine = hasMotors(records) ? null : buildEngine(carEngineSpec(records.car.engine)!);
    const inputs = hasMotors(records) ? { car: records.car, driveline } : { car: records.car, driveline, engine: engine!, gearbox: gearboxSpec(records.gearbox) };
    this.phone = phone;
    this.labels = labels;
    // The page of a coupling to the front axle offers a viscous one in its place (edit-awd.ts): the model carries both.
    const viscous = driveline.link?.kind === 'coupling' && hungAxle(driveline.link) === 'front' ? (['viscous'] as const) : [];
    const bodies = [...(centres ?? []), ...viscous];
    this.model = Object.assign(new DrivelineModel({ ...inputs, ...(innerJoints ? { innerJoints } : {}) }, { quality: phone ? 'low' : 'high', centres: bodies }), { parts });
    const { plan } = this.model;
    const base = overlayCarOf(car, shaftsOf(plan, fullNm, stiffness), clutchesOf(plan, engine, driveline));
    this.weightN = drivingMassKg(car) * G;
    // The ticks of the load bars follow the visitor's own weight split, so the pair is kept to be written.
    this.restN = [...base.restN];
    this.car = { ...base, restN: this.restN, axlesXM: [Metres(plan.front.wheels[0][0]), Metres(plan.rear.wheels[0][0])] };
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

  /**
   * Puts the model on the stage, framed the way every layout page is, or as a scene looks at it. With `keep` the camera
   * stays where the visitor has it: the same car with another part in it.
   */
  show(stage: Stage, { keep = false, closeUp = null }: { keep?: boolean; closeUp?: CloseUp | null } = {}): void {
    const { camera, controls } = stage;
    const was = keep ? { at: camera.position.clone(), to: controls.target.clone(), min: controls.minDistance, max: controls.maxDistance } : null;
    stage.setModel(this.model, { home: closeUp?.home ?? HOME, fitScale: narrowStage() ? FIT_PHONE : FIT, keepCamera: keep });
    stage.setGround({ y: GROUND_Y });
    if (was) {
      camera.position.copy(was.at);
      controls.target.copy(was.to);
      controls.minDistance = was.min;
      controls.maxDistance = was.max;
    } else if (closeUp) this.look(stage, closeUp);
    this.fit();
  }

  /** A scene with a road of its own under the whole car, which draws `calls` more; null: the pads under the wheels again. */
  setRoad(calls: number | null): void {
    this.extraCalls = calls ?? 0;
    this.model.showRoads(calls === null);
    this.fit();
  }

  /** Leans the whole car, its overlays with it, about `cg` of the car's frame: a road that is not flat; null: upright again. */
  lean(pose: BodyLean | null, cg: Vec3 = [0, 0, 0]): void {
    leanBody(this.model.group, this.model.at(cg), pose?.heaveM ?? 0, pose?.pitch ?? 0, pose?.roll ?? 0);
  }

  /** The same model as another scene looks at it. */
  aim(stage: Stage, closeUp: CloseUp | null): void {
    // setModel disposes the model on the stage, this very one, unless it was taken off first.
    stage.release(this.model);
    this.show(stage, { closeUp });
  }

  /** Brings the part of the car a scene is about to fill the free area. */
  look(stage: Stage, { from, to }: CloseUp): void {
    if (!from || !to) return;
    const { group } = this.overlays;
    group.updateWorldMatrix(true, false);
    const corner = (p: Vec3): THREE.Vector3 => group.localToWorld(toScene(p));
    stage.focus(new THREE.Box3().setFromPoints([corner(from), corner(to)]), { durationS: 0 });
  }

  /** Draws a scene's own group with the overlays, or takes it off again (null). The scene disposes it. */
  attach(extra: StageExtra | null): void {
    if (this.extra) {
      this.model.group.remove(this.extra.on.group);
      this.extra.tag.remove();
      this.extra = null;
    }
    if (extra) {
      const { group } = this.overlays;
      extra.group.position.copy(group.position);
      extra.group.quaternion.copy(group.quaternion);
      extra.group.visible = group.visible;
      this.model.group.add(extra.group);
      const tag = document.createElement('span');
      tag.className = 'dlp-shaft dlp-extra';
      tag.hidden = true;
      this.labels.append(tag);
      this.extra = { on: extra, tag };
    }
    this.fit();
  }

  /** What the scene's own label says. */
  captionExtra(text: string): void {
    if (this.extra && this.extra.tag.textContent !== text) this.extra.tag.textContent = text;
  }

  /** The share of the weight on the front axle, which the ticks at rest stand at. */
  setFrontShare(share: number): void {
    this.restN[0] = Newtons(this.weightN * share);
    this.restN[1] = Newtons(this.weightN * (1 - share));
  }

  /** The axles whose shaft from the centre is drawn, in the order of the overlays' shafts after the halfshafts. */
  get props(): AxleName[] {
    return this.model.plan.shafts.map((s) => s.axle);
  }

  /** What the overlays light as clutches, by id: a feeder writes their heat in this order. */
  get clutches(): readonly string[] {
    return this.car.clutches.map((c) => c.id);
  }

  /** How tightly the car fills the place left to it, for the next layout: whole beside a demonstration's card. */
  fitBeside(stage: Stage, beside: boolean): void {
    const narrow = narrowStage();
    stage.fitScale = beside ? (narrow ? FIT_SHEET : FIT_BESIDE) : narrow ? FIT_PHONE : FIT;
  }

  /** Friction power that lights a brake disc fully, W; null: a hard stop's, which the overlays start with. */
  setBrakeScale(fullW: number | null): void {
    this.car.brakeFullW = Watts(fullW ?? BRAKE_FULL_W);
  }

  /** Draws the tyres' forces and the yaw arc larger than the other scenes have them; null: as they do. */
  setGain(gain: OverlayGain | null): void {
    this.overlays.setGain(gain);
  }

  setView(view: ViewMode): void {
    this.view = view;
    this.model.setView(view);
    this.fit();
  }

  setExplode(x: number): void {
    this.model.setExplode(x);
    this.apart = x > APART;
    this.showOverlays();
  }

  setOverlays(on: boolean): void {
    this.on = on;
    this.showOverlays();
  }

  private showOverlays(): void {
    const shown = this.on && !this.apart;
    this.overlays.group.visible = shown;
    if (this.extra) this.extra.on.group.visible = shown;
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
    this.overlays.fit(overlayRoom(calls + this.extraCalls));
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

  /**
   * Puts the labels where the shafts are on the screen, clear of what covers the stage. `box` is the canvas's place in
   * the labels' parent, `covers` the page's title, buttons and cards from the canvas's corner (label-place.ts).
   */
  label(camera: THREE.Camera, box: { left: number; top: number; width: number; height: number }, covers: readonly number[]): void {
    const shown = this.on && !this.apart && this.view !== 'solid';
    if (shown) this.overlays.labels.forEach(({ at }, i) => this.overlays.group.localToWorld(this.screen[i]!.copy(at)).project(camera));
    const { taken, tops } = this;
    taken.length = 0;
    // The halfshafts first: a propshaft's label then stands clear of them.
    this.tags.forEach((tag, i) => {
      if (!shown) {
        if (!tag.hidden) tag.hidden = true;
        return;
      }
      const at = this.screen[i]!;
      const other = this.screen[this.partner[i]!]!;
      // The two halfshafts of an axle meet at the differential: their labels lean outwards, apart.
      const lean = at.x < other.x ? -80 : at.x > other.x ? -20 : -50;
      const y = ((1 - at.y) / 2) * box.height;
      const width = labelWidth(this.texts[i]!);
      // Seen from afar the shafts are shorter than their labels, which then move aside by half of what they cover.
      const cover = (Math.abs(at.y - other.y) / 2) * box.height < LABEL_H ? 0.2 * (width + labelWidth(this.texts[this.partner[i]!]!)) - (Math.abs(at.x - other.x) / 2) * box.width : 0;
      const x = ((at.x + 1) / 2) * box.width + (Math.sign(at.x - other.x) * Math.max(0, cover)) / 2;
      const left = x + (lean / 100) * width;
      const prop = this.partner[i] === i;
      tops.length = 0;
      if (prop) for (const rise of PROP_RISES) tops.push(y + (rise / 100) * LABEL_H);
      // Where a scene draws its own arrows over a halfshaft, its label hangs under it.
      else tops.push(y + ((this.extra ? 60 : HALF_RISE) / 100) * LABEL_H);
      const top = labelTop(covers, taken, left, width, tops);
      const seen = !Number.isNaN(top);
      if (tag.hidden === seen) tag.hidden = !seen;
      if (!seen) return;
      taken.push(left, top, left + width, top + LABEL_H);
      tag.style.transform = `translate(${(box.left + x).toFixed(1)}px, ${(box.top + top).toFixed(1)}px) translateX(${lean}%)`;
    });
    if (!this.extra) return;
    const { on, tag } = this.extra;
    // It belongs to an arrow drawn over everything, so every view shows it.
    const seen = this.on && !this.apart;
    if (tag.hidden === seen) tag.hidden = !seen;
    if (!seen) return;
    const at = on.group.localToWorld(this.extraAt.copy(on.labelAt)).project(camera);
    tag.style.transform = `translate(${(box.left + ((at.x + 1) / 2) * box.width).toFixed(1)}px, ${(box.top + ((1 - at.y) / 2) * box.height).toFixed(1)}px) translate(-50%, -150%)`;
  }

  /** Takes the model off the stage, and the floor back under everyone's feet: another page or section needs them. */
  hide(stage: Stage): void {
    stage.release(this.model);
    stage.setGround({ y: 0 });
    this.dispose();
    this.model.dispose();
  }

  /** What the shell's stage does not know of: it disposes the model itself when another one takes its place. */
  dispose(): void {
    this.attach(null);
    this.overlays.dispose();
    for (const tag of this.tags) tag.remove();
  }
}

export { OVERLAY_LAYERS };
