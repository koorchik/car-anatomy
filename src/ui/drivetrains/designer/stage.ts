// The 3D of the drivetrain designer (stage V9b): the design's driveline in the donor's glass body, with the forces, the
// loads and the slips of its run over it. The model is built anew only when its key changes (designModelKey); what else
// the design sets, the capacity of a clutch or the masses, goes into the replay's car at every change.

import * as THREE from 'three';
import { aheadRatio, restFrame, type ReplayCar } from '../../../drive-layout/design-replay.ts';
import { hasDog, type DrivelineDesign } from '../../../drive-layout/designer/design.ts';
import { donorOf } from '../../../drive-layout/designer/donors.ts';
import type { DrivelinePerformance } from '../../../drive-layout/designer/evaluate.ts';
import { designToDriveline } from '../../../drive-layout/designer/to-driveline.ts';
import { hungAxle, newDrivelineFrame, type DrivelineFrame, type DrivelineGround } from '../../../drive-layout/driveline-frame.ts';
import { newOverlayFrame, overlayCarOf, PeakSlip, type OverlayCar, type OverlayClutch, type OverlayFrame } from '../../../drive-layout/overlay-frame.ts';
import { shaftTorsion } from '../../../drivetrain/final-drive.ts';
import { t } from '../../../i18n/t.ts';
import { drawCalls } from '../../../scene/car/detail.ts';
import { designInputs, designModelKey, type AddedPart, type DesignInputs } from '../../../scene/driveline/design-inputs.ts';
import { DrivelineModel } from '../../../scene/driveline/model.ts';
import { DrivelineOverlays, overlayRoom } from '../../../scene/driveline/overlays.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import type { Stage } from '../../../scene/stage.ts';
import { Metres, NewtonMetres, Newtons, Watts } from '../../../shared/units.ts';
import { drivingMassKg } from '../../../vehicle/car.ts';
import { G } from '../../../vehicle/constants.ts';
import { longitudinalPeakN } from '../../../vehicle/tyre.ts';
import { narrowStage } from '../../../shell/phone.ts';
import { clutchesOf, shaftsOf } from '../layout/stage.ts';
import { num } from '../words.ts';

/** As the layouts' pages open: from the right side, a little from the front and above, every wheel in sight. */
const HOME: [number, number, number] = [1, 0.5, -1.05];
const GROUND_Y = -0.2;
const FIT = 0.88;
const FIT_PHONE = 1.02;
/** Units pulled apart no longer stand where the overlays are drawn. */
const APART = 0.01;
/** Friction that lights a slipping clutch between the axles fully, W (illustrative). */
const CENTRE_FULL_W = 20e3;
/** Stiffness of a propshaft where nothing is recorded, N·m/rad (illustrative: only its glow reads it). */
const PROP_NM_PER_RAD = 1.5e4;
/** A viscous unit holds this much at a slip that lights it fully, rad/s (illustrative). */
const VISCOUS_FULL_RAD_S = 10;

const FRONT_REAR = ['front', 'rear'] as const;

export class DesignStage {
  readonly frame: DrivelineFrame = newDrivelineFrame();
  /** Counts the models built, for checks in the browser. */
  rebuilds = 0;
  replay!: ReplayCar;
  overlay!: OverlayFrame;
  stiffness = { half: 1e4, prop: PROP_NM_PER_RAD };
  /** The ids of what the overlays label and light, in their order. */
  shafts: string[] = [];
  clutches: string[] = [];
  private readonly labels: HTMLElement;
  private readonly phone: boolean;
  private model: DrivelineModel | null = null;
  private overlays: DrivelineOverlays | null = null;
  private inputs!: DesignInputs;
  private key = '';
  private readonly restN: [Newtons, Newtons] = [Newtons(0), Newtons(0)];
  private tags: HTMLElement[] = [];
  private readonly at = new THREE.Vector3();
  private view: ViewMode = 'xray';
  private explode = 0;
  /** The forces are asked for by the visitor's switch, and there is a run to show them of. */
  private wanted = true;
  private running = false;

  constructor(labels: HTMLElement, phone: boolean) {
    this.labels = labels;
    this.phone = phone;
  }

  get added(): readonly AddedPart[] {
    return this.inputs.added;
  }

  /** The body of a car whose record has no dimensions is a plain one. */
  get plainBody(): boolean {
    return this.model?.simplifiedBody ?? false;
  }

  /** Shows the design; true when the model had to be built anew. The camera stays unless `home`. */
  show(stage: Stage, perf: DrivelinePerformance, home: boolean): boolean {
    const { design } = perf;
    const inputs = designInputs(design);
    const key = `${design.donor}|${designModelKey(inputs)}`;
    const anew = key !== this.key || !this.model;
    if (anew) {
      this.inputs = inputs;
      this.build(stage, design, home);
      this.key = key;
    }
    this.adjust(perf);
    return anew;
  }

  private build(stage: Stage, design: DrivelineDesign, home: boolean): void {
    const { inputs } = this.inputs;
    const model = new DrivelineModel(inputs, { quality: this.phone ? 'low' : 'high' });
    this.overlays?.dispose();
    const { plan } = model;
    const donor = donorOf(design.donor);
    const { driveline } = inputs;
    const radii = overlayCarOf(donor.car).radiiM;
    // A halfshaft is lit fully by what its tyre holds with half the car on the axle, a shaft by both of them.
    const wheelNm = (longitudinalPeakN(donor.tyre.set, Newtons((drivingMassKg(donor.car) * G) / 3)) * (radii[0] + radii[1])) / 2;
    const own = driveline.front ?? driveline.rear!;
    const ratio = (a: 0 | 1): number => {
      const { teeth } = plan[FRONT_REAR[a]].drive!.final;
      return teeth[1] / teeth[0];
    };
    const drawn = FRONT_REAR.map((axle, a) => (plan[axle].drive ? { ratio: ratio(a as 0 | 1), hub: (axle === 'front' ? driveline.front : driveline.rear)?.hubRatio ?? 1 } : null)) as unknown as ReplayCar['axles'];
    const one = drawn.find((x) => x !== null)!;
    const fullNm = { half: NewtonMetres(wheelNm / one.hub), prop: NewtonMetres((2 * wheelNm) / one.hub / one.ratio) };
    this.stiffness = { half: shaftTorsion(own.halfshaft.diameterMm, own.halfshaft.lengthM), prop: PROP_NM_PER_RAD };
    const clutches = 'engine' in inputs ? clutchesOf(plan, inputs.engine).slice(0, 1) : [];
    const { centre } = plan;
    if (centre?.coupling) clutches.push(this.pack(centre.coupling));
    else if (centre && centre.kind !== 'through') clutches.push(this.pack(centre.at));
    const base = overlayCarOf(donor.car, shaftsOf(plan, fullNm, this.stiffness), clutches);
    const car: OverlayCar = { ...base, restN: this.restN, axlesXM: [Metres(plan.front.wheels[0][0]), Metres(plan.rear.wheels[0][0])] };
    this.shafts = car.shafts.map((s) => s.id);
    this.clutches = car.clutches.map((c) => c.id);
    this.overlays = new DrivelineOverlays(car).seat('gearbox', plan.midX);
    this.overlay = newOverlayFrame(car);
    model.group.add(this.overlays.group);
    this.replay = {
      axles: drawn, tracksM: base.tracksM, tyre: donor.tyre.set, peak: new PeakSlip(donor.tyre.set), surfaceMu: 1, fullNm,
      hung: null, couplingNm: NewtonMetres(0), ahead: 1, locked: false, motorKw: null,
    };
    // The stage disposes the model it had.
    const { camera, controls } = stage;
    const was = !home && this.model ? { at: camera.position.clone(), to: controls.target.clone(), min: controls.minDistance, max: controls.maxDistance } : null;
    this.model = model;
    stage.setModel(model, { home: HOME, fitScale: narrowStage() ? FIT_PHONE : FIT, keepCamera: was !== null });
    stage.setGround({ y: GROUND_Y });
    if (was) {
      camera.position.copy(was.at);
      controls.target.copy(was.to);
      controls.minDistance = was.min;
      controls.maxDistance = was.max;
    }
    this.tags = this.overlays.labels.map(() => {
      const tag = document.createElement('span');
      tag.className = 'dld-shaft';
      tag.hidden = true;
      return tag;
    });
    this.labels.replaceChildren(...this.tags);
    model.setView(this.view);
    model.setExplode(this.explode);
    this.fit();
    this.showOverlays();
    this.rebuilds++;
  }

  private readonly pack = (at: OverlayClutch['at']): OverlayClutch => ({ id: 'centre', at, axis: [1, 0, 0], radiusM: Metres(0.075), lengthM: Metres(0.09), fullW: Watts(CENTRE_FULL_W) });

  /** What a design sets without another shape. */
  private adjust({ design, car, clutch }: DrivelinePerformance): void {
    const { replay, frame } = this;
    const weight = car.massKg * G;
    this.restN[0] = Newtons(weight * car.frontShare);
    this.restN[1] = Newtons(weight * (1 - car.frontShare));
    const { link, power, front, rear } = designToDriveline(design);
    replay.hung = hungAxle(link);
    if (replay.hung) {
      const [first, second] = replay.hung === 'front' ? [rear!, front!] : [front!, rear!];
      replay.ahead = aheadRatio([first.finalDrive.ratio, second.finalDrive.ratio], link!.kind === 'coupling' ? link!.overspeed : 0, replay.axles[replay.hung === 'front' ? 0 : 1]!.ratio);
    }
    replay.couplingNm = NewtonMetres(clutch?.capacityNm ?? design.centreViscous * VISCOUS_FULL_RAD_S);
    // A centre's lock is the driver's to shut, and the runs leave it open; a part-time dog starts as the design has it.
    replay.locked = hasDog(design) && design.dogEngaged;
    replay.motorKw = 'motors' in power ? [design.motorKwF, design.motorKwR] : null;
    const { mode } = this.inputs;
    if (mode) frame.mode = mode;
    else delete frame.mode;
    frame.locked = replay.locked;
  }

  setView(view: ViewMode): void {
    this.view = view;
    this.model?.setView(view);
    this.fit();
  }

  setExplode(x: number): void {
    this.explode = x;
    this.model?.setExplode(x);
    this.showOverlays();
  }

  setOverlays(on: boolean): void {
    this.wanted = on;
    this.showOverlays();
  }

  /** A run is shown: its forces are drawn over the car. */
  setRunning(on: boolean): void {
    if (this.running === on) return;
    this.running = on;
    this.showOverlays();
  }

  /** No run is shown: nothing in the shafts lights up, and the car stands on the road the next run is for. */
  rest(ground: DrivelineGround): void {
    this.setRunning(false);
    restFrame(this.frame);
    (this.frame.grounds as DrivelineGround[]).fill(ground);
  }

  private showOverlays(): void {
    if (this.overlays) this.overlays.group.visible = this.wanted && this.running && this.explode <= APART;
  }

  /** On a phone the overlays take only the draw calls the model leaves; each view leaves another number. */
  private fit(): void {
    if (!this.phone || !this.model || !this.overlays) return;
    const { group } = this.overlays;
    this.model.group.remove(group);
    const calls = drawCalls(this.model.group);
    this.model.group.add(group);
    this.overlays.fit(overlayRoom(calls));
  }

  draw(): void {
    this.model?.update(this.frame);
    if (this.overlays?.group.visible) this.overlays.update(this.overlay);
  }

  /** Writes the torques of the shafts and puts them where the shafts are on the screen; `box` is the canvas's place in the labels' parent. */
  label(camera: THREE.Camera, box: { left: number; top: number; width: number; height: number }, write: boolean): void {
    const { overlays } = this;
    const shown = !!overlays?.group.visible && this.view !== 'solid';
    this.tags.forEach((tag, i) => {
      if (tag.hidden === shown) tag.hidden = !shown;
      if (!shown) return;
      const { at, torqueNm, id } = overlays!.labels[i]!;
      if (write) tag.textContent = t('{nm} Н·м', { nm: num(torqueNm) });
      overlays!.group.localToWorld(this.at.copy(at)).project(camera);
      // The labels of an axle's two halfshafts lean apart; a shaft along the car has its own under it.
      const [lean, rise] = id.endsWith('-left') ? [-85, -140] : id.endsWith('-right') ? [-15, -140] : [-50, 40];
      tag.style.transform = `translate(${(box.left + ((this.at.x + 1) / 2) * box.width).toFixed(1)}px, ${(box.top + ((1 - this.at.y) / 2) * box.height).toFixed(1)}px) translate(${lean}%, ${rise}%)`;
    });
  }

  /** Takes the model off the stage, and the floor back under everyone's feet: another page or section needs them. */
  hide(stage: Stage): void {
    stage.setGround({ y: 0 });
    if (this.model) {
      stage.release(this.model);
      this.model.dispose();
    }
    this.overlays?.dispose();
    this.labels.replaceChildren();
    this.tags = [];
    this.model = null;
    this.overlays = null;
    this.key = '';
  }
}
