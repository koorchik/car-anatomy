// «On the lift» (stage C2; the whole-car plan, the overview page, «On the lift»): the overview's car raised 0.4 m on a
// two-post lift, its wheels hanging, with the engine on the shared Drive and the car as the load on its crank
// (VehicleLoad with the lift's chassis, lift.ts). The audio thread steps it while the sound is on and the main-thread
// copy otherwise; Drive hands the car's state between them, so a mute mid-scenario keeps the wheels turning.
//
// The scenario of the plan: start the engine (in neutral the crank and the input shaft turn, the wheels stand); a gear
// with the auto clutch (the wheels turn, the speedometer shows the speed they would give on a road, and the power's way
// glows: the gear pair the gearbox lights itself, the final drive, the halfshafts and the driven wheels); fifth, where
// the caption counts how much slower than the crank the wheels turn; the left wheel braked (the open differential gives
// the right one twice the case's speed, and the Civic's helical one does no better on a hanging wheel); the brake pedal
// (the wheels stop and the auto clutch lets go, so the engine does not stall; with the auto clutch off it stalls unless
// the driver presses the clutch, C or its pedal, as in a real car).
//
// The dash reads only drive.snapshot() (lift-readings.ts); it is built from the shared widgets (car-dash.ts, stage U9b),
// and the scenario's words are the status card «On the lift» over the stage. The 3D: the engine turns by the crank's angle, the gearbox
// by the drivetrain's base angles (DrivePose), the wheels by their own. In «Readable» time every angle moves on by one
// factor k(n), so the gears stay in mesh.

import type { Drive } from '../../audio/drive.ts';
import { buildAnyDrive } from '../../data/car-drive.ts';
import { centreLevelsOf } from '../../data/centre-levels.ts';
import type { AwdDrive } from '../../drivetrain/awd.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { DrivePose } from '../../drivetrain/drive-pose.ts';
import { liftLoadSpec, liftSpec, outsideRatio, overallRatio } from '../../drivetrain/lift-load.ts';
import type { TablePose } from '../../drivetrain/table-drive.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarAssembly, CarFrame } from '../../scene/car/assembly.ts';
import { LiftRig } from '../../scene/car/lift-model.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import type { SectionContext, StatusCard } from '../../shell/section.ts';
import { LIFT } from '../../vehicle/lift.ts';
import type { VehicleLoadSpec } from '../../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import { clampPedal } from '../../drivetrain/elements.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { footPedalKeys } from '../widgets/foot-pedal.ts';
import { CarDash } from './car-dash.ts';
import { CentreDash } from './centre-dash.ts';
import { whole, type CentreReadings } from './centre-readings.ts';
import { LIFT_KEY_CONTEXT, liftKeys } from './lift-keys.ts';
import { liftReadings, type LiftReadings } from './lift-readings.ts';
import '../engines/engines.css';

/** How long the lift takes to raise the car, s [estimate: a workshop lift takes about half a minute; shortened]. */
const RAISE_S = 2.5;
/** The brake pedal and its key ease toward floored (on the lift no tyre can lock), and how fast, 1/s. */
const PEDAL_BRAKE = 1;
const BRAKE_RATE = 6;
/** The left wheel's own brake, of its floored torque: far more than a hanging wheel's differential can push against. */
const WHEEL_BRAKE = 0.3;
/** How hard the engine shakes in its mounts in the car, of the engine page's [estimate]. */
const ENGINE_SHAKE = 0.3;
/**
 * The clutch's key and pedal press it down at this rate, 1/s, and let it up linearly at the second, so a pull-away can
 * be fed: the gearbox page's car (car-mode.ts) [estimate].
 */
const CLUTCH_DOWN_RATE = 8;
const CLUTCH_UP_RATE = 0.6;
/** Below this the pedal does not hold the clutch open: pedalClamp's band starts at 0.75 (elements.ts). */
const CLUTCH_DOWN = 0.75;
/**
 * The phone's draws (the plan's 250) and how many more the renderer makes than the meshes it draws, measured on the
 * Civic on the lift (transparent double-sided materials draw twice): the light glow comes only where it fits, so the
 * 911, whose overview nearly fills the budget, glows on a phone through its gearbox alone.
 */
const PHONE_DRAWS = 250;
const PHONE_SLACK = 17;
/** A stall's or a refused start's caption stays this long, s. */
const NOTE_S = 6;

// Built once: the dash writes its figures every frame, and toLocaleString with options builds a formatter per call.
const FORMATS = [0, 1, 2, 3].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v: number, digits = 0): string => FORMATS[digits]!.format(digits ? v : whole(v));

/** The lift's own column of the dash: the left wheel's brake, the auto clutch and the wheels' speeds. */
const extraHtml = (): string => `<div class="lift-buttons">
        <button class="btn lift-wheel-brake" id="lift-wheel-brake" type="button" aria-pressed="false" aria-label="${t('Пригальмувати ліве колесо')}"><span class="lift-long">${t('Пригальмувати ліве колесо')}</span><span class="lift-short" aria-hidden="true">${t('Гальмо лівого')}</span></button>
        <button class="btn lift-auto-clutch" id="lift-auto-clutch" type="button" aria-pressed="true">${t('Автозчеплення')}</button>
      </div>
      <dl class="lift-wheels" id="lift-wheels">
        <div><dt>${t('Колінвал')}</dt><dd id="lift-crank"></dd></div>
        <div><dt>${t('Корпус диференціала')}</dt><dd id="lift-case"></dd></div>
        <div><dt>${t('Ліве колесо')}</dt><dd id="lift-left"></dd></div>
        <div><dt>${t('Праве колесо')}</dt><dd id="lift-right"></dd></div>
      </dl>`;

export class LiftMode {
  private readonly ctx: SectionContext;
  private readonly carDash: CarDash;
  /** The centre differential's column, on a car whose centre lock is set in levels (the WRX STI's DCCD, stage V3b). */
  private readonly centre: CentreDash;
  private axles: CentreReadings | null = null;
  /** The scenario's words over the stage. */
  private readonly card: StatusCard;
  /** The elements $ found, so a frame does not search the page again. */
  private readonly found = new Map<string, HTMLElement>();
  private model: CarAssembly | null = null;
  private cd: CarDrive | AwdDrive | null = null;
  /** The left and right wheels the dash reads and the brake holds: the driven ones, the rear ones with both axles driven. */
  private driven: [number, number] = [FL, FR];
  private spec: VehicleLoadSpec | null = null;
  private pose: DrivePose | null = null;
  private rig: LiftRig | null = null;
  /** How far up the car is, m, toward LIFT.heightM. */
  private height = 0;
  private starting = false;
  private volume = 0.8;
  private muted = false;
  private pausedForMute = false;
  /** How far the pointer or the arrows press the brake, 0–1. */
  private brakePointer = 0;
  private brakeKey = false;
  private brakeValue = 0;
  private brakeSent = -1;
  private leftBraked = false;
  /** The auto clutch works the clutch; off, the driver's key and pointer do, eased (clutchValue, 0 up … 1 floored). */
  private autoClutch = true;
  private clutchKey = false;
  private clutchPointer = 0;
  private clutchValue = 0;
  private clutchSent = -1;
  private clutchFilled = -1;
  /** The engine ran on the last frame, and the visitor asked it to stop: an engine that stops otherwise has stalled. */
  private wasRunning = false;
  private stopAsked = false;
  /** A stall or a refused start, said in the caption for a while: its text and the seconds it has left. */
  private note = '';
  private noteFor = 0;
  private glowing = false;
  /** The page is laid out for a phone (dashHeight): the power's way glows lighter there. */
  private small = false;
  private shown = { crank: '', left: '', right: '', case: '' };
  /** «Readable» time: the angles last reported and the angles shown, which move on by k(n) of their change. */
  private readonly raw = { theta: 0, wheels: new Float64Array(4), angles: [] as number[] };
  private readonly view = { theta: 0, wheels: new Float64Array(4), angles: [] as number[] };
  private readonly shownPose: TablePose = { angles: [], sleeves: {}, meshPower: [] };
  private fresh = true;

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
    this.carDash = new CarDash(
      { id: 'lift', speedNote: t('якби колеса торкались дороги'), extra: extraHtml() },
      {
        ignition: () => void this.toggleIgnition(),
        mute: (muted) => this.setMuted(muted),
        volume: (value) => {
          this.volume = value;
          this.setMuted(value === 0);
        },
        gear: (name) => this.gear(name),
        throttle: (value) => this.drive?.setPedal(value),
        press: () => void this.pressThrottle(),
      },
    );
    this.centre = new CentreDash(ctx, 'lift-centre', 'speed', () => this.drive);
    this.card = ctx.status.card('lift');
    this.listen();
    ctx.keys.bind(
      LIFT_KEY_CONTEXT,
      liftKeys({
        gas: (on) => this.carDash.pedal.holdKey(on),
        ignition: () => void this.toggleIgnition(),
        mute: () => this.setMuted(!this.muted),
        gear: (name) => this.gear(name),
        brake: (on) => (this.brakeKey = on),
        clutch: (on) => this.holdClutch(on, 'key'),
      }),
    );
    this.show(false);
  }

  get on(): boolean {
    return this.model !== null;
  }

  private get drive(): Drive | null {
    return this.model ? this.ctx.audio.drive(this.model.engine) : null;
  }

  /** An element of the lift's own, found in its dash even while it is out of the page (show). */
  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    const known = this.found.get(id);
    if (known) return known as T;
    for (const root of this.carDash.columns) {
      const el = root.id === id ? root : root.querySelector<HTMLElement>(`#${id}`);
      if (el) {
        this.found.set(id, el);
        return el as T;
      }
    }
    throw new Error(`lift: no #${id}`);
  }

  private listen(): void {
    this.$('lift-wheel-brake').addEventListener('click', () => this.setLeftBraked(!this.leftBraked));
    this.$('lift-auto-clutch').addEventListener('click', () => this.setAutoClutch(!this.autoClutch));
    const clutch = this.$('lift-clutch');
    clutch.addEventListener('pointerdown', (event) => {
      clutch.setPointerCapture(event.pointerId);
      this.holdClutch(true, 'pointer');
    });
    const letClutchUp = (): void => this.holdClutch(false, 'pointer');
    clutch.addEventListener('pointerup', letClutchUp);
    clutch.addEventListener('pointercancel', letClutchUp);
    footPedalKeys(clutch, { value: () => this.clutchAt(), set: (value) => this.setClutchPedal(value), hold: (on) => this.holdClutch(on, 'key') });
    const brake = this.$('lift-brake');
    brake.addEventListener('pointerdown', (event) => {
      brake.setPointerCapture(event.pointerId);
      this.brakePointer = 1;
    });
    const release = (): void => {
      this.brakePointer = 0;
    };
    brake.addEventListener('pointerup', release);
    brake.addEventListener('pointercancel', release);
    footPedalKeys(brake, { value: () => this.brakePointer, set: (value) => (this.brakePointer = value), hold: (on) => (this.brakeKey = on) });
    window.addEventListener('blur', () => {
      this.brakePointer = this.clutchPointer = 0;
      this.brakeKey = this.clutchKey = false;
    });
  }

  /** Puts the car of `model` on the lift: the engine on the Drive, the car on its crank, the lift under it. */
  enter(model: CarAssembly): void {
    if (this.model === model) return;
    if (this.model) this.leave();
    const cd = buildAnyDrive(model.car.id);
    const spec = liftLoadSpec(cd);
    this.model = model;
    this.cd = cd;
    this.spec = spec;
    this.driven = liftSpec(cd).driven;
    this.pose = new DrivePose(model.gearboxModel.box, spec.drivetrain, cd.box);
    const { audio, stage, keys } = this.ctx;
    audio.resume();
    const drive = audio.drive(model.engine);
    drive.setEngine(model.engine);
    drive.setTorqueMap(cd.map);
    drive.setLoad(spec);
    this.syncSound();
    this.carDash.tacho.configure(model.engine.spec.redlineRpm);
    this.rig = new LiftRig(model.car);
    stage.extras.add(this.rig.group);
    this.height = 0;
    this.leftBraked = false;
    this.brakeSent = -1;
    this.brakeValue = 0;
    this.fresh = true;
    this.shown = { crank: '', left: '', right: '', case: '' };
    this.carDash.setGears(spec.control.gears.filter((g) => g.name !== 'R').length);
    this.$('lift-wheel-brake').setAttribute('aria-pressed', 'false');
    // A new load starts with the auto clutch on: the dash says so, and the driver's clutch starts up.
    this.autoClutch = true;
    this.clutchKey = false;
    this.clutchPointer = 0;
    this.clutchValue = 0;
    this.clutchSent = this.clutchFilled = -1;
    // A dual-clutch box has no clutch pedal: its unit works both clutches (control/dct-car.ts).
    const dual = !!spec.control.dct;
    this.$('lift-clutch').hidden = dual;
    this.$('lift-auto-clutch').hidden = dual;
    // On the lift the undriven wheels stand, so the box's map reads no road speed: the visitor's gear buttons shift (M).
    if (dual) drive.loadCommand({ kind: 'vehicle', action: 'dctAuto', on: false });
    this.drawAutoClutch();
    this.wasRunning = this.stopAsked = false;
    this.note = '';
    this.noteFor = 0;
    this.centre.setCar('awd' in cd ? cd : null, centreLevelsOf(model.car.id));
    this.axles = null;
    keys.use([LIFT_KEY_CONTEXT, ...this.centre.keys, 'car']);
    this.nameWheels('awd' in cd);
    this.show(true);
  }

  /** Off the lift: the car stands on the floor again, the engine quiet, the sound back to the overview's silence. */
  leave(): void {
    const model = this.model;
    if (!model) return;
    const drive = this.drive!;
    this.carDash.pedal.reset();
    drive.setLoad(null);
    drive.setTorqueMap(null);
    drive.stop();
    if (this.pausedForMute) {
      this.pausedForMute = false;
      drive.pause(false);
    }
    this.carDash.engine(false);
    model.group.position.y = 0;
    model.glowPower(false);
    this.glowing = false;
    if (this.rig) {
      this.rig.group.removeFromParent();
      this.rig.dispose();
      this.rig = null;
    }
    this.centre.setCar(null, null);
    this.model = null;
    this.cd = null;
    this.spec = null;
    this.pose = null;
    this.brakeKey = false;
    this.brakePointer = 0;
    this.clutchKey = false;
    this.clutchPointer = 0;
    this.ctx.keys.use(['car']);
    this.show(false);
  }

  /** The dash's height on this screen, px: what the stage frames the car above (one of the shared heights). */
  dashHeight(small: boolean): number {
    // The glow follows the screen: a phone gets the light one (CarAssembly.glowPower).
    if (small !== this.small) {
      this.small = small;
      if (this.glowing) this.setGlow(true);
    }
    return this.on ? dashHeight(168, small) : 0;
  }

  gear(name: string): void {
    if (!this.spec || (name !== 'N' && !this.spec.control.gears.some((g) => g.name === name))) return;
    this.drive?.loadCommand({ kind: 'vehicle', action: 'gear', gear: name });
  }

  /** The wheel's brake and the figures named after the wheels they are of: a car with four driven ones reads its rear pair. */
  private nameWheels(four: boolean): void {
    const brake = this.$('lift-wheel-brake');
    const long = four ? t('Пригальмувати одне колесо') : t('Пригальмувати ліве колесо');
    brake.setAttribute('aria-label', long);
    brake.querySelector('.lift-long')!.textContent = long;
    brake.querySelector('.lift-short')!.textContent = four ? t('Гальмо колеса') : t('Гальмо лівого');
    const name = (id: string, text: string): void => {
      this.$(id).previousElementSibling!.textContent = text;
    };
    name('lift-case', four ? t('Корпус заднього') : t('Корпус диференціала'));
    name('lift-left', four ? t('Заднє ліве') : t('Ліве колесо'));
    name('lift-right', four ? t('Заднє праве') : t('Праве колесо'));
  }

  private setLeftBraked(on: boolean): void {
    if (!this.cd) return;
    this.leftBraked = on;
    this.drive?.loadCommand({ kind: 'vehicle', action: 'wheelBrake', wheel: this.driven[0], value: on ? WHEEL_BRAKE : 0 });
    this.$('lift-wheel-brake').setAttribute('aria-pressed', String(on));
  }

  /** The auto clutch on or off; taken off, the driver's clutch starts where the auto clutch had it, so it does not slam. */
  private setAutoClutch(on: boolean): void {
    if (!this.spec || this.spec.control.dct || on === this.autoClutch) return;
    if (!on) {
      const f = this.drive?.snapshot().vehicle;
      this.clutchValue = Math.max(this.clutchValue, f ? clampPedal(f.clutch) : 0);
    } else this.clutchPointer = 0;
    this.autoClutch = on;
    this.clutchSent = -1;
    this.drive?.loadCommand({ kind: 'vehicle', action: 'autoClutch', on });
    this.drawAutoClutch();
  }

  private drawAutoClutch(): void {
    this.$('lift-auto-clutch').setAttribute('aria-pressed', String(this.autoClutch));
    this.$('lift-clutch-key').textContent = this.autoClutch ? t('авто') : 'C';
  }

  /** The driver's foot on the clutch, by the key or the pointer: the auto clutch lets go of it. */
  private holdClutch(on: boolean, by: 'key' | 'pointer'): void {
    if (this.spec?.control.dct) return;
    if (on) this.setAutoClutch(false);
    if (by === 'key') this.clutchKey = on;
    else this.clutchPointer = on ? 1 : 0;
  }

  /** The arrows on the pedal in focus put it here, and it stays. */
  private setClutchPedal(value: number): void {
    if (this.spec?.control.dct) return;
    this.setAutoClutch(false);
    this.clutchPointer = value;
  }

  /** Where the driver's pedal goes on from: the auto clutch's own while it works, so that taking it over does not slam it. */
  private clutchAt(): number {
    const f = this.autoClutch ? this.drive?.snapshot().vehicle : null;
    return f ? clampPedal(f.clutch) : this.clutchPointer;
  }

  /** The clutch pedal now, 0 up … 1 floored. */
  private get clutchPedal(): number {
    return this.clutchValue;
  }

  /** The driver's clutch eased toward where the key and the pointer hold it, and sent when it moved. */
  private sendClutch(dt: number, drive: Drive): void {
    const foot = this.clutchKey ? 1 : this.clutchPointer;
    if (foot > this.clutchValue) this.clutchValue += (foot - this.clutchValue) * Math.min(1, CLUTCH_DOWN_RATE * dt);
    else this.clutchValue = Math.max(foot, this.clutchValue - CLUTCH_UP_RATE * dt);
    if (this.autoClutch) return;
    const pedal = Math.round(this.clutchValue * 100) / 100;
    if (pedal === this.clutchSent) return;
    this.clutchSent = pedal;
    drive.loadCommand({ kind: 'vehicle', action: 'clutch', pedal });
    this.fillClutch(pedal);
  }

  /** The clutch pedal drawn this far down; with the auto clutch, how far it has opened the clutch. */
  private fillClutch(value: number): void {
    const pct = Math.round(value * 100);
    if (pct === this.clutchFilled) return;
    this.clutchFilled = pct;
    this.$('lift-clutch-fill').style.height = `${pct}%`;
    this.$('lift-clutch').setAttribute('aria-valuenow', String(pct));
  }

  private setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncSound();
  }

  /** The volume and the mute; muted, the audio thread stops and the main-thread copy steps the car on. */
  private syncSound(): void {
    const drive = this.drive;
    if (!drive) return;
    drive.setVolume(this.volume, this.muted);
    if (this.muted !== this.pausedForMute) {
      this.pausedForMute = this.muted;
      drive.pause(this.muted);
    }
    this.carDash.muted(this.muted);
    this.carDash.volume(this.volume);
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.drive;
    if (!drive) return;
    const state = drive.snapshot().state;
    if (state === 'running' || state === 'cranking') {
      this.stopAsked = true;
      drive.stop();
      this.carDash.engine(false);
      return;
    }
    // With the driver's clutch the engine starts only in neutral or with the clutch down, as the car's interlock has it.
    const lever = drive.snapshot().vehicle?.lever ?? 'N';
    if (!this.autoClutch && lever !== 'N' && this.clutchPedal < CLUTCH_DOWN) {
      this.say(t('Щоб завести, вичавіть зчеплення (C) або поставте нейтраль (N).'));
      return;
    }
    this.stopAsked = false;
    this.noteFor = 0;
    this.starting = true;
    this.carDash.engine(true);
    await drive.ensureAudio();
    if (this.drive !== drive) return;
    drive.start();
    this.starting = false;
  }

  /** A note in the caption for NOTE_S, over the scenario's own words. */
  private say(text: string): void {
    this.note = text;
    this.noteFor = NOTE_S;
  }

  private async pressThrottle(): Promise<void> {
    const state = this.drive?.snapshot().state;
    if (state === 'off' || state === 'stopping') await this.toggleIgnition();
  }

  /**
   * The lift's frame: the pedals sent, the dash and the caption drawn, the car raised and its frame written into
   * `frame` for the assembly. `readable`: «Readable» time, every angle slowed by one factor.
   */
  frame(dt: number, frame: CarFrame, readable: boolean): void {
    const model = this.model;
    const drive = this.drive;
    if (!model || !drive || !this.cd || !this.pose) return;
    this.carDash.pedal.frame(dt);
    this.height = Math.min(LIFT.heightM, this.height + (dt * LIFT.heightM) / RAISE_S);
    model.group.position.y = this.height * 10;
    this.rig?.setHeight(this.height);
    this.brakeValue += (PEDAL_BRAKE * (this.brakeKey ? 1 : this.brakePointer) - this.brakeValue) * Math.min(1, BRAKE_RATE * dt);
    if (this.brakeValue < 0.005) this.brakeValue = 0;
    const brake = Math.round(this.brakeValue * 100) / 100;
    if (brake !== this.brakeSent) {
      this.brakeSent = brake;
      drive.loadCommand({ kind: 'vehicle', action: 'brake', value: brake });
      this.$('lift-brake-fill').style.height = `${brake * 100}%`;
      this.$('lift-brake').setAttribute('aria-valuenow', String(Math.round(brake * 100)));
    }
    this.sendClutch(dt, drive);
    this.noteFor = Math.max(0, this.noteFor - dt);

    const snap = this.ctx.audio.snapshot;
    const v = snap?.vehicle;
    if (!snap || !v) return;
    const spec = model.engine.spec;
    const running = snap.state === 'running' || snap.state === 'cranking';
    this.carDash.tacho.update(snap.rpm, running && snap.fuelCut && snap.rpm > spec.redlineRpm - 200);
    if (running !== this.carDash.engineOn && !this.starting) this.carDash.engine(running);
    if (this.wasRunning && !running && !this.stopAsked && !this.starting) {
      this.say(t('Двигун заглух: зчеплення лишилося замкненим, і колеса зупинили колінвал. Вичавіть зчеплення (C) або поставте нейтраль (N) і заведіть знову (S).'));
    }
    this.wasRunning = running;
    // The auto clutch's pedal: how far it has opened the clutch, so its work shows.
    if (this.autoClutch) this.fillClutch(1 - v.clutch);
    this.axles = this.centre.frame(v);
    const r = liftReadings(snap, this.driven, this.leftBraked);
    if (r) this.drawDash(r);

    // The angles: as reported in real time, slowed by k(n) in «Readable» time.
    const pose = this.pose.update(v, dt);
    const k = readable && snap.rpm > 1 ? readableDegreesPerSecond(snap.rpm, spec.idleRpm, spec.redlineRpm) / (6 * snap.rpm) : 1;
    const raw = this.raw;
    const view = this.view;
    // In real time the shown angles are the reported ones; «Readable» starts from wherever they stand.
    if (this.fresh || !readable || raw.angles.length !== pose.angles.length) {
      this.fresh = false;
      raw.theta = view.theta = snap.angle;
      raw.wheels.set(v.wheelAngle);
      view.wheels.set(v.wheelAngle);
      raw.angles = Array.from(pose.angles);
      view.angles = Array.from(pose.angles);
    }
    view.theta += k * (snap.angle - raw.theta);
    raw.theta = snap.angle;
    for (let i = 0; i < 4; i++) {
      view.wheels[i]! += k * (v.wheelAngle[i]! - raw.wheels[i]!);
      raw.wheels[i] = v.wheelAngle[i]!;
    }
    for (let i = 0; i < pose.angles.length; i++) {
      view.angles[i]! += k * (pose.angles[i]! - raw.angles[i]!);
      raw.angles[i] = pose.angles[i]!;
    }
    const e = frame.engine;
    e.theta = view.theta;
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
    shown.angles = view.angles;
    shown.sleeves = pose.sleeves;
    shown.meshPower = pose.meshPower;
    if (pose.clutch) shown.clutch = pose.clutch;
    frame.gearbox = shown;
    // In place: the axles copy the values, and a frame of the lift allocates nothing for them.
    const { front, rear } = frame.chassis;
    front.spin[0] = view.wheels[FL]!;
    front.spin[1] = view.wheels[FR]!;
    rear.spin[0] = view.wheels[RL]!;
    rear.spin[1] = view.wheels[RR]!;

    // The power's way glows while a gear holds and the clutch passes torque to the wheels.
    const glow = v.gear !== 'N' && v.clutch > 0.5 && running;
    if (glow !== this.glowing) {
      this.glowing = glow;
      this.setGlow(glow);
    }
  }

  /** The power's way lit or dark; on a phone only as much as the draws left over allow (PHONE_DRAWS). */
  private setGlow(on: boolean): void {
    const model = this.model;
    if (!model) return;
    model.glowPower(false);
    if (!on) return;
    const room = PHONE_DRAWS - PHONE_SLACK - model.drawnMeshes() - (this.rig?.meshCount ?? 0);
    model.glowPower(true, this.small, room);
  }

  private drawDash(r: LiftReadings): void {
    const s = this.shown;
    const set = (id: string, key: keyof typeof s, text: string): void => {
      if (s[key] === text) return;
      s[key] = text;
      this.$(id).textContent = text;
    };
    this.carDash.speed(r.kmh, r.gear === r.selected ? r.gear : `${r.gear}→${r.selected}`);
    const rpm = (value: number): string => t('{rpm} об/хв', { rpm: num(value) });
    set('lift-crank', 'crank', rpm(r.crankRpm));
    set('lift-left', 'left', rpm(r.leftRpm));
    set('lift-right', 'right', rpm(r.rightRpm));
    set('lift-case', 'case', rpm(r.caseRpm));
    this.carDash.gear(r.selected);
    // The card writes its words only when they change.
    this.card.set({ title: t('На підйомнику'), text: this.captionText(r) });
  }

  /** What the scenario's step shows, in words; a stall or a refused start for a while over it. */
  private captionText(r: LiftReadings): string {
    if (this.noteFor > 0) return this.note;
    const cd = this.cd!;
    const auto = this.autoClutch;
    switch (r.stage) {
      case 'off':
        return t('Авто стоїть на лапах підйомника, колеса висять. Запустіть двигун (S).');
      case 'neutral': {
        const gears = `1–${this.spec ? this.spec.control.gears.filter((g) => g.name !== 'R').length : 1}`;
        return auto
          ? t('Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Увімкніть передачу ({gears}) і додайте газу: автозчеплення рушить само.', { gears })
          : t('Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Вичавіть зчеплення (C), увімкніть передачу ({gears}) і плавно відпустіть.', { gears });
      }
      case 'coasting':
        return t('Нейтраль: двигун від коліс відключено, і вони крутяться самі, поки їх не зупинить тертя в маточинах.');
      case 'shifting':
        return auto
          ? t('Автозчеплення розмикається, синхронізатор вирівнює оберти, і муфта вмикає передачу {gear}.', { gear: r.selected })
          : this.clutchPedal >= CLUTCH_DOWN
            ? t('Важіль просить передачу {gear}: синхронізатор вирівнює оберти, і муфта її вмикає.', { gear: r.selected })
            : t('Важіль просить передачу {gear}: синхронізатор вирівнює оберти, і муфта її вмикає. Без вичавленого зчеплення йому доводиться гальмувати й двигун.', { gear: r.selected });
      case 'braking':
        if (auto) return t('Гальмо: колеса зупиняються. Автозчеплення при цьому розмикається, і двигун не глухне. Вимкніть автозчеплення, і без педалі зчеплення двигун заглухне, як у житті.');
        return this.clutchPedal >= CLUTCH_DOWN
          ? t('Гальмо: колеса зупиняються, а вичавлене зчеплення відокремлює від них двигун, тож він не глухне.')
          : t('Гальмо: колеса зупиняються, а зчеплення замкнене. Вичавіть його (C), інакше двигун заглухне, як у житті.');
      case 'declutched':
        return auto
          ? t('Передача {gear} увімкнена, а автозчеплення розімкнене: на холостих воно не рушає, щоб двигун не заглух. Додайте газу (пробіл або педаль), і воно плавно замкнеться.', { gear: r.gear })
          : t('Передача {gear} увімкнена, а зчеплення розімкнене, тож двигун крутиться сам, а колеса стоять. Плавно відпустіть зчеплення (C), і колеса рушать.', { gear: r.gear });
      case 'wheel-braked':
        return this.wheelBrakedText(r);
      case 'uneven':
        if ('awd' in cd && this.axles?.held) {
          return t('Задні колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. {name} тримає осі разом, але лише їхні середні оберти, а між колесами однієї осі стоїть ще її диференціал. Різниця тримається довго: на підйомнику, без опору дороги, вирівнювати їх майже нічому.', {
            left: num(r.leftRpm),
            right: num(r.rightRpm),
            name: centreLevelsOf(cd.car.id)?.name ?? '',
          });
        }
        if ('awd' in cd) {
          return t('Задні колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал тримає лише їхню суму, а міжосьовий — лише зважене середнє осей, тож різниця тримається довго: на підйомнику, без опору дороги, вирівнювати їх майже нічому.', {
            left: num(r.leftRpm),
            right: num(r.rightRpm),
          });
        }
        return t('Колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал тримає лише їхню суму, ω_л + ω_п = 2ω_к. Вирівнює їх тільки різниця моментів на колесах, а на підйомнику, без опору дороги, вона мала, тож різниця тримається довго.', {
          left: num(r.leftRpm),
          right: num(r.rightRpm),
        });
      case 'gear': {
        // Reverse's ratio is negative, the wheels turning backward; the caption counts how much slower.
        const ratio = this.spec ? overallRatio(cd, this.spec, r.gear) : null;
        if (!ratio) return '';
        const total = Math.abs(ratio);
        const fd = 'awd' in cd ? Math.abs(outsideRatio(cd, this.spec!)) : cd.drive.finalDrive.ratio;
        const values = { gear: r.gear, total: num(total, 2), i: num(total / fd, 3), fd: num(fd, 3) };
        if ('awd' in cd && this.axles?.held) return t('Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. {name} тримає міжосьовий, тож передня й задня осі крутяться разом. Пригальмуйте одне колесо, а тоді відпустіть {name} (−) до 0, і осі розійдуться.', { ...values, name: centreLevelsOf(cd.car.id)?.name ?? '' });
        if ('awd' in cd) return t('Передача {gear}: колеса крутяться в середньому в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Міжосьовий диференціал відкритий, тож передня й задня осі можуть крутитися з різною швидкістю. Світиться шлях потужності до чотирьох коліс: пара передачі, міжосьовий диференціал, кардан, дві головні передачі, піввісі.', values);
        // Behind a propshaft (the E30) the shaft glows too, between the gearbox and the final drive.
        return this.model?.axleModel
          ? t('Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара передачі, кардан, головна передача, диференціал, піввісі, колеса.', values)
          : t('Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара передачі, головна передача, диференціал, піввісі, колеса.', values);
      }
    }
  }

  /**
   * One driven wheel braked, by the car's own differential: an open one and a helical or Torsen one without preload give
   * the braked wheel only what the hanging one pushes against (TBR × 0 = 0), a preload passes its own torque, and any
   * other kind is left to the figures, since every differential keeps ω_l + ω_r = 2ω_case.
   */
  private wheelBrakedText(r: LiftReadings): string {
    const cd = this.cd!;
    if ('awd' in cd && this.axles) return this.axlesPartedText(cd, this.axles, r);
    const diff = 'awd' in cd ? cd.awd.rear.differential : cd.drive.differential;
    // The makers of the four-wheel-drive cars publish no preload either: a record without one does not know it.
    const unverified = 'awd' in cd || cd.drive.unverified.includes('differential.preloadNm');
    if (diff.kind === 'open') {
      return t('Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Вільний диференціал ділить момент навпіл, а праве колесо висить без опору, тож і лівому дістається лише тертя маточини. Так само буксує колесо в повітрі чи на льоду.');
    }
    if (diff.kind === 'helical' || diff.kind === 'torsen') {
      const preload = diff.preloadNm ?? 0;
      if (preload > 0) {
        return t('Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Самоблок множить момент вільного колеса на TBR, а воно висить без опору (TBR × 0 = 0), тож пригальмованому колесу дістається лише попереднє стиснення, {preload} Н·м.', {
          preload: num(preload),
        });
      }
      return unverified
        ? t('Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Гвинтовий самоблок не рятує: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0). Тримало б лише попереднє стиснення, а виробник його не називає, тож модель рахує без нього. Так само буксує колесо в повітрі чи на льоду.')
        : t('Ліве колесо пригальмоване, тож праве крутиться вдвічі швидше за корпус диференціала: ω_п = 2ω_к − ω_л. Гвинтовий самоблок не рятує: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0), а попереднього стиснення в нього немає. Так само буксує колесо в повітрі чи на льоду.');
    }
    return t('Ліве колесо пригальмоване: ліве {left} об/хв, праве {right} об/хв, корпус диференціала {case} об/хв. Будь-який диференціал тримає ω_л + ω_п = 2ω_к, а скільки моменту дістанеться пригальмованому колесу, вирішує його самоблокування.', {
      left: num(r.leftRpm),
      right: num(r.rightRpm),
      case: num(r.caseRpm),
    });
  }

  /**
   * One rear wheel braked on a car with a centre differential: open, its gears hold only the axles' weighted mean, so
   * the speed the rear axle loses goes to the front one; held, the axles turn as one and the other rear wheel takes it.
   */
  private axlesPartedText(cd: AwdDrive, a: CentreReadings, r: LiftReadings): string {
    const share = cd.centre.frontShare;
    const name = centreLevelsOf(cd.car.id)?.name ?? '';
    if (a.held) {
      return t('Заднє ліве колесо стоїть, але {name} тримає осі разом: передня {front} об/хв, задня {rear} об/хв. Швидкість, якої воно не взяло, дістається лише сусідньому: праве заднє крутиться вдвічі швидше за свою вісь, {right} об/хв.', {
        name, front: num(a.frontRpm), rear: num(a.rearRpm), right: num(r.rightRpm),
      });
    }
    return t('Заднє ліве колесо стоїть, і міжосьовий розводить осі: передня {front} об/хв, задня {rear} об/хв. Його шестерні тримають лише зважене середнє, {sf}·ω_пер + {sr}·ω_зад = {mean} об/хв, тож швидкість, якої бракує ззаду, дістається передній осі. Додайте рівень {name} (+), і осі зрівняються.', {
      name, front: num(a.frontRpm), rear: num(a.rearRpm), sf: num(share, 2), sr: num(1 - share, 2), mean: num(share * a.frontRpm + (1 - share) * a.rearRpm),
    });
  }

  private show(on: boolean): void {
    // Only the dash of the mode on show is in the page, so its ids (#ignition, #pedal) stay unique beside the drive's.
    const parent = this.ctx.slots.dash.parent;
    for (const el of this.carDash.columnsWith(this.centre.column)) {
      if (on) parent.append(el);
      else el.remove();
    }
    if (on) this.card.set({ title: t('На підйомнику'), text: t('Авто стоїть на лапах підйомника, колеса висять. Запустіть двигун (S).') });
    this.card.show(on);
    document.body.classList.toggle('car-lift', on);
  }
}
