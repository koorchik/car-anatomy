// The scenes that go by steps on the pages of a car with both axles driven (stage V7a): 'On ice' (`?s=ice`) and 'Low
// range' (`?s=low`). A step puts the page's car on its road and lets it go (awd-steps.ts); the dash lists the steps,
// tells what the one shown is about and what the running model has found so far. A step sets everything itself, the car's
// device too, so the page's own panel stands aside while such a scene is on (SceneHost.setup is not read here).

import { buildTwoAxleDrive } from '../../../data/driveline-drive.ts';
import type { SceneId } from '../../../data/drive-layouts.ts';
import { awdOverlay, awdPose } from '../../../drive-layout/awd-flow.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { PeakSlip } from '../../../drive-layout/overlay-frame.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { AWD_RIG_RPM, AwdRig, type AwdReadings } from '../../../drivetrain/awd-rig.ts';
import { mapValue } from '../../../engine/torque-map.ts';
import { t } from '../../../i18n/t.ts';
import { KMH_PER_MPS, RAD_S_PER_RPM, type Seconds } from '../../../shared/units.ts';
import { addressOf } from '../../../shell/routes.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import type { Shoe } from '../../../tyres/shoes.ts';
import { G } from '../../../vehicle/constants.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { num } from '../words.ts';
import { fourFiguresHtml, writeFourFigures, type FourFigures } from './awd-figures.ts';
import { applyAwdScene, EDL, stepsOf, type AwdDemoControls, type AwdDemoStep } from './awd-steps.ts';
import { FIGURES_EVERY, READABLE } from './flow-scene.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { mountTyreControl, tyreControlHtml, writeTyreControl } from './tyre-control.ts';
import { voiceColumn } from './voice.ts';

/** The page that opens a differential itself: these scenes only remind of what follows from it. */
const DIFFERENTIAL = addressOf({ section: 'gearboxes', page: 'catalogue', path: ['differential'], query: {} });
/** The longest stretch of the car's time one frame steps, s: a slow machine then plays the step slower and stays usable. */
const MAX_STEP_S = 1 / 15;

export class StepsScene implements LayoutScene {
  readonly id: SceneId;
  /** The steps last ten seconds or so of the car's time. */
  readonly opens = 'real' as const;
  readonly bySteps = true;
  readonly shoes: boolean;
  private readonly p: string;
  private host!: SceneHost;
  private action!: ActionColumn;
  private rig!: AwdRig;
  private peak!: PeakSlip;
  private fullW = 1;
  private steps: AwdDemoStep[] = [];
  private at = 0;
  private readonly pose = newDrivelineFrame();
  private readings!: AwdReadings;
  private figuresOf!: FourFigures;
  private since = Number.POSITIVE_INFINITY;
  private controls!: AwdDemoControls;

  /** `p` starts the ids of this scene's elements. */
  constructor(id: SceneId, p: string) {
    this.id = id;
    this.shoes = id === 'ice';
    this.p = p;
  }

  dash(): string {
    const { p } = this;
    return `${actionColumnHtml({ id: `${p}-action`, label: t('Їхати'), primaryId: `${p}-go`, more: [{ id: `${p}-restart`, label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dla-steps">
      <h4>${t('Кроки')}</h4>
      <div class="dla-step-list" id="${p}-steps" role="group" aria-label="${t('Кроки')}"></div>
    </section>
    <section class="dash-col dla-told" tabindex="0">
      <h4><span id="${p}-title"></span><span class="dla-speed" id="${p}-speed"></span></h4>
      <p class="dla-text" id="${p}-text"></p>
      <p class="dla-result" id="${p}-result" role="status"></p>
      ${this.id === 'ice' ? `<p class="dl-note">${t('Вільний міст дає обом колесам момент слабшого.')} <a href="${DIFFERENTIAL}">${t('Як працює сам диференціал')}</a></p>` : ''}
    </section>`;
  }

  figures(): string {
    return fourFiguresHtml(this.p);
  }

  mount(host: SceneHost): void {
    this.host = host;
    const { p } = this;
    this.action = host.voice.join(host.el(`${p}-action`), { primary: () => this.toggle() });
    if (this.id === 'ice') mountTyreControl(host, p);
    host.el(`${p}-restart`).addEventListener('click', () => this.play(this.at));
    host.el(`${p}-steps`).addEventListener('click', (event) => {
      const step = (event.target as HTMLElement).closest<HTMLElement>('button[data-step]')?.dataset.step;
      if (step !== undefined) this.play(Number(step));
    });
  }

  enter(): void {
    const { records } = this.host;
    const { car } = records;
    this.rig = new AwdRig({ build: (o) => buildTwoAxleDrive(car.id, o) });
    const { ad } = this.rig;
    this.peak = new PeakSlip(ad.tyre.set);
    this.fullW = mapValue(ad.map, ad.map.wotNm, AWD_RIG_RPM) * AWD_RIG_RPM * RAD_S_PER_RPM;
    this.readings = this.rig.readings();
    this.figuresOf = { frontN: 0, rearN: 0, restFrontN: 0, restRearN: 0, frontNm: 0, rearNm: 0, frontOmega: 0, rearOmega: 0, couplingNm: 0, slip: this.readings.slip, hubRatio: ad.rear.hubRatio ?? 1 };
    // Every change of a step starts the car again from rest, as the demonstration always did.
    const again = (change: () => void): void => {
      this.rig.restart();
      change();
      this.rig.go(true);
    };
    this.controls = {
      setMode: (mode, openAxles = false) => {
        this.rig.setMode(mode, openAxles);
        again(() => {});
      },
      setRange: (range) => again(() => this.rig.setRange(range)),
      setEdl: (on) => again(() => this.rig.setBrakeControl(on ? EDL : null)),
      setGear: (gear) => again(() => this.rig.setGear(gear)),
      setRearLock: (on) => again(() => this.rig.setRearLock(on)),
    };
    this.steps = this.stepsNow();
    this.host.el(`${this.p}-steps`).innerHTML = this.steps.map((s, i) => `<button type="button" class="chip" data-step="${i}" aria-pressed="false">${i + 1}. ${s.title}</button>`).join('');
    this.play(0);
    // With less motion asked for, the car waits on its brakes for 'Go'.
    if (this.host.ctx.time.calm) this.rig.go(false);
  }

  leave(): void {
    this.rig.go(false);
  }

  /** The rig, for checks in the browser. */
  get flow(): AwdRig {
    return this.rig;
  }

  /** The page's panel sets nothing here but the tyres: the step starts again on them, on the hill they are worked out for. */
  edited(was: DrivelineSetup): void {
    if (this.id === 'ice' && (was.tyre ?? 'weather') !== this.tyre) this.play(this.at);
  }

  panel(): string {
    return this.id === 'ice' ? tyreControlHtml(this.p) : '';
  }

  toggle(): void {
    // A finished step or a standing car starts the step again: its result is read from the start.
    if (this.rig.isGoing) this.rig.go(false);
    else this.play(this.at);
    this.write();
  }

  /** 'On ice' plays on the tyres chosen in its panel, 'Low range' on those of the car. */
  private get tyre(): Shoe {
    return this.id === 'ice' ? (this.host.setup.tyre ?? 'weather') : 'weather';
  }

  private stepsNow(): AwdDemoStep[] {
    return stepsOf(this.host.page.id, this.id, (id) => buildTwoAxleDrive(id), this.tyre, this.host.records.car.id);
  }

  private play(step: number): void {
    this.at = step;
    this.steps = this.stepsNow();
    applyAwdScene(this.rig, this.steps[step]!.scene, this.tyre);
    this.since = Number.POSITIVE_INFINITY;
    this.write();
  }

  time(): TimeCapabilities {
    return {
      modes: ['real', 'readable', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  frame(dt: number): void {
    const { host, rig } = this;
    const { time } = host.ctx;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (dt > 0) rig.advance(Math.min(MAX_STEP_S, dt * factor) as Seconds);
    host.voice.rig(rig.veh, factor);
    const { stage } = host;
    this.draw();
    stage.draw(this.pose);
    // The result line watches for moments of the run (when the front axle broke loose), so it reads every frame.
    rig.readings(this.readings);
    const step = this.steps[this.at]!;
    const { brakes } = rig;
    const words = step.result({ rig: rig.isGoing ? this.readings : null, wheelNm: rig.veh.bus.driveNm, car: host.records.car.id, ...(brakes ? { brakes: { torque: brakes.torque, heatJ: brakes.heatJ } } : {}) }, this.controls);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    // The line often begins with a list whose items are lower case.
    if (words) host.put(`${this.p}-result`, words[0]!.toUpperCase() + words.slice(1));
    this.write();
    this.writeFigures();
  }

  private draw(): void {
    const { rig, pose } = this;
    const { stage } = this.host;
    awdPose(rig, pose);
    awdOverlay(rig, this.peak, stage.props, stage.overlay);
    const { bus } = rig.veh;
    const glow = pose.glowWheels as number[];
    const share = (w: number, full: number): number => Math.min(1, Math.abs(w) / full);
    for (let k = 0; k < 4; k++) glow[k] = share(bus.driveNm[k]! * bus.omega[k]!, this.fullW / 2);
    const r = this.readings;
    pose.glowFront = share(r.frontShaftNm * r.frontOmega, this.fullW);
    pose.glowRear = share(r.rearShaftNm * r.rearOmega, this.fullW);
    const devices = (pose.devices ??= [null, null]) as unknown as Array<'open' | 'locked' | null>;
    // Null: the car's own; the diagonal lift opens both.
    devices[0] = devices[1] = rig.openAxles ? 'open' : null;
    if (rig.rearLock) devices[1] = 'locked';
  }

  // ---- What the page says ----

  private write(): void {
    const { host, rig, p } = this;
    const step = this.steps[this.at]!;
    if (this.id === 'ice') writeTyreControl(host, p, 'ice');
    host.put(`${p}-title`, step.title);
    host.put(`${p}-text`, step.text);
    for (const button of host.el(`${p}-steps`).querySelectorAll<HTMLElement>('button[data-step]')) button.setAttribute('aria-pressed', String(Number(button.dataset.step) === this.at));
    this.action.setLabel(rig.isGoing ? t('Стоп') : t('Їхати'), rig.isGoing);
    this.action.setStatus(rig.isGoing ? (rig.grade > 0 ? t('Ухил {n} %', { n: num(100 * rig.grade, 1) }) : t('Рівна дорога')) : t('Стоїть на гальмах'));
  }

  private writeFigures(): void {
    const { host, rig, readings: r, figuresOf: f, p } = this;
    host.stage.caption();
    const loads = rig.chassis.axleLoads();
    const weight = rig.massKg * G;
    f.frontN = Math.max(0, loads.front);
    f.rearN = Math.max(0, loads.rear);
    f.restFrontN = weight * rig.chassis.spec.frontShare;
    f.restRearN = weight - f.restFrontN;
    f.frontNm = r.frontShaftNm;
    f.rearNm = r.rearShaftNm;
    f.frontOmega = r.frontOmega;
    f.rearOmega = r.rearOmega;
    f.couplingNm = r.couplingNm;
    writeFourFigures(host, p, f, rig.mode, host.stage.overlay, this.pose.grounds);
    host.put(`${p}-speed`, t('{v} км/год', { v: num(KMH_PER_MPS * r.v, 1) }));
  }
}
