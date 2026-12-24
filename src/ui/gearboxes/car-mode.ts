// The car mode of a gearbox page (stage K3a, the smallest version): the page's car on its drivetrain as the
// load on the shared Drive's crank. The engine drives the clutch, the gearbox the panel has set, the final drive, the
// wheels and the car along the road (VehicleLoad); the audio thread steps it while sound is on and the main-thread copy
// otherwise, and Drive hands the car's state between them, so muting mid-drive keeps the speed.
//
// The dash reads only drive.snapshot() (car-readings.ts): the speed, the gear, the clutch. The gate and the keys ask
// for a gear and the auto clutch does the rest; B and the brake pedal brake. The 3D turns every member of the box by
// the drivetrain's base angles (DrivePose), and the inset shows a driven wheel on the road.
//
// The full dash (stage K3b): the H-gate (gate.ts), the clutch pedal on C, which takes over from the auto clutch when
// pressed, the shift hints, and the drive panel in the left panel (drive-panel.ts): the helpers, the road, the clutch's
// heat, the times and the charts. An engine that stops while the visitor did not shut it off has stalled, and the dash
// says so; with the clutch the driver's own, it starts only in neutral or with the pedal down.

import type { Drive, DriveSnapshot } from '../../audio/drive.ts';
import type { ListenPosition } from '../../audio/synth.ts';
import { carById } from '../../data/cars.ts';
import { driveCarById } from '../../data/drive-cars.ts';
import { engineById } from '../../data/engines.ts';
import { catalogueTorqueMap } from '../../designer/torque-map.ts';
import { vehicleLoadSpec } from '../../drivetrain/car-load.ts';
import type { Shoe } from '../../tyres/shoes.ts';
import { carDriveOf, type CarDrive, type CarDriveRecords } from '../../drivetrain/car-model.ts';
import { mapWithRipple } from '../../drivetrain/dmf-lab.ts';
import type { GearboxRecord } from '../../drivetrain/catalogue.ts';
import { DrivePose } from '../../drivetrain/drive-pose.ts';
import { clampPedal, DMF_IDLE_DAMPER } from '../../drivetrain/elements.ts';
import type { LayshaftDesc } from '../../drivetrain/layouts/layshaft.ts';
import type { TransaxleDesc } from '../../drivetrain/layouts/transaxle.ts';
import type { TablePose } from '../../drivetrain/table-drive.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { dashKeys, keyMark } from '../../shell/key-words.ts';
import type { RunStore } from '../../shell/section.ts';
import type { DynoRuns } from '../dyno/dyno-panel.ts';
import { PAGE_LASH, type CarDemo, type CarDemoStep, type CarVariant, type DemoControls, type DemoView } from './car-demos.ts';
import { footPedalKeys } from '../widgets/foot-pedal.ts';
import { carReadings, type ClutchState } from './car-readings.ts';
import { DrivePanel, gradeRad, type DriveSettings } from './drive-panel.ts';
import { dmfDemo } from './dmf-demo.ts';
import { gearSoundDemo } from './gear-sound-demo.ts';
import { smgDemo } from './smg-demo.ts';
import { shuntDemo } from './shunt-demo.ts';
import { Gate, gateLayout } from './gate.ts';
import { DYNO_RUNS_KEY, shiftHint } from './traction.ts';
import type { TableDesc } from './table-layouts.ts';
import { WheelRoad, wheelSlip } from './wheel-road.ts';
import type { PageLookup } from './page-scope.ts';
import { registerLoad } from '../../engine/load-registry.ts';
import { VehicleLoad } from '../../vehicle/vehicle-load.ts';
import type { BodyCarId } from '../../data/ids.ts';
import { Radians, type Seconds } from '../../shared/units.ts';

registerLoad('vehicle', VehicleLoad);

/** The brake key eases the pedal toward this far, of floored [estimate: a firm stop that does not lock dry tyres]. */
const KEY_BRAKE = 0.6;
/** How fast the brake key presses and lets go, 1/s. */
const KEY_RATE_ON = 5;
const KEY_RATE_OFF = 12;
/** The clutch key presses the pedal down at this rate, 1/s, and lets it up linearly at the second, so a pull-away on keys can be fed [estimate]. */
const CLUTCH_KEY_DOWN = 8;
const CLUTCH_KEY_UP = 0.6;
/** Below this the pedal does not hold the clutch open: pedalClamp's band starts at 0.75 (elements.ts). */
const CLUTCH_DOWN = 0.75;
/** The keys the sentences name; none on a touch screen. */
const KEYS = dashKeys();
/** The stall message stays this long, s. */
const STALL_S = 6;

const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });

const CLUTCH_TEXT: Record<ClutchState, () => string> = {
  locked: () => t('замкнене'),
  slipping: () => t('ковзає'),
  open: () => t('розімкнене'),
};

/**
 * The records of a page's car with the box and the final drive the panel has set: the car drives what the visitor sees
 * on the table. The engine's torque map is the catalogue's, as on the dyno. A transaxle (stage K6a) holds its final
 * drive in its own description, so the axle's figure is the layshaft box's only.
 */
export function pageCarRecords(carId: BodyCarId, gearbox: GearboxRecord, desc: TableDesc, finalDrive: number): CarDriveRecords {
  const car = carById(carId);
  const drive = driveCarById(carId);
  const engine = car && engineById(car.engine);
  if (!car || !drive || !engine) throw new Error(`${carId}: the car mode needs the car, its drive record and its engine`);
  const kind = gearbox.layout.kind;
  if (kind !== 'layshaft' && kind !== 'transaxle') throw new Error(`${carId}: the car mode drives a layshaft box or a transaxle, not a ${kind} one`);
  const layout: GearboxRecord['layout'] = kind === 'transaxle' ? { kind, desc: desc as TransaxleDesc } : { kind, desc: desc as LayshaftDesc };
  return {
    car,
    drive: layout.kind === 'layshaft' ? { ...drive, finalDrive: { ...drive.finalDrive, ratio: finalDrive } } : drive,
    gearbox: { ...gearbox, layout },
    map: catalogueTorqueMap(engine),
  };
}

export class CarMode {
  private readonly root: PageLookup;
  private readonly drive: () => Drive;
  private readonly shod: (tyre: Shoe) => void;
  readonly inset: WheelRoad;
  private cd: CarDrive | null = null;
  /** The records the car on the crank was built from. */
  private records: CarDriveRecords | null = null;
  /** A demonstration's variant of the car on the crank (stage K18b), or null for the car's own. */
  private variant: CarVariant | null = null;
  /** The car last on the crank: its helpers stay as the visitor left them until another car comes. */
  private lastCar = '';
  private pose: DrivePose | null = null;
  /** The driven wheel the inset shows. */
  private wheel = 2;
  /** The brake: from the pedal on screen, from the key, and what was last sent. */
  private brakePointer = 0;
  private brakeKey = false;
  private brakeKeyValue = 0;
  private brakeSent = -1;
  private shown = { kmh: '', gear: '', speed: '', clutch: '', disc: '', hint: '' };
  /** The synchroniser's crunches the hint has told of (stage K4). */
  private crunchesSeen = 0;
  /** The clutch pedal: from the pointer, from the key (held, and where it has got to), and what was last sent. */
  private clutchPointer: number | null = null;
  private clutchKey = false;
  private clutchKeyValue = 0;
  private clutchSent = -1;
  readonly gate: Gate;
  readonly panel: DrivePanel;
  /** Where the sound was heard from before the car took it over: the engine pages get it back on leaving. */
  private listenBefore: ListenPosition | null = null;
  /** The engine was running on the last frame, and the visitor has asked it to stop since. */
  private wasRunning = false;
  private stopAsked = false;
  /** Seconds the stall message has left, and a message the section asked to show for a while. */
  private stalledFor = 0;
  private note: { text: string; left: number } | null = null;
  /** A demonstration driving the car: the step running, and whether it has done its part. */
  /**
   * A demonstration driving the car: the step running, whether it has done its part, and whether it still holds the
   * pedals (a finished step leaves the car held where it stopped until the visitor touches a pedal).
   */
  private demo: { step: CarDemoStep; done: boolean; held: boolean; controls: DemoControls; view: DemoView; clock: number } | null = null;

  /** `shod` hears which tyres the car goes on, whoever chose them: the page keeps them in its address. */
  constructor(root: PageLookup, drive: () => Drive, runs: RunStore, engineHref: () => string, shod: (tyre: Shoe) => void) {
    this.shod = shod;
    this.root = root;
    this.drive = drive;
    this.inset = new WheelRoad(root);
    this.gate = new Gate(this.el('gbx-gate'), { gear: (name) => this.gear(name) });
    this.panel = new DrivePanel(root, {
      settings: (s) => this.applySettings(s),
      engineHref,
      runs: () => runs.get<DynoRuns>(DYNO_RUNS_KEY),
    });
    this.listenClutch();
    const pedal = this.el('gbx-brake');
    const fromPointer = (event: PointerEvent): void => {
      const box = pedal.getBoundingClientRect();
      this.brakePointer = Math.min(1, Math.max(0.15, (box.bottom - event.clientY) / box.height));
    };
    pedal.addEventListener('pointerdown', (event) => {
      pedal.setPointerCapture(event.pointerId);
      this.handBack();
      fromPointer(event);
    });
    pedal.addEventListener('pointermove', (event) => {
      if (pedal.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    const release = (): void => {
      this.brakePointer = 0;
    };
    pedal.addEventListener('pointerup', release);
    pedal.addEventListener('pointercancel', release);
    footPedalKeys(pedal, {
      value: () => this.brakePointer,
      set: (value) => {
        this.handBack();
        this.brakePointer = value;
      },
      hold: (on) => this.holdBrakeKey(on),
    });
    window.addEventListener('blur', () => {
      this.brakePointer = 0;
      this.brakeKey = false;
      this.clutchKey = false;
    });
  }

  private listenClutch(): void {
    const pedal = this.el('gbx-clutch');
    const fromPointer = (event: PointerEvent): void => {
      const box = pedal.getBoundingClientRect();
      this.clutchPointer = Math.min(1, Math.max(0, (box.bottom - event.clientY) / box.height));
    };
    pedal.addEventListener('pointerdown', (event) => {
      pedal.setPointerCapture(event.pointerId);
      this.handBack();
      this.takeClutch(false);
      fromPointer(event);
    });
    pedal.addEventListener('pointermove', (event) => {
      if (pedal.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    // Let go with the pointer and the pedal springs up at once: that is how a car is stalled on purpose.
    const release = (): void => {
      this.clutchPointer = null;
      if (!this.clutchKey) this.clutchKeyValue = 0;
    };
    pedal.addEventListener('pointerup', release);
    pedal.addEventListener('pointercancel', release);
    footPedalKeys(pedal, {
      // From where the auto clutch has it, so that the first step does not let it slam shut.
      value: () => (this.panel.settings.autoClutch ? this.autoPedal() : this.clutchPedal),
      set: (value) => {
        this.handBack();
        this.takeClutch(false);
        if (value > 0) this.clutchPointer = value;
        else release();
      },
      hold: (on) => {
        this.holdClutchKey(on);
        // The key's pedal goes on from where the arrows left it.
        if (on && this.clutchPointer !== null) {
          this.clutchKeyValue = Math.max(this.clutchKeyValue, this.clutchPointer);
          this.clutchPointer = null;
        }
      },
    });
  }

  /**
   * The driver's foot on the clutch: the auto clutch lets go of it. The key's pedal starts where the auto clutch had
   * it, so taking over does not slam it shut; the pointer sets the pedal where it presses.
   */
  private takeClutch(byKey: boolean): void {
    if (this.panel.settings.amt && this.cd?.gearbox.amt) return;
    if (this.panel.settings.autoClutch) {
      if (byKey) this.clutchKeyValue = Math.max(this.clutchKeyValue, this.autoPedal());
      this.panel.set({ autoClutch: false });
    }
  }

  /** The pedal position the auto clutch's clamp stands for now. */
  private autoPedal(): number {
    const f = this.drive().snapshot().vehicle;
    return f ? clampPedal(f.clutch) : 0;
  }

  holdClutchKey(on: boolean): void {
    if (on) {
      this.handBack();
      this.takeClutch(true);
    }
    this.clutchKey = on;
  }

  /**
   * The visitor reaches for a pedal after a demonstration's step has done its part: the step lets go of the pedals it
   * held. The clutch stays where the step left it, on the key's pedal, so it comes up from there and does not snap shut.
   */
  handBack(): void {
    const demo = this.demo;
    if (!demo?.done || !demo.held) return;
    demo.held = false;
    if (this.clutchPointer !== null) this.clutchKeyValue = Math.max(this.clutchKeyValue, this.clutchPointer);
    this.clutchPointer = null;
    this.brakePointer = 0;
  }

  /** The clutch pedal now, 0 up … 1 floored. */
  get clutchPedal(): number {
    return this.clutchPointer ?? this.clutchKeyValue;
  }

  /** The panel's settings on the car on the crank. */
  private applySettings(s: DriveSettings): void {
    if (!this.cd) return;
    const drive = this.drive();
    drive.loadCommand({ kind: 'vehicle', action: 'autoClutch', on: s.autoClutch });
    drive.loadCommand({ kind: 'vehicle', action: 'revMatch', on: s.revMatch });
    // A box with an automated manual (stage K17b): its actuator has the clutch, so the pedal leaves the dash.
    const amt = !!this.cd.gearbox.amt && s.amt;
    drive.loadCommand({ kind: 'vehicle', action: 'amt', on: amt });
    this.el('gbx-clutch').hidden = amt;
    drive.loadCommand({ kind: 'vehicle', action: 'road', gradeRad: Radians(gradeRad(s.gradePct)), surfaceMu: this.panel.surfaceMu(this.cd.car.tyre.id) });
    this.shod(s.tyre);
    drive.loadCommand({ kind: 'vehicle', action: 'teeth', spur: s.spur });
    this.listenBefore ??= drive.listenPosition;
    drive.setListen(s.listen);
    drive.setGearOnly(s.gearOnly);
    // Handed back to the auto clutch, the pedal is no longer where the arrows left it.
    if (s.autoClutch && !this.demo?.held) this.clutchPointer = null;
    this.clutchSent = -1;
    this.el('gbx-clutch-key').textContent = s.autoClutch ? t('авто') : keyMark('KeyC');
  }

  /** Why the engine cannot be started now, or null: with the driver's clutch, only in neutral or with it down. */
  startBlocked(): string | null {
    const f = this.drive().snapshot().vehicle;
    if (!this.cd || !f || this.panel.settings.autoClutch) return null;
    if (f.lever === 'N' || this.clutchPedal >= CLUTCH_DOWN) return null;
    return t('Щоб завести, вичавіть зчеплення{clutch} або поставте нейтраль{neutral}.', KEYS);
  }

  /**
   * A step of a demonstration drives the car from now: the pedals and the lever are its until it is stopped. `gas`
   * and `start` are the section's (its pedal and its ignition).
   */
  startDemo(demo: CarDemo, at: number, host: { gas(value: number): void; start(): void }): CarDemoStep {
    const step = demo.steps[at]!;
    const controls: DemoControls = {
      gas: (v) => host.gas(v),
      clutch: (v) => (this.clutchPointer = v),
      gear: (name) => this.gear(name),
      brake: (v) => (this.brakePointer = v),
      settings: (patch) => this.panel.set(patch),
      start: () => host.start(),
      variant: (o) => this.useVariant(o),
    };
    // A step that wants another car asks for it; any other drives the car's own.
    this.useVariant(null);
    const view: DemoView = { rpm: 0, speed: 0, gear: 'N', shift: 'engaged', accel: 0, running: false, launchJ: 0, clutchJ: 0, clutchC: 0, slip: 0 };
    this.demo = { step, done: false, held: true, controls, view, clock: Number.NaN };
    return step;
  }

  /** Demonstration 16's first half for the car on the crank (dmf-demo.ts): in this chunk, with the drivetrain model. */
  dmfDemo(): CarDemo {
    if (!this.cd) throw new Error('the dual-mass flywheel demonstration needs the car on the crank');
    return dmfDemo(this.cd);
  }

  /** Demonstration 16's second half, the shunt, for the car on the crank (shunt-demo.ts). */
  shuntDemo(): CarDemo {
    if (!this.cd) throw new Error('the shunt demonstration needs the car on the crank');
    return shuntDemo(this.cd);
  }

  /** Demonstration 5, the sound of the teeth, for the car on the crank (gear-sound-demo.ts). */
  gearSoundDemo(): CarDemo {
    if (!this.cd) throw new Error('the sound of the teeth needs the car on the crank');
    return gearSoundDemo(this.cd);
  }

  /** Demonstration 15's automated-manual half for the car on the crank (smg-demo.ts): its box must have an AMT. */
  smgDemo(): CarDemo {
    if (!this.cd) throw new Error('the SMG demonstration needs the car on the crank');
    return smgDemo(this.cd);
  }

  /**
   * A demonstration's variant of the page's car on the crank, standing in neutral with the engine as it was (stage
   * K18b): the same records with a dual-mass flywheel, the firing torque or another backlash. Null brings the car's own
   * back. Each swap is a new load, so the car starts at rest; the steps that ask for one leave the car standing.
   */
  useVariant(o: CarVariant | null): void {
    const records = this.records;
    if (!this.cd || !records) return;
    if (o === null && this.variant === null) return;
    this.variant = o;
    const cd = o === null ? this.cd : carDriveOf(records, { lashScale: o.lashScale ?? PAGE_LASH, ...(o.flywheel === 'dmf' ? { damper: DMF_IDLE_DAMPER } : {}) });
    const spec = vehicleLoadSpec(cd);
    if (o?.ripple) {
      spec.ripple = true;
      // The firing torque's table comes with the first step that asks for it; the map's mean torque stays the same.
      const engine = engineById(records.car.engine);
      if (engine) this.drive().setTorqueMap(mapWithRipple(records.map, engine));
    }
    this.drive().setLoad(spec);
    this.brakeSent = -1;
    this.clutchSent = -1;
    this.applySettings(this.panel.settings);
  }

  /** The demonstration lets go of the pedals; the car stays as it is, its own again if a step had swapped it. */
  stopDemo(): void {
    if (!this.demo) return;
    this.demo = null;
    this.useVariant(null);
    this.clutchPointer = null;
    this.brakePointer = 0;
  }

  /** The step running has done its part. */
  get demoDone(): boolean {
    return this.demo?.done ?? false;
  }

  /** What the step running came to, in numbers. */
  demoResult(): string {
    return this.demo?.step.result() ?? '';
  }

  /** The car on the crank, as its records derive it. */
  get carDrive(): CarDrive | null {
    return this.cd;
  }

  /** The visitor shut the engine off: its stop is not a stall. */
  stopping(): void {
    this.stopAsked = true;
  }

  /** Shows a line in the hint's place for a few seconds. */
  say(text: string, seconds = 4): void {
    this.note = { text, left: seconds };
  }

  get on(): boolean {
    return this.cd !== null;
  }

  /** The car of these records on the crank, standing in neutral; the Drive's engine is already the car's. */
  enter(records: CarDriveRecords): CarDrive {
    const cd = carDriveOf(records, { lashScale: PAGE_LASH });
    this.cd = cd;
    this.records = records;
    this.variant = null;
    const spec = vehicleLoadSpec(cd);
    this.pose = new DrivePose(cd.box, spec.drivetrain);
    this.wheel = cd.driven[0];
    const drive = this.drive();
    drive.setTorqueMap(cd.map);
    drive.setLoad(spec);
    this.brakeSent = -1;
    this.clutchSent = -1;
    this.clutchPointer = null;
    this.clutchKey = false;
    this.clutchKeyValue = 0;
    this.shown = { kmh: '', gear: '', speed: '', clutch: '', disc: '', hint: '' };
    this.stalledFor = 0;
    this.note = null;
    this.stopAsked = false;
    this.wasRunning = drive.snapshot().state === 'running';
    const layout = records.gearbox.layout;
    this.gate.setLayout(layout.kind === 'layshaft' ? gateLayout(layout.desc.sleeves, layout.desc.gateForward) : layout.kind === 'transaxle' ? gateLayout(layout.desc.sleeves, 'front') : gateLayout([]));
    // Another car brings its own helpers: rev matching starts on where the maker fits it (the Civic's Rev-Match).
    // A box with an automated manual starts with its actuator shifting, the way the variant shows it.
    if (cd.car.id !== this.lastCar) this.panel.set({ revMatch: cd.drive.revMatch ?? false, amt: !!cd.gearbox.amt });
    this.lastCar = cd.car.id;
    this.panel.enter(cd);
    // The car is new on the crank, standing in neutral: the visitor's helpers and road go on it.
    this.applySettings(this.panel.settings);
    this.show(true);
    this.el('gbx-clutch').hidden = !!cd.gearbox.amt && this.panel.settings.amt;
    return cd;
  }

  /** Off the crank: the engine runs free again. */
  leave(): void {
    if (!this.cd) return;
    this.cd = null;
    this.records = null;
    this.variant = null;
    this.pose = null;
    this.brakePointer = 0;
    this.brakeKey = false;
    this.brakeKeyValue = 0;
    this.clutchPointer = null;
    this.clutchKey = false;
    this.clutchKeyValue = 0;
    this.demo = null;
    this.panel.leave();
    const drive = this.drive();
    drive.setLoad(null);
    drive.setTorqueMap(null);
    // The sound settings are the car's: the engine is heard again, from where it was before.
    drive.setGearOnly(false);
    if (this.listenBefore) drive.setListen(this.listenBefore);
    this.listenBefore = null;
    this.show(false);
  }

  gear(name: string): void {
    if (this.cd) this.drive().loadCommand({ kind: 'vehicle', action: 'gear', gear: name });
  }

  holdBrakeKey(on: boolean): void {
    if (on) this.handBack();
    this.brakeKey = on;
  }

  /**
   * The car's frame: the pedals sent, the dash, the gate, the panel and the inset drawn, and the box's pose, or null
   * before the first frame. `panelShown`: the drive panel is on screen, so its figures are worth writing.
   */
  frame(dt: number, snap: DriveSnapshot | null, panelShown = true): TablePose | null {
    if (!this.cd) return null;
    this.sendClutch(dt);
    const target = this.brakeKey ? KEY_BRAKE : 0;
    this.brakeKeyValue += (target - this.brakeKeyValue) * Math.min(1, (this.brakeKey ? KEY_RATE_ON : KEY_RATE_OFF) * dt);
    if (this.brakeKeyValue < 0.005) this.brakeKeyValue = 0;
    const brake = Math.round(Math.max(this.brakePointer, this.brakeKeyValue) * 100) / 100;
    if (brake !== this.brakeSent) {
      this.brakeSent = brake;
      this.drive().loadCommand({ kind: 'vehicle', action: 'brake', value: brake });
      const pedal = this.el('gbx-brake');
      this.el('gbx-brake-fill').style.height = `${brake * 100}%`;
      pedal.setAttribute('aria-valuenow', String(Math.round(brake * 100)));
    }
    const vehicle = snap?.vehicle;
    const readings = snap && carReadings(snap);
    if (!vehicle || !readings || !this.pose) return null;
    const s = this.shown;
    const kmh = num(readings.kmh);
    const gear = readings.gear === readings.selected ? readings.gear : `${readings.gear}→${readings.selected}`;
    const speed = t('{kmh} км/год', { kmh });
    const clutch = CLUTCH_TEXT[readings.clutch]();
    if (kmh !== s.kmh) this.el('gbx-kmh').textContent = s.kmh = kmh;
    if (gear !== s.gear) this.el('gbx-gear-now').textContent = s.gear = gear;
    if (speed !== s.speed) this.el('gbx-car-speed').textContent = s.speed = speed;
    if (clutch !== s.clutch) this.el('gbx-car-clutch').textContent = s.clutch = clutch;
    const disc = t('{c} °C', { c: num(vehicle.clutchC) });
    if (disc !== s.disc) this.el('gbx-car-disc').textContent = s.disc = disc;
    this.gate.frame(dt, readings.selected, readings.gear);
    this.showHint(snap!, readings.gear, dt);
    this.panel.frame(vehicle, snap!.rpm, dt, panelShown);
    const demo = this.demo;
    if (demo && !demo.done && dt > 0) {
      const v = demo.view;
      v.rpm = snap!.rpm;
      v.speed = vehicle.speed;
      v.gear = vehicle.gear;
      v.shift = vehicle.shift;
      v.accel = vehicle.accel;
      v.running = snap!.state === 'running';
      v.launchJ = this.panel.meter.figures.launchJ;
      v.clutchJ = vehicle.clutchJ;
      v.clutchC = vehicle.clutchC;
      v.slip = wheelSlip(vehicle, this.wheel).slip;
      // The step's time goes by the car's own clock, as the dash's times do: the page caps a frame at 0.1 s, so on a
      // device drawing fewer than ten frames a second its time would fall behind the car's ("two seconds" of rolling
      // back would be ten). The page's time stands in only where the car's clock went back (another car).
      const clock = vehicle.time - demo.clock;
      demo.clock = vehicle.time;
      demo.done = demo.step.frame(v, demo.controls, clock >= 0 ? clock : dt);
    }
    if (this.panel.settings.autoClutch) this.fillClutch(1 - vehicle.clutch);
    this.inset.draw(vehicle, this.wheel);
    return this.pose.update(vehicle, dt as Seconds);
  }

  /** The clutch pedal's key eased, and the pedal sent to the car when it moved. */
  private sendClutch(dt: number): void {
    if (this.clutchKey) this.clutchKeyValue += (1 - this.clutchKeyValue) * Math.min(1, CLUTCH_KEY_DOWN * dt);
    else this.clutchKeyValue = Math.max(0, this.clutchKeyValue - CLUTCH_KEY_UP * dt);
    if (this.panel.settings.autoClutch) return;
    const pedal = Math.round(this.clutchPedal * 100) / 100;
    if (pedal === this.clutchSent) return;
    this.clutchSent = pedal;
    this.drive().loadCommand({ kind: 'vehicle', action: 'clutch', pedal });
    this.fillClutch(pedal);
  }

  /** The clutch pedal drawn this far down, %; written only when it moves (the auto clutch's comes every frame). */
  private clutchFilled = -1;

  private fillClutch(value: number): void {
    const pct = Math.round(value * 100);
    if (pct === this.clutchFilled) return;
    this.clutchFilled = pct;
    this.el('gbx-clutch-fill').style.height = `${pct}%`;
    this.el('gbx-clutch').setAttribute('aria-valuenow', String(pct));
  }

  /** A stall, a note, or the gear a driver would want now, in the line under the dash's figures. */
  private showHint(snap: DriveSnapshot, gear: string, dt: number): void {
    const running = snap.state === 'running' || snap.state === 'cranking';
    if (this.wasRunning && !running && !this.stopAsked) this.stalledFor = STALL_S;
    if (running) this.stopAsked = false;
    this.wasRunning = running;
    this.stalledFor = Math.max(0, this.stalledFor - dt);
    const crunches = snap.vehicle?.crunches ?? 0;
    if (crunches > this.crunchesSeen) this.say(t('Хрускіт: оберти не вирівнялися, і муфта проскочила кільце синхронізатора. Вичавіть зчеплення{clutch} або вирівняйте оберти: перед нижчою передачею дайте газу в нейтралі, перед вищою відпустіть газ.', KEYS), 5);
    this.crunchesSeen = crunches;
    if (this.note && (this.note.left -= dt) <= 0) this.note = null;
    let text = '';
    if (this.note) text = this.note.text;
    else if (this.stalledFor > 0 && !running) text = t('Двигун заглух: зчеплення замкнулося, а обертів не вистачило. Вичавіть зчеплення{clutch} або поставте нейтраль і заведіть знову.', KEYS);
    else if (this.panel.settings.hints && running && snap.vehicle && snap.vehicle.shift === 'engaged') {
      const hint = shiftHint(this.cd!, gear, snap.rpm, snap.vehicle.speed, snap.throttle);
      if (hint) text = hint.direction === 'up' ? t('Перемкніть вище: {gear}', { gear: hint.to }) : t('Перемкніть нижче: {gear}', { gear: hint.to });
    }
    if (text === this.shown.hint) return;
    this.shown.hint = text;
    const el = this.el('gbx-hint');
    el.textContent = text;
    el.hidden = !text;
  }

  private show(on: boolean): void {
    for (const id of ['gbx-speedo', 'gbx-brake', 'gbx-clutch', 'gbx-car-figures', 'gbx-wheel-road', 'gbx-gate', 'gbx-drive']) this.el(id).hidden = !on;
    // The table's figures give way to the road and the charts in 'Performance'; the settings stay (a box changed there
    // goes onto the car, standing in neutral).
    for (const id of ['gbx-table-figures', 'gbx-gears', 'gbx-figures']) this.el(id).hidden = on;
    if (!on) this.el('gbx-hint').hidden = true;
    document.body.classList.toggle('gbx-car', on);
  }

  private el(id: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`#${id}`)!;
  }
}
