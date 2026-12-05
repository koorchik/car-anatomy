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
// (the wheels stop and the auto clutch lets go, so the engine does not stall).
//
// The dash reads only drive.snapshot() (lift-readings.ts). The 3D: the engine turns by the crank's angle, the gearbox
// by the drivetrain's base angles (DrivePose), the wheels by their own. In «Readable» time every angle moves on by one
// factor k(n), so the gears stay in mesh.

import type { Drive } from '../../audio/drive.ts';
import { buildCarDrive } from '../../data/car-drive.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { DrivePose } from '../../drivetrain/drive-pose.ts';
import { liftLoadSpec, overallRatio } from '../../drivetrain/lift-load.ts';
import type { TablePose } from '../../drivetrain/table-drive.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarAssembly, CarFrame } from '../../scene/car/assembly.ts';
import { LiftRig } from '../../scene/car/lift-model.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import type { SectionContext } from '../../shell/section.ts';
import { LIFT } from '../../vehicle/lift.ts';
import type { VehicleLoadSpec } from '../../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import { ignitionHtml, Ignition } from '../widgets/ignition.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { Tacho } from '../widgets/tacho.ts';
import { escapeHtml } from './article.ts';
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

const SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6c1.5 1.6 1.5 4.4 0 6M14.2 3.8c2.8 3 2.8 7.4 0 10.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6.5l4 5M16 6.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The lift's dash: start and sound, the tachometer, the speed and the gear, the pedals, the gears and the wheels. */
const dashHtml = (): string => `<section class="control-col lift-control" id="lift-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="lift-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SOUND_ON}</button>
        <input type="range" id="lift-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap lift-tacho" id="lift-tacho"></section>
    <section class="lift-speedo">
      <p class="lift-kmh"><b id="lift-kmh">0</b> <span>${t('км/год')}</span></p>
      <p class="lift-speedo-note">${t('якби колеса торкались дороги')}</p>
      <p class="lift-gear-now" aria-live="polite"><span>${t('Передача')}</span> <b id="lift-gear-now">N</b></p>
    </section>
    <section class="pedal-col lift-pedals" id="lift-pedals">${pedalHtml()}
      <div class="pedal lift-brake" id="lift-brake" role="slider" tabindex="0" aria-label="${t('Педаль гальма')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="pedal-fill" id="lift-brake-fill"></div>
        <div class="pedal-text">${t('Гальма')}<small>B</small></div>
      </div>
    </section>
    <section class="lift-gears-col">
      <div class="lift-gears" role="group" aria-label="${t('Передача')}" id="lift-gears"></div>
      <button class="btn lift-wheel-brake" id="lift-wheel-brake" type="button" aria-pressed="false">${t('Пригальмувати ліве колесо')}</button>
      <dl class="lift-wheels" id="lift-wheels">
        <div><dt>${t('Колінвал')}</dt><dd id="lift-crank"></dd></div>
        <div><dt>${t('Корпус диференціала')}</dt><dd id="lift-case"></dd></div>
        <div><dt>${t('Ліве колесо')}</dt><dd id="lift-left"></dd></div>
        <div><dt>${t('Праве колесо')}</dt><dd id="lift-right"></dd></div>
      </dl>
    </section>`;

/** The caption of the scenario over the stage. */
const captionHtml = (): string => `<section class="lift-caption" id="lift-caption" hidden aria-live="polite">
    <h2>${t('На підйомнику')}</h2>
    <p id="lift-caption-text"></p>
  </section>`;

export class LiftMode {
  private readonly ctx: SectionContext;
  private readonly dash: HTMLElement[];
  private readonly caption: HTMLElement;
  private readonly tacho = new Tacho();
  private readonly pedal: Pedal;
  private readonly ignition: Ignition;
  private model: CarAssembly | null = null;
  private cd: CarDrive | null = null;
  private spec: VehicleLoadSpec | null = null;
  private pose: DrivePose | null = null;
  private rig: LiftRig | null = null;
  /** How far up the car is, m, toward LIFT.heightM. */
  private height = 0;
  private starting = false;
  private volume = 0.8;
  private muted = false;
  private pausedForMute = false;
  private brakePointer = false;
  private brakeKey = false;
  private brakeValue = 0;
  private brakeSent = -1;
  private leftBraked = false;
  private glowing = false;
  private shown = { kmh: '', gear: '', crank: '', left: '', right: '', case: '', caption: '', pressed: '' };
  /** «Readable» time: the angles last reported and the angles shown, which move on by k(n) of their change. */
  private readonly raw = { theta: 0, wheels: new Float64Array(4), angles: [] as number[] };
  private readonly view = { theta: 0, wheels: new Float64Array(4), angles: [] as number[] };
  private readonly shownPose: TablePose = { angles: [], sleeves: {}, meshPower: [] };
  private fresh = true;

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
    const { slots } = ctx;
    const before = slots.dash.parent.children.length;
    slots.dash.add(dashHtml());
    this.dash = [...slots.dash.parent.children].slice(before) as HTMLElement[];
    slots.status.add(captionHtml());
    this.caption = this.$('lift-caption');
    this.$('lift-tacho').append(this.tacho.element);
    const control = this.$('lift-control');
    this.ignition = new Ignition(control, () => void this.toggleIgnition());
    this.pedal = new Pedal(this.$('lift-pedals'), {
      setThrottle: (value) => this.drive?.setPedal(value),
      press: () => void this.pressThrottle(),
    });
    this.listen();
    ctx.keys.bind(
      LIFT_KEY_CONTEXT,
      liftKeys({
        gas: (on) => this.pedal.holdKey(on),
        ignition: () => void this.toggleIgnition(),
        mute: () => this.setMuted(!this.muted),
        gear: (name) => this.gear(name),
        brake: (on) => (this.brakeKey = on),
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

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.ctx.slots.root.querySelector<T>(`#${id}`)!;
  }

  private listen(): void {
    this.$('lift-gears').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-gear]');
      if (button) this.gear(button.dataset.gear!);
    });
    this.$('lift-wheel-brake').addEventListener('click', () => this.setLeftBraked(!this.leftBraked));
    this.$<HTMLInputElement>('lift-volume').addEventListener('input', (event) => {
      this.volume = Number((event.target as HTMLInputElement).value);
      this.setMuted(this.volume === 0);
    });
    this.$('lift-mute').addEventListener('click', () => this.setMuted(!this.muted));
    const brake = this.$('lift-brake');
    brake.addEventListener('pointerdown', (event) => {
      brake.setPointerCapture(event.pointerId);
      this.brakePointer = true;
    });
    const release = (): void => {
      this.brakePointer = false;
    };
    brake.addEventListener('pointerup', release);
    brake.addEventListener('pointercancel', release);
    brake.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      this.brakeKey = true;
    });
    brake.addEventListener('keyup', () => (this.brakeKey = false));
    window.addEventListener('blur', () => {
      this.brakePointer = false;
      this.brakeKey = false;
    });
  }

  /** Puts the car of `model` on the lift: the engine on the Drive, the car on its crank, the lift under it. */
  enter(model: CarAssembly): void {
    if (this.model === model) return;
    if (this.model) this.leave();
    const cd = buildCarDrive(model.car.id);
    const spec = liftLoadSpec(cd);
    this.model = model;
    this.cd = cd;
    this.spec = spec;
    this.pose = new DrivePose(cd.box, spec.drivetrain);
    const { audio, stage, keys } = this.ctx;
    audio.resume();
    const drive = audio.drive(model.engine);
    drive.setEngine(model.engine);
    drive.setTorqueMap(cd.map);
    drive.setLoad(spec);
    this.syncSound();
    this.tacho.configure(model.engine.spec.redlineRpm);
    this.rig = new LiftRig(model.car);
    stage.extras.add(this.rig.group);
    this.height = 0;
    this.leftBraked = false;
    this.brakeSent = -1;
    this.brakeValue = 0;
    this.fresh = true;
    this.shown = { kmh: '', gear: '', crank: '', left: '', right: '', case: '', caption: '', pressed: '' };
    this.$('lift-gears').innerHTML = ['R', 'N', ...spec.control.gears.map((g) => g.name).filter((n) => n !== 'R')]
      .map((name) => `<button class="btn" type="button" data-gear="${escapeHtml(name)}" aria-pressed="false">${escapeHtml(name)}</button>`)
      .join('');
    this.$('lift-wheel-brake').setAttribute('aria-pressed', 'false');
    keys.use([LIFT_KEY_CONTEXT, 'car']);
    this.show(true);
  }

  /** Off the lift: the car stands on the floor again, the engine quiet, the sound back to the overview's silence. */
  leave(): void {
    const model = this.model;
    if (!model) return;
    const drive = this.drive!;
    this.pedal.reset();
    drive.setLoad(null);
    drive.setTorqueMap(null);
    drive.stop();
    if (this.pausedForMute) {
      this.pausedForMute = false;
      drive.pause(false);
    }
    this.ignition.show(false);
    model.group.position.y = 0;
    model.glowPower(false);
    this.glowing = false;
    if (this.rig) {
      this.rig.group.removeFromParent();
      this.rig.dispose();
      this.rig = null;
    }
    this.model = null;
    this.cd = null;
    this.spec = null;
    this.pose = null;
    this.brakeKey = false;
    this.brakePointer = false;
    this.ctx.keys.use(['car']);
    this.show(false);
  }

  /** The dash's height on this screen, px. */
  dashHeight(small: boolean): number {
    return this.on ? (small ? 214 : 168) : 0;
  }

  gear(name: string): void {
    if (!this.spec || (name !== 'N' && !this.spec.control.gears.some((g) => g.name === name))) return;
    this.drive?.loadCommand({ kind: 'vehicle', action: 'gear', gear: name });
  }

  private setLeftBraked(on: boolean): void {
    if (!this.cd) return;
    this.leftBraked = on;
    this.drive?.loadCommand({ kind: 'vehicle', action: 'wheelBrake', wheel: this.cd.driven[0], value: on ? WHEEL_BRAKE : 0 });
    this.$('lift-wheel-brake').setAttribute('aria-pressed', String(on));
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
    const button = this.$('lift-mute');
    button.innerHTML = this.muted ? SOUND_OFF : SOUND_ON;
    button.setAttribute('aria-pressed', String(this.muted));
    button.setAttribute('aria-label', this.muted ? t('Увімкнути звук') : t('Вимкнути звук'));
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.drive;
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
    if (this.drive !== drive) return;
    drive.start();
    this.starting = false;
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
    this.pedal.frame(dt);
    this.height = Math.min(LIFT.heightM, this.height + (dt * LIFT.heightM) / RAISE_S);
    model.group.position.y = this.height * 10;
    this.rig?.setHeight(this.height);
    const pressed = this.brakePointer || this.brakeKey;
    this.brakeValue += ((pressed ? PEDAL_BRAKE : 0) - this.brakeValue) * Math.min(1, BRAKE_RATE * dt);
    if (this.brakeValue < 0.005) this.brakeValue = 0;
    const brake = Math.round(this.brakeValue * 100) / 100;
    if (brake !== this.brakeSent) {
      this.brakeSent = brake;
      drive.loadCommand({ kind: 'vehicle', action: 'brake', value: brake });
      this.$('lift-brake-fill').style.height = `${brake * 100}%`;
      this.$('lift-brake').setAttribute('aria-valuenow', String(Math.round(brake * 100)));
    }

    const snap = this.ctx.audio.snapshot;
    const v = snap?.vehicle;
    if (!snap || !v) return;
    const spec = model.engine.spec;
    const running = snap.state === 'running' || snap.state === 'cranking';
    this.tacho.update(snap.rpm, running && snap.fuelCut && snap.rpm > spec.redlineRpm - 200);
    if (running !== this.ignition.on && !this.starting) this.ignition.show(running);
    const r = liftReadings(snap, this.cd.driven, this.leftBraked);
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
    frame.gearbox = shown;
    frame.chassis.front.spin = [view.wheels[FL]!, view.wheels[FR]!];
    frame.chassis.rear.spin = [view.wheels[RL]!, view.wheels[RR]!];

    // The power's way glows while a gear holds and the clutch passes torque to the wheels.
    const glow = v.gear !== 'N' && v.clutch > 0.5 && running;
    if (glow !== this.glowing) {
      this.glowing = glow;
      model.glowPower(glow);
    }
  }

  private drawDash(r: LiftReadings): void {
    const s = this.shown;
    const set = (id: string, key: keyof typeof s, text: string): void => {
      if (s[key] === text) return;
      s[key] = text;
      this.$(id).textContent = text;
    };
    set('lift-kmh', 'kmh', num(r.kmh));
    set('lift-gear-now', 'gear', r.gear === r.selected ? r.gear : `${r.gear}→${r.selected}`);
    const rpm = (value: number): string => t('{rpm} об/хв', { rpm: num(value) });
    set('lift-crank', 'crank', rpm(r.crankRpm));
    set('lift-left', 'left', rpm(r.leftRpm));
    set('lift-right', 'right', rpm(r.rightRpm));
    set('lift-case', 'case', rpm(r.caseRpm));
    if (r.selected !== s.pressed) {
      s.pressed = r.selected;
      for (const b of this.$('lift-gears').querySelectorAll<HTMLButtonElement>('button[data-gear]')) b.setAttribute('aria-pressed', String(b.dataset.gear === r.selected));
    }
    const text = this.captionText(r);
    if (text !== s.caption) {
      s.caption = text;
      this.$('lift-caption-text').textContent = text;
    }
  }

  /** What the scenario's step shows, in words. */
  private captionText(r: LiftReadings): string {
    const cd = this.cd!;
    switch (r.stage) {
      case 'off':
        return t('Авто стоїть на лапах підйомника, колеса висять. Запустіть двигун (S).');
      case 'neutral':
        return t('Нейтраль: колінвал і первинний вал крутяться, а колеса стоять. Увімкніть передачу (1–6), і автозчеплення рушить само.');
      case 'coasting':
        return t('Нейтраль: двигун від коліс відключено, і вони крутяться самі, поки їх не зупинить тертя в маточинах.');
      case 'shifting':
        return t('Автозчеплення розмикається, синхронізатор вирівнює оберти, і муфта вмикає передачу {gear}.', { gear: r.selected });
      case 'braking':
        return t('Гальмо: колеса зупиняються. Автозчеплення при цьому розмикається, і двигун не глухне. Без нього довелося б вичавити педаль зчеплення, як у житті.');
      case 'wheel-braked':
        return t(
          'Ліве колесо пригальмоване, і диференціал віддає правому {right} об/хв, удвічі більше за корпус ({case} об/хв): ω_п = 2ω_к − ω_л. Гвинтовий самоблок Civic тут не допомагає: праве колесо висить без опору, тож блокуватися нема від чого (TBR × 0 = 0), і тримає лише попереднє стиснення, якого тут немає. Та сама слабкість у колеса, що зірвалося в повітря або на лід.',
          { right: num(r.rightRpm), case: num(r.caseRpm) },
        );
      case 'uneven':
        return t('Колеса крутяться по-різному: ліве {left} об/хв, праве {right} об/хв. Диференціал тримає лише їхню суму, ω_л + ω_п = 2ω_к, а різницю на підйомнику гасить тільки тертя в маточинах, тож вона тримається довго.', {
          left: num(r.leftRpm),
          right: num(r.rightRpm),
        });
      case 'gear': {
        // Reverse's ratio is negative, the wheels turning backward; the caption counts how much slower.
        const ratio = this.spec ? overallRatio(cd, this.spec, r.gear) : null;
        if (!ratio) return '';
        const total = Math.abs(ratio);
        const fd = cd.drive.finalDrive.ratio;
        return t('Передача {gear}: колеса крутяться в {total} раза повільніше за колінвал, {i} у коробці × {fd} у головній передачі. Світиться шлях потужності: пара передачі, головна передача, диференціал, піввісі, колеса.', {
          gear: r.gear,
          total: num(total, 2),
          i: num(total / fd, 3),
          fd: num(fd, 3),
        });
      }
    }
  }

  private show(on: boolean): void {
    for (const el of this.dash) el.hidden = !on;
    this.caption.hidden = !on;
    document.body.classList.toggle('car-lift', on);
  }
}
