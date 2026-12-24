// The automatic page's car mode (stage K12b): the GR Supra on its 8HP51 as the load on the shared Drive's crank
// (AutomaticLoad), stepped on the audio thread while sound is on and by the main-thread copy otherwise. The visitor
// has the selector P R N D M (and − / + for M, which from D switch to M, as the paddles do), the accelerator and the
// brake; the control does the rest: the shift map, the kickdown, the lock-up. The dash reads only drive.snapshot():
// the speed, the selector and the gear, the shift's phase, the lock-up. The 3D turns every member of the box by the
// drivetrain's base angles, as DrivePose does for the manual box, with the elements the control holds closed lit and
// the converter's wheels at their own speeds.

import type { Drive, DriveSnapshot } from '../../../audio/drive.ts';
import type { AutomaticDrive } from '../../../drivetrain/automatic-car.ts';
import type { Selector } from '../../../drivetrain/control/automatic.ts';
import { memberIndex, PUMP, TURBINE } from '../../../drivetrain/core.ts';
import type { StateInfo } from '../../../drivetrain/topology.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { PlanetaryFrame } from '../../../scene/gearbox/planetary-model.ts';
import { RPM_PER_RAD_S } from '../../../shared/units.ts';
import { AutomaticLoad, type AutomaticLoadSpec } from '../../../vehicle/automatic-load.ts';
import { footPedalKeys } from '../../widgets/foot-pedal.ts';
import type { PageLookup } from '../page-scope.ts';
import { registerLoad } from '../../../engine/load-registry.ts';

registerLoad('automatic', AutomaticLoad);

const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 0 });
const TAU = Math.PI * 2;
/** The brake key eases the pedal toward this far, and how fast it presses and lets go, 1/s (as the manual car's). */
const KEY_BRAKE = 0.6;
const KEY_RATE_ON = 5;
const KEY_RATE_OFF = 12;
/** How long a selector move waits for a frame that shows it, s. */
const ASKED_S = 1;
/** An element counts as closed in the picture above this clamp share. */
const CLOSED = 0.5;

const PHASE_TEXT: Record<string, () => string> = {
  engaged: () => '',
  engage: () => t('вмикається'),
  fill: () => t('заповнення'),
  torque: () => t('фаза моменту'),
  inertia: () => t('інерційна фаза'),
  finish: () => t('дотискання'),
  swap: () => t('перехоплення'),
};

export class AutomaticCarMode {
  private readonly root: PageLookup;
  private readonly drive: () => Drive;
  private ad: AutomaticDrive | null = null;
  private spec: AutomaticLoadSpec | null = null;
  /** The core's member of each of the box's members, and the converter's two wheels. */
  private rows = new Int32Array(0);
  private pump = -1;
  private turbine = -1;
  private elementIds: string[] = [];
  private readonly gears = new Map<string, StateInfo>();
  private readonly pose: PlanetaryFrame & { angles: number[]; meshPower: number[] } = {
    angles: [], meshPower: [], closed: new Set<string>(), converter: { pump: 0, turbine: 0, stator: 0, flow: 0, strength: 0 },
  };
  private readonly closed = new Set<string>();
  private brakePointer = 0;
  private brakeKey = false;
  private brakeKeyValue = 0;
  private brakeSent = -1;
  private shown = { kmh: '', gear: '', lockup: '', shift: '', selector: '', elements: '' };
  private note: { text: string; left: number } | null = null;
  /**
   * The selector the visitor last moved to, until a frame shows it (or for ASKED_S): the frames come from the audio
   * thread or a slow main-thread step, so a start right after a move would otherwise read the old lever.
   */
  private asked: { selector: Selector; left: number } | null = null;
  private readonly showSelector: (selector: string) => void;

  /**
   * `showSelector` shows the lever's position on the page's gear selector (P R N D, or M from a tap), whose clicks the
   * page sends to select() and tap().
   */
  constructor(root: PageLookup, drive: () => Drive, showSelector: (selector: string) => void) {
    this.root = root;
    this.drive = drive;
    this.showSelector = showSelector;
    const pedal = this.el('gba-brake');
    const fromPointer = (event: PointerEvent): void => {
      const box = pedal.getBoundingClientRect();
      this.brakePointer = Math.min(1, Math.max(0.15, (box.bottom - event.clientY) / box.height));
    };
    pedal.addEventListener('pointerdown', (event) => {
      pedal.setPointerCapture(event.pointerId);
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
    footPedalKeys(pedal, { value: () => this.brakePointer, set: (value) => (this.brakePointer = value), hold: (on) => this.holdBrakeKey(on) });
    window.addEventListener('blur', () => {
      this.brakePointer = 0;
      this.brakeKey = false;
    });
  }

  get on(): boolean {
    return this.ad !== null;
  }

  /** The car on the crank, standing in P with the engine off. */
  enter(ad: AutomaticDrive, spec: AutomaticLoadSpec): void {
    this.ad = ad;
    this.spec = spec;
    const core = spec.drivetrain;
    this.rows = Int32Array.from(ad.box.members, (id) => memberIndex(core, id));
    this.pump = memberIndex(core, PUMP);
    this.turbine = memberIndex(core, TURBINE);
    this.elementIds = spec.control.elements.map((e) => core.elements.ids[e]!);
    this.gears.clear();
    for (const s of ad.box.states) if (s.kind === 'gear') this.gears.set(s.name, s);
    this.pose.angles = ad.box.members.map(() => 0);
    this.pose.meshPower = ad.box.meshes.map(() => 0);
    const drive = this.drive();
    // The converter's pump turns with the crank from the first step: the engine starts with the car, not into it.
    drive.stop();
    drive.setTorqueMap(ad.map);
    drive.setLoad(spec);
    drive.loadCommand({ kind: 'automatic', action: 'select', selector: 'P' });
    this.brakeSent = -1;
    this.shown = { kmh: '', gear: '', lockup: '', shift: '', selector: '', elements: '' };
    this.note = null;
    this.asked = null;
    this.show(true);
  }

  leave(): void {
    if (!this.ad) return;
    this.ad = null;
    this.spec = null;
    this.brakePointer = 0;
    this.brakeKey = false;
    this.brakeKeyValue = 0;
    const drive = this.drive();
    drive.setLoad(null);
    drive.setTorqueMap(null);
    this.show(false);
  }

  select(selector: Selector): void {
    if (!this.ad) return;
    const snap = this.drive().snapshot();
    const moving = Math.abs(snap.vehicle?.speed ?? 0) > 1.5;
    const refused = moving && (selector === 'P' || selector === 'R' || (snap.vehicle?.auto?.selector === 'R' && (selector === 'D' || selector === 'M')));
    if (moving && (selector === 'P' || selector === 'R')) this.say(t('На ходу P і R не вмикаються: спершу зупиніться.'));
    if (!refused) this.asked = { selector, left: ASKED_S };
    this.drive().loadCommand({ kind: 'automatic', action: 'select', selector });
  }

  tap(direction: 1 | -1): void {
    if (!this.ad) return;
    // From D a tap moves the lever to M, as the paddles do.
    if ((this.asked?.selector ?? this.drive().snapshot().vehicle?.auto?.selector) === 'D') this.asked = { selector: 'M', left: ASKED_S };
    this.drive().loadCommand({ kind: 'automatic', action: 'tap', direction });
  }

  holdBrakeKey(on: boolean): void {
    this.brakeKey = on;
  }

  /** Why the engine cannot be started now, or null: only in P or N, as in the car. */
  startBlocked(): string | null {
    // Before the first frame the car stands in P, where enter() put it.
    const lever = this.asked?.selector ?? this.drive().snapshot().vehicle?.auto?.selector ?? 'P';
    if (!this.ad || lever === 'P' || lever === 'N') return null;
    return t('Двигун заводиться лише в P або N: поставте селектор туди.');
  }

  say(text: string, seconds = 4): void {
    this.note = { text, left: seconds };
  }

  /** The car's frame: the brake sent, the dash written, and the box's pose; null before the first frame. */
  frame(dt: number, snap: DriveSnapshot | null): PlanetaryFrame | null {
    if (!this.ad) return null;
    const target = this.brakeKey ? KEY_BRAKE : 0;
    this.brakeKeyValue += (target - this.brakeKeyValue) * Math.min(1, (this.brakeKey ? KEY_RATE_ON : KEY_RATE_OFF) * dt);
    if (this.brakeKeyValue < 0.005) this.brakeKeyValue = 0;
    const brake = Math.round(Math.max(this.brakePointer, this.brakeKeyValue) * 100) / 100;
    if (brake !== this.brakeSent) {
      this.brakeSent = brake;
      this.drive().loadCommand({ kind: 'automatic', action: 'brake', value: brake });
      this.el('gba-brake-fill').style.height = `${brake * 100}%`;
      this.el('gba-brake').setAttribute('aria-valuenow', String(Math.round(brake * 100)));
    }
    const v = snap?.vehicle;
    const auto = v?.auto;
    if (this.asked && ((this.asked.left -= dt) <= 0 || auto?.selector === this.asked.selector)) this.asked = null;
    if (!v || !auto || !this.spec) return null;
    const s = this.shown;
    const kmh = num(Math.abs(v.speed) * 3.6);
    const shifting = auto.phase !== 'engaged' && auto.phase !== 'engage';
    const gear = auto.selector === 'P' || auto.selector === 'N' ? auto.selector : shifting ? `${auto.from}→${auto.target}` : auto.selector === 'R' ? 'R' : `${auto.selector}${v.gear === 'N' ? '' : v.gear}`;
    if (kmh !== s.kmh) {
      this.el('gba-kmh').textContent = s.kmh = kmh;
      this.el('gba-car-speed').textContent = t('{kmh} км/год', { kmh });
    }
    if (gear !== s.gear) this.el('gba-gear-now').textContent = s.gear = gear;
    const slipRpm = Math.abs(v.clutchSlip) * RPM_PER_RAD_S;
    const lockup = v.clutch <= 0.01 ? t('розімкнена') : t('замкнена, ковзає {rpm} об/хв', { rpm: num(slipRpm) });
    if (lockup !== s.lockup) this.el('gba-car-lockup').textContent = s.lockup = lockup;
    const phase = PHASE_TEXT[auto.phase]?.() ?? '';
    const shift = auto.kickdown ? t('кікдаун: {phase}', { phase }) : phase || t('передача тримає');
    if (shift !== s.shift) this.el('gba-car-shift').textContent = s.shift = shift;
    if (auto.selector !== s.selector) {
      s.selector = auto.selector;
      this.showSelector(auto.selector);
    }
    this.hint(dt);
    return this.posed(v.phi, v.gear, auto.elements, auto.turbineRpm, snap!.rpm, dt);
  }

  /** The box's pose from the base angles, with the closed elements and the converter's wheels. */
  private posed(phi: Float64Array, gear: string, clamps: Float64Array, turbineRpm: number, engineRpm: number, dt: number): PlanetaryFrame {
    const core = this.spec!.drivetrain;
    const n = core.n;
    const P = core.P;
    const pose = this.pose;
    const angle = (member: number): number => {
      let a = 0;
      for (let k = 0; k < n; k++) a += P[member * n + k]! * phi[k]!;
      return a;
    };
    if (phi.length === n) for (let i = 0; i < this.rows.length; i++) pose.angles[i] = angle(this.rows[i]!);
    this.closed.clear();
    let key = '';
    for (let k = 0; k < this.elementIds.length; k++) {
      if (clamps[k]! <= CLOSED) continue;
      this.closed.add(this.elementIds[k]!);
      key += this.elementIds[k]!;
    }
    pose.closed = this.closed;
    const loads = this.gears.get(gear)?.meshLoads;
    for (let j = 0; j < pose.meshPower.length; j++) pose.meshPower[j] = loads ? (loads[j]?.power ?? 0) : 0;
    const c = pose.converter!;
    if (phi.length === n) {
      c.pump = angle(this.pump);
      c.turbine = angle(this.turbine);
    }
    // The stator holds while the turbine is well behind the pump and turns with the oil near the coupling point
    // [illustration, as in the converter lab].
    const slip = Math.max(0, engineRpm - turbineRpm);
    const sr = engineRpm > 1 ? Math.max(0, turbineRpm) / engineRpm : 0;
    if (sr > 0.87) c.stator = wrap(c.stator + (turbineRpm / RPM_PER_RAD_S) * ((sr - 0.87) / 0.13) * dt);
    c.strength = Math.min(1, slip / 1200);
    c.flow = wrap(c.flow + TAU * (0.25 + 1.2 * c.strength) * dt * (c.strength > 0.02 ? 1 : 0));
    if (key !== this.shown.elements) {
      this.shown.elements = key;
      for (const b of this.root.querySelectorAll<HTMLButtonElement>('#gba-elements button')) b.setAttribute('aria-pressed', String(this.closed.has(b.dataset.element!)));
    }
    return pose;
  }

  private hint(dt: number): void {
    if (this.note && (this.note.left -= dt) <= 0) this.note = null;
    const el = this.el('gba-hint');
    const text = this.note?.text ?? '';
    if (el.textContent !== text) el.textContent = text;
    el.hidden = !text;
  }

  private show(on: boolean): void {
    for (const id of ['gba-speedo', 'gba-brake', 'gba-selector', 'gba-car-figures']) this.el(id).hidden = !on;
    for (const id of ['gba-gears', 'gba-shaft-figures']) this.el(id).hidden = on;
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('#gba-elements button')) b.disabled = on;
    if (!on) this.el('gba-hint').hidden = true;
    document.body.classList.toggle('gbx-car', on);
    document.body.classList.toggle('gba-car', on);
  }

  private el(id: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`#${id}`)!;
  }
}

const wrap = (a: number): number => a - Math.floor(a / TAU) * TAU;
