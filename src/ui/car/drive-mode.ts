// «The drive» on the straight (stage C6a; the whole-car plan, «the drive live»): the car of a build on the road, its
// engine on the shared Drive and the whole car as the load on the crank (VehicleLoad on the whole chassis,
// road-chassis.ts). The audio thread steps it while the sound is on and the main-thread copy otherwise; Drive hands
// the car's state between them, so a mute mid-launch goes on from the same speed.
//
// The drive takes a build (the owner's amendment of 2026-11-13): a ready car is the build with only its donor, so
// `#/car/<car>?m=drive` and `#/car/designer/<code>?m=drive` open the same drive, and the picker on the caption offers
// every ready car and «My build». The engine, the gearbox, the final drive, the tyres, the mass and the oil are those
// the car builder computes for the build (src/car-designer/drive.ts).
//
// The visitor has the pedals, the clutch and the lever (the lift's keys and dash); the automatic driver holds the
// steering. «0–100–0» (L) hands the pedals to the straight's run (launch-driver.ts): the quasi-static protocol of the
// builder's 0–100 km/h with the real engine, then the brakes at the ideal ABS limit. The dash shows 0–100 km/h from a
// standstill and 100–0 km/h with its distance as the load's stopwatch times them (straight-clock.ts).
//
// The 3D: the road runs under the car (road-model.ts) while the car leans on its springs, its wheels spin and travel.

import * as THREE from 'three';
import type { Drive } from '../../audio/drive.ts';
import { factoryBuild, type CarBuild } from '../../car-designer/build.ts';
import { decodeBuild } from '../../car-designer/codec.ts';
import { driveSteps, type DriveBuild } from '../../car-designer/drive.ts';
import { resolveBuild } from '../../car-designer/resolve.ts';
import { driveRoute } from '../../car-designer/routes.ts';
import { keepBuild, keptBuild } from '../../car-designer/store.ts';
import { carById } from '../../data/cars.ts';
import { DrivePose } from '../../drivetrain/drive-pose.ts';
import { clampPedal } from '../../drivetrain/elements.ts';
import type { TablePose } from '../../drivetrain/table-drive.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarAssembly, CarFrame } from '../../scene/car/assembly.ts';
import { RoadModel } from '../../scene/car/road-model.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { SectionContext } from '../../shell/section.ts';
import type { LaunchPhase } from '../../vehicle/launch-driver.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import { ignitionHtml, Ignition } from '../widgets/ignition.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { Tacho } from '../widgets/tacho.ts';
import { escapeHtml } from './article.ts';
import { driveKeys, DRIVE_KEY_CONTEXT } from './drive-keys.ts';
import { OVERVIEW_CARS } from './overview-cars.ts';
import '../engines/engines.css';

/** The brake pedal and its key ease toward floored, and how fast, 1/s. */
const BRAKE_RATE = 6;
/** The clutch's key and pedal: as on the lift (lift-mode.ts) [estimate]. */
const CLUTCH_DOWN_RATE = 8;
const CLUTCH_UP_RATE = 0.6;
/** How hard the engine shakes in its mounts in the car, of the engine page's [estimate]. */
const ENGINE_SHAKE = 0.3;
/** The caption's height the stage keeps clear on a phone, px. */
const PHONE_CAPTION_PX = 120;

const SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6c1.5 1.6 1.5 4.4 0 6M14.2 3.8c2.8 3 2.8 7.4 0 10.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6.5l4 5M16 6.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v: number, digits = 0): string => FORMATS[digits]!.format(v);

/** What the drive shows: a ready car of the overview, or the visitor's build from a link or from memory. */
export type DriveChoice = { kind: 'car'; id: string } | { kind: 'build'; build: CarBuild };

/** A ready car's choice. */
export const carChoice = (id: string): DriveChoice => ({ kind: 'car', id });

/** The choice of a link's code; null when it is no build, or a build on a donor the drive cannot show (`donors`). */
export function linkChoice(code: string, donors: readonly string[]): DriveChoice | null {
  const build = decodeBuild(code);
  return build && donors.includes(build.donor) ? { kind: 'build', build } : null;
}

/** The build a choice drives. */
export const choiceBuild = (c: DriveChoice): CarBuild => (c.kind === 'car' ? factoryBuild(c.id) : c.build);

/** The visitor's build kept by the builder, if any, judged as a link from someone else is (resolveBuild). */
export function storedBuild(): CarBuild | null {
  const kept = keptBuild();
  return kept ? resolveBuild(kept) : null;
}

/** The route of a choice's drive. */
export const driveTarget = (c: DriveChoice): RouteTarget =>
  c.kind === 'car'
    ? { section: 'car', page: 'overview', path: [c.id], query: { m: 'drive' } }
    : driveRoute(c.build);

/** The build's drive in portions over frames, so the page does not stall on the builder's evaluation. */
export async function prepareDrive(build: CarBuild): Promise<DriveBuild> {
  const steps = driveSteps(build);
  let started = performance.now();
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (performance.now() - started > 12) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      started = performance.now();
    }
  }
}

const dashHtml = (): string => `<section class="control-col lift-control" id="drive-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="drive-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SOUND_ON}</button>
        <input type="range" id="drive-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap lift-tacho" id="drive-tacho"></section>
    <section class="lift-speedo">
      <p class="lift-kmh"><b id="drive-kmh">0</b> <span>${t('км/год')}</span></p>
      <p class="lift-gear-now" aria-live="polite"><span>${t('Передача')}</span> <b id="drive-gear-now">N</b></p>
    </section>
    <section class="pedal-col lift-pedals" id="drive-pedals">
      <div class="pedal lift-clutch" id="drive-clutch" role="slider" tabindex="0" aria-label="${t('Педаль зчеплення')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="pedal-fill" id="drive-clutch-fill"></div>
        <div class="pedal-text">${t('Зчеплення')}<small id="drive-clutch-key">${t('авто')}</small></div>
      </div>${pedalHtml()}
      <div class="pedal lift-brake" id="drive-brake" role="slider" tabindex="0" aria-label="${t('Педаль гальма')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="pedal-fill" id="drive-brake-fill"></div>
        <div class="pedal-text">${t('Гальма')}<small>B</small></div>
      </div>
    </section>
    <section class="lift-gears-col">
      <div class="lift-gears" role="group" aria-label="${t('Передача')}" id="drive-gears"></div>
      <div class="lift-buttons">
        <button class="btn primary drive-launch" id="drive-launch" type="button" aria-pressed="false">${t('Розгін 0–100–0')} <kbd>L</kbd></button>
        <button class="btn lift-auto-clutch" id="drive-auto-clutch" type="button" aria-pressed="true">${t('Автозчеплення')}</button>
      </div>
      <dl class="lift-wheels drive-figures">
        <div><dt>0–100 ${t('км/год')}</dt><dd id="drive-to100">—</dd></div>
        <div><dt>100–0 ${t('км/год')}</dt><dd id="drive-stop">—</dd></div>
      </dl>
    </section>`;

const captionHtml = (): string => `<section class="lift-caption drive-caption" id="drive-caption" hidden aria-live="polite">
    <h2>${t('Їзда: пряма')}</h2>
    <label class="drive-pick"><span>${t('Авто й збірки')}</span> <select id="drive-pick"></select></label>
    <p id="drive-caption-text"></p>
    <p class="drive-note" id="drive-note"></p>
  </section>`;

export class DriveMode {
  private readonly ctx: SectionContext;
  private readonly dash: HTMLElement[];
  private readonly caption: HTMLElement;
  /** The elements $ found, so a frame does not search the page again. */
  private readonly found = new Map<string, HTMLElement>();
  private readonly tacho = new Tacho();
  private readonly pedal: Pedal;
  private readonly ignition: Ignition;
  private model: CarAssembly | null = null;
  private drive: DriveBuild | null = null;
  private choice: DriveChoice | null = null;
  private pose: DrivePose | null = null;
  private road: RoadModel | null = null;
  private starting = false;
  private volume = 0.8;
  private muted = false;
  private pausedForMute = false;
  private brakePointer = false;
  private brakeKey = false;
  private brakeValue = 0;
  private brakeSent = -1;
  private brakeFilled = -1;
  private autoClutch = true;
  private clutchKey = false;
  private clutchPointer = false;
  private clutchValue = 0;
  private clutchSent = -1;
  private clutchFilled = -1;
  /** The body's pose when it came on the road: the 3D draws the car at rest, so it moves by the change from there. */
  private rest: { heave: number; roll: number; pitch: number } | null = null;
  /** The centre of mass in the car's scene frame (front axle at the origin), and a scratch vector. */
  private readonly cg = new THREE.Vector3();
  private readonly turned = new THREE.Vector3();
  private shown = { kmh: '', gear: '', caption: '', pressed: '', to100: '', stop: '', launch: '' };
  private readonly shownPose: TablePose = { angles: [], sleeves: {}, meshPower: [] };

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
    const { slots } = ctx;
    const before = slots.dash.parent.children.length;
    slots.dash.add(dashHtml());
    this.dash = [...slots.dash.parent.children].slice(before) as HTMLElement[];
    slots.status.add(captionHtml());
    this.caption = slots.status.parent.querySelector<HTMLElement>('#drive-caption')!;
    this.$('drive-tacho').append(this.tacho.element);
    this.ignition = new Ignition(this.$('drive-control'), () => void this.toggleIgnition());
    this.pedal = new Pedal(this.$('drive-pedals'), {
      setThrottle: (value) => this.engineDrive?.setPedal(value),
      press: () => void this.pressThrottle(),
    });
    this.listen();
    ctx.keys.bind(
      DRIVE_KEY_CONTEXT,
      driveKeys({
        gas: (on) => this.pedal.holdKey(on),
        ignition: () => void this.toggleIgnition(),
        mute: () => this.setMuted(!this.muted),
        gear: (name) => this.gear(name),
        brake: (on) => (this.brakeKey = on),
        clutch: (on) => this.holdClutch(on, 'key'),
        launch: () => void this.launch(),
      }),
    );
    this.show(false);
  }

  get on(): boolean {
    return this.model !== null;
  }

  /** The choice on the road now. */
  get current(): DriveChoice | null {
    return this.choice;
  }

  private get engineDrive(): Drive | null {
    return this.model && this.drive ? this.ctx.audio.drive(this.drive.engine) : null;
  }

  /** An element of the mode's own, found in its dash and caption even while they are out of the page (show). */
  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    const known = this.found.get(id);
    if (known) return known as T;
    for (const root of [...this.dash, this.caption]) {
      const el = root.id === id ? root : root.querySelector<HTMLElement>(`#${id}`);
      if (el) {
        this.found.set(id, el);
        return el as T;
      }
    }
    throw new Error(`drive: no #${id}`);
  }

  private listen(): void {
    this.$('drive-gears').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-gear]');
      if (button) this.gear(button.dataset.gear!);
    });
    this.$('drive-launch').addEventListener('click', () => void this.launch());
    this.$('drive-auto-clutch').addEventListener('click', () => this.setAutoClutch(!this.autoClutch));
    this.$<HTMLSelectElement>('drive-pick').addEventListener('change', (event) => {
      const value = (event.target as HTMLSelectElement).value;
      const build = value === 'build' ? storedBuild() : null;
      const choice: DriveChoice | null = value === 'build' ? (build ? { kind: 'build', build } : null) : { kind: 'car', id: value };
      if (choice) this.ctx.router.push(driveTarget(choice));
    });
    const clutch = this.$('drive-clutch');
    clutch.addEventListener('pointerdown', (event) => {
      clutch.setPointerCapture(event.pointerId);
      this.holdClutch(true, 'pointer');
    });
    const letClutchUp = (): void => this.holdClutch(false, 'pointer');
    clutch.addEventListener('pointerup', letClutchUp);
    clutch.addEventListener('pointercancel', letClutchUp);
    this.$<HTMLInputElement>('drive-volume').addEventListener('input', (event) => {
      this.volume = Number((event.target as HTMLInputElement).value);
      this.setMuted(this.volume === 0);
    });
    this.$('drive-mute').addEventListener('click', () => this.setMuted(!this.muted));
    const brake = this.$('drive-brake');
    brake.addEventListener('pointerdown', (event) => {
      brake.setPointerCapture(event.pointerId);
      this.brakePointer = true;
    });
    const release = (): void => {
      this.brakePointer = false;
    };
    brake.addEventListener('pointerup', release);
    brake.addEventListener('pointercancel', release);
    window.addEventListener('blur', () => {
      this.brakePointer = this.brakeKey = this.clutchPointer = this.clutchKey = false;
    });
  }

  /**
   * Puts the car of `model` on the straight with the drive of its build: the engine on the Drive, the car on its crank.
   * `fellBack`: the address asked for a build the drive cannot take, and this is the first car's drive instead.
   */
  enter(model: CarAssembly, drive: DriveBuild, choice: DriveChoice, fellBack = false): void {
    if (this.model) this.leave();
    this.model = model;
    this.drive = drive;
    this.choice = choice;
    // A build's drive keeps it as the builder does a build it opens, so «My build» and the builder find it again.
    if (choice.kind === 'build') keepBuild(choice.build);
    this.pose = new DrivePose(drive.cd.box, drive.spec.drivetrain);
    const { audio, stage, keys } = this.ctx;
    audio.resume();
    const engineDrive = audio.drive(drive.engine);
    engineDrive.setEngine(drive.engine);
    engineDrive.setTorqueMap(drive.map);
    engineDrive.setLoad(drive.spec);
    this.syncSound();
    this.tacho.configure(drive.engine.spec.redlineRpm);
    this.road = new RoadModel();
    // The road goes on the scene itself, not among the stage's extras, so the framing stays the car's.
    stage.scene.add(this.road.group);
    this.rest = null;
    const chassis = drive.spec.chassis.kind === 'road' ? drive.spec.chassis.core.chassis : null;
    // Scene frame (car-frame.ts): x the car's left, y up, z forward, 10 units a metre; the centre of mass lies `a`
    // behind the front axle at its height.
    this.cg.set(0, (chassis?.cgHeightM ?? 0) * 10, -(chassis?.a ?? 0) * 10);
    this.brakeSent = this.brakeFilled = -1;
    this.brakeValue = 0;
    this.shown = { kmh: '', gear: '', caption: '', pressed: '', to100: '', stop: '', launch: '' };
    this.$('drive-gears').innerHTML = ['R', 'N', ...drive.spec.control.gears.map((g) => g.name).filter((n) => n !== 'R')]
      .map((name) => `<button class="btn" type="button" data-gear="${escapeHtml(name)}" aria-pressed="false">${escapeHtml(name)}</button>`)
      .join('');
    this.autoClutch = true;
    this.clutchKey = this.clutchPointer = false;
    this.clutchValue = 0;
    this.clutchSent = this.clutchFilled = -1;
    this.drawAutoClutch();
    this.drawPicker();
    this.$('drive-note').textContent = `${fellBack ? `${t('Цю збірку поки не можна повести, тому їде {car}.', { car: drive.perf.donor.name })} ` : ''}${this.noteText()}`;
    keys.use([DRIVE_KEY_CONTEXT, 'car']);
    this.show(true);
  }

  /** Off the road: the car stands on the overview's floor again, the engine quiet. */
  leave(): void {
    const model = this.model;
    if (!model) return;
    const drive = this.engineDrive!;
    this.pedal.reset();
    drive.setLoad(null);
    drive.setTorqueMap(null);
    drive.stop();
    if (this.pausedForMute) {
      this.pausedForMute = false;
      drive.pause(false);
    }
    this.ignition.show(false);
    model.group.position.set(0, 0, 0);
    model.group.rotation.set(0, 0, 0);
    if (this.road) {
      this.road.group.removeFromParent();
      this.road.dispose();
      this.road = null;
    }
    this.model = null;
    this.drive = null;
    this.pose = null;
    this.brakeKey = this.brakePointer = this.clutchKey = this.clutchPointer = false;
    this.ctx.keys.use(['car']);
    this.show(false);
  }

  dashHeight(small: boolean): number {
    return this.on ? (small ? 214 + PHONE_CAPTION_PX : 168) : 0;
  }

  /** The picker: every ready car and «My build», the one on the road selected. */
  private drawPicker(): void {
    const select = this.$<HTMLSelectElement>('drive-pick');
    const mine = this.choice?.kind === 'build' ? this.choice.build : storedBuild();
    const cars = OVERVIEW_CARS.map((id) => `<option value="${escapeHtml(id)}">${escapeHtml(carById(id)!.name)}</option>`).join('');
    select.innerHTML = `${cars}<option value="build"${mine ? '' : ' disabled'}>${t('Моя збірка')}</option>`;
    select.value = this.choice?.kind === 'car' ? this.choice.id : 'build';
  }

  /** What the build is, in a line: a ready car says nothing, a build names its donor and engine. */
  private noteText(): string {
    const d = this.drive!;
    const perf = d.perf;
    const base = t('Кермо тримає водій-автомат. 0–100 за моделлю конструктора: {qs} с.', { qs: perf.zeroTo100S === null ? '—' : num(perf.zeroTo100S, 2) });
    if (this.choice?.kind !== 'build') return base;
    return `${t('Збірка: {donor} з двигуном {engine}, {mass} кг.', { donor: perf.donor.name, engine: perf.engine.name, mass: num(perf.massKg) })} ${base}`;
  }

  gear(name: string): void {
    const spec = this.drive?.spec;
    if (!spec || (name !== 'N' && !spec.control.gears.some((g) => g.name === name))) return;
    this.engineDrive?.loadCommand({ kind: 'vehicle', action: 'gear', gear: name });
  }

  /** The straight's run from a standstill; pressed again during the run, it gives the car back. */
  private async launch(): Promise<void> {
    const drive = this.engineDrive;
    if (!drive) return;
    const v = drive.snapshot().vehicle;
    if (v?.launch && v.launch !== 'off') {
      drive.loadCommand({ kind: 'vehicle', action: 'launch', on: false });
      return;
    }
    if (v && Math.abs(v.speed) > 0.1) {
      this.$('drive-caption-text').textContent = t('Розгін починається з місця: зупиніть авто (B).');
      return;
    }
    const state = drive.snapshot().state;
    if (state !== 'running' && state !== 'cranking') {
      await this.toggleIgnition();
      // The engine settles at idle before the launch.
      await new Promise((resolve) => setTimeout(resolve, 900));
      if (this.engineDrive !== drive) return;
    }
    this.pedal.reset();
    this.brakeSent = -1;
    // The run gives the car back with the auto clutch on (launch-driver.ts): the dash says so from the start.
    this.autoClutch = true;
    this.clutchKey = this.clutchPointer = false;
    this.clutchSent = -1;
    this.drawAutoClutch();
    drive.loadCommand({ kind: 'vehicle', action: 'launch', on: true });
  }

  private setAutoClutch(on: boolean): void {
    if (!this.drive || on === this.autoClutch) return;
    if (!on) {
      const f = this.engineDrive?.snapshot().vehicle;
      this.clutchValue = Math.max(this.clutchValue, f ? clampPedal(f.clutch) : 0);
    }
    this.autoClutch = on;
    this.clutchSent = -1;
    this.engineDrive?.loadCommand({ kind: 'vehicle', action: 'autoClutch', on });
    this.drawAutoClutch();
  }

  private drawAutoClutch(): void {
    this.$('drive-auto-clutch').setAttribute('aria-pressed', String(this.autoClutch));
    this.$('drive-clutch-key').textContent = this.autoClutch ? t('авто') : 'C';
  }

  private holdClutch(on: boolean, by: 'key' | 'pointer'): void {
    if (on) this.setAutoClutch(false);
    if (by === 'key') this.clutchKey = on;
    else this.clutchPointer = on;
  }

  private sendClutch(dt: number, drive: Drive): void {
    if (this.clutchKey || this.clutchPointer) this.clutchValue += (1 - this.clutchValue) * Math.min(1, CLUTCH_DOWN_RATE * dt);
    else this.clutchValue = Math.max(0, this.clutchValue - CLUTCH_UP_RATE * dt);
    if (this.autoClutch) return;
    const pedal = Math.round(this.clutchValue * 100) / 100;
    if (pedal === this.clutchSent) return;
    this.clutchSent = pedal;
    drive.loadCommand({ kind: 'vehicle', action: 'clutch', pedal });
    this.fillClutch(pedal);
  }

  private fillClutch(value: number): void {
    const pct = Math.round(value * 100);
    if (pct === this.clutchFilled) return;
    this.clutchFilled = pct;
    this.$('drive-clutch-fill').style.height = `${pct}%`;
    this.$('drive-clutch').setAttribute('aria-valuenow', String(pct));
  }

  private setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncSound();
  }

  /** The volume and the mute; muted, the audio thread stops and the main-thread copy steps the car on. */
  private syncSound(): void {
    const drive = this.engineDrive;
    if (!drive) return;
    drive.setVolume(this.volume, this.muted);
    if (this.muted !== this.pausedForMute) {
      this.pausedForMute = this.muted;
      drive.pause(this.muted);
    }
    const button = this.$('drive-mute');
    button.innerHTML = this.muted ? SOUND_OFF : SOUND_ON;
    button.setAttribute('aria-pressed', String(this.muted));
    button.setAttribute('aria-label', this.muted ? t('Увімкнути звук') : t('Вимкнути звук'));
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.engineDrive;
    if (!drive) return;
    const state = drive.snapshot().state;
    if (state === 'running' || state === 'cranking') {
      drive.stop();
      this.ignition.show(false);
      return;
    }
    this.starting = true;
    this.ignition.show(true);
    await drive.ensureAudio();
    if (this.engineDrive !== drive) return;
    drive.start();
    this.starting = false;
  }

  private async pressThrottle(): Promise<void> {
    const state = this.engineDrive?.snapshot().state;
    if (state === 'off' || state === 'stopping') await this.toggleIgnition();
  }

  /** The drive's frame: the pedals sent, the dash drawn, the car posed on the road and written into `frame`. */
  frame(dt: number, frame: CarFrame): void {
    const model = this.model;
    const drive = this.engineDrive;
    if (!model || !drive || !this.drive || !this.pose) return;
    this.pedal.frame(dt);
    const pressed = this.brakePointer || this.brakeKey;
    this.brakeValue += ((pressed ? 1 : 0) - this.brakeValue) * Math.min(1, BRAKE_RATE * dt);
    if (this.brakeValue < 0.005) this.brakeValue = 0;
    const brake = Math.round(this.brakeValue * 100) / 100;
    if (brake !== this.brakeSent) {
      this.brakeSent = brake;
      drive.loadCommand({ kind: 'vehicle', action: 'brake', value: brake });
    }
    this.sendClutch(dt, drive);

    const snap = this.ctx.audio.snapshot;
    const v = snap?.vehicle;
    if (!snap || !v) return;
    const spec = this.drive.engine.spec;
    const running = snap.state === 'running' || snap.state === 'cranking';
    this.tacho.update(snap.rpm, running && snap.fuelCut && snap.rpm > spec.redlineRpm - 200);
    if (running !== this.ignition.on && !this.starting) this.ignition.show(running);
    if (this.autoClutch) this.fillClutch(1 - v.clutch);
    const shownBrake = Math.round(v.brake * 100);
    if (shownBrake !== this.brakeFilled) {
      this.brakeFilled = shownBrake;
      this.$('drive-brake-fill').style.height = `${shownBrake}%`;
      this.$('drive-brake').setAttribute('aria-valuenow', String(shownBrake));
    }
    const st = v.straight;
    const known = (x: number | undefined): number | null => (x === undefined || Number.isNaN(x) ? null : x);
    this.drawDash(v, running, known(st?.to100), known(st?.stopS), known(st?.stopM));

    const pose = this.pose.update(v, dt);
    const e = frame.engine;
    e.theta = snap.angle;
    e.rpm = snap.rpm;
    e.load = snap.load;
    e.fuelCut = snap.fuelCut;
    e.running = running;
    e.boost = snap.boost;
    e.dt = dt;
    e.held = false;
    e.shake = ENGINE_SHAKE;
    e.valves = snap.valves;
    const shown = this.shownPose;
    shown.angles = pose.angles;
    shown.sleeves = pose.sleeves;
    shown.meshPower = pose.meshPower;
    frame.gearbox = shown;
    const { front, rear } = frame.chassis;
    front.spin[0] = v.wheelAngle[FL]!;
    front.spin[1] = v.wheelAngle[FR]!;
    rear.spin[0] = v.wheelAngle[RL]!;
    rear.spin[1] = v.wheelAngle[RR]!;
    const body = v.body;
    if (body) {
      front.travel[0] = body.travel[FL]!;
      front.travel[1] = body.travel[FR]!;
      rear.travel[0] = body.travel[RL]!;
      rear.travel[1] = body.travel[RR]!;
      // The whole car leans and rises with its body (small angles) about its centre of mass, not about the front axle
      // where the car's frame starts, the wheels kept on the road by their travel.
      const rest = (this.rest ??= { heave: body.heave, roll: body.roll, pitch: body.pitch });
      const group = model.group;
      group.rotation.set(body.pitch - rest.pitch, body.yaw, body.roll - rest.roll, 'YXZ');
      this.turned.copy(this.cg).applyEuler(group.rotation);
      group.position.copy(this.cg).sub(this.turned);
      group.position.y += (body.heave - rest.heave) * 10;
      this.road?.setDistance(body.x, body.y);
    }
  }

  private drawDash(v: VehicleFrame, running: boolean, to100: number | null, stopS: number | null, stopM: number | null): void {
    const s = this.shown;
    const set = (id: string, key: keyof typeof s, text: string): void => {
      if (s[key] === text) return;
      s[key] = text;
      this.$(id).textContent = text;
    };
    set('drive-kmh', 'kmh', num(Math.abs(v.speed) * 3.6));
    set('drive-gear-now', 'gear', v.gear === v.selected ? v.gear : `${v.gear}→${v.selected}`);
    set('drive-to100', 'to100', to100 === null ? '—' : t('{s} с', { s: num(to100, 2) }));
    set('drive-stop', 'stop', stopS === null || stopM === null ? '—' : t('{s} с, {m} м', { s: num(stopS, 2), m: num(stopM, 1) }));
    if (v.selected !== s.pressed) {
      s.pressed = v.selected;
      for (const b of this.$('drive-gears').querySelectorAll<HTMLButtonElement>('button[data-gear]')) b.setAttribute('aria-pressed', String(b.dataset.gear === v.selected));
    }
    const phase = v.launch ?? 'off';
    if (phase !== s.launch) {
      s.launch = phase;
      this.$('drive-launch').setAttribute('aria-pressed', String(phase !== 'off'));
    }
    set('drive-caption-text', 'caption', this.captionText(v, phase, running));
  }

  private captionText(v: VehicleFrame, phase: LaunchPhase, running: boolean): string {
    switch (phase) {
      case 'rev':
      case 'launch':
        return t('Старт: газ до підлоги, але двигун дає не більше моменту, ніж беруть шини, а зчеплення пробуксовує й тримає оберти, поки первинний вал їх не наздожене.');
      case 'drive':
        return t('Повний газ: момент обмежує зчеплення шин із дорогою, а на нижчих передачах ще й те, що треба розкрутити двигун, вали й колеса.');
      case 'lift':
      case 'shift':
      case 'close':
        return t('Перемикання на межі обертів: газ знято, зчеплення розімкнене, синхронізатор вирівнює оберти, і за {pause} с тяга повертається.', {
          pause: num(this.drive!.spec.launch?.gears[0]?.pauseS ?? 0.25, 2),
        });
      case 'brake':
        return t('Гальмування з 105 км/год (або з найвищої швидкості збірки, якщо вона менша): гальма тримають кожне колесо на межі зчеплення шини, як ідеальна ABS. Справжньої ABS у моделі немає.');
      case 'off':
        break;
    }
    if (Math.abs(v.speed) < 0.15 && v.gear === 'N') {
      return running
        ? t('Авто стоїть на прямій. Увімкніть першу (1) і тисніть газ (пробіл), або натисніть «Розгін 0–100–0» (L), і водій проїде сам.')
        : t('Авто стоїть на старті прямої. Заведіть двигун (S), увімкніть першу (1) і тисніть газ (пробіл), або натисніть «Розгін 0–100–0» (L), і водій проїде сам.');
    }
    return t('Газ (пробіл), гальмо (B), зчеплення (C), передачі (1–{n}). 0–100 рахується з місця, 100–0 — з гальмом від 100 км/год до зупинки.', {
      n: String(this.drive!.cd.gears.length),
    });
  }

  private show(on: boolean): void {
    // Only the dash of the mode on the road is in the page, so its ids (#ignition, #pedal) stay unique.
    const parent = this.ctx.slots.dash.parent;
    for (const el of this.dash) {
      if (on) parent.append(el);
      else el.remove();
    }
    if (on) this.ctx.slots.status.parent.append(this.caption);
    else this.caption.remove();
    this.caption.hidden = !on;
    document.body.classList.toggle('car-lift', on);
    document.body.classList.toggle('car-drive', on);
  }
}
