// The synchroniser's lab on the manual page (stage K4, demonstration 4, `?demo=synchro`): one synchroniser in close-up
// (scene/gearbox/synchro-model.ts) playing one engagement computed ahead (drivetrain/synchro.ts), with six steps, a
// slider over the run's time and the shell's slow-down «×k» as its speed. Beside the 3D: the two torques of the
// blocking inequality as bars, the slip, the input's speed and the force; under them the sleeve force, the roof and the
// cone angle, cold oil and the shift's direction.
//
// The engagement is the page's box shifting 2→3 at LAB_RPM (or back 3→2 at the same road speed): its input side's
// inertia and the gears' ratios are the box's; the synchroniser is the lab's (LAB_SYNCHRO), with the angles from the
// controls. Sound only in real time: the crunch and the knock are rendered from the run (gear-voice.ts) and played as
// the run passes them; slowed down there is none, as a real gear makes no sound that slow (gearbox plan).

import { renderGearSound } from '../../audio/gear-voice.ts';
import { DISC_HUB, MANUAL_SPIN_LOSS } from '../../drivetrain/elements.ts';
import type { SynchroDef } from '../../drivetrain/spec.ts';
import { blockingMargin, selfLocking, SHIFT_FORCE_N } from '../../drivetrain/synchro-math.ts';
import {
  COLD_OIL_DRAG, inputSideInertia, LAB_SYNCHRO, labFrame, looseGearRatio, runSynchroLab, SLEEVE_AT, SYNCHRO_PHASES, type SynchroLabCase,
  type SynchroLabRun, type SynchroPhase,
} from '../../drivetrain/synchro.ts';
import { stateByName, type Gearbox } from '../../drivetrain/topology.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { SYNCHRO_HOME, SynchroModel, type SynchroFrame } from '../../scene/gearbox/synchro-model.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { Stage } from '../../scene/stage.ts';
import type { TimeControl } from '../../shell/section.ts';

/** Engine speed at the start of the lab's upshift, rpm (the research example's 6000 rpm, §4.2). */
export const LAB_RPM = 6000;
/** The lab's slow-down factors, slowest last, and the one it opens with. */
export const LAB_SLOWDOWN = [0.1, 0.02, 0.005, 0.001] as const;
/** The most force the slider gives, N: three times the ordinary shift (SHIFT_FORCE_N). */
const MAX_FORCE = 3 * SHIFT_FORCE_N.normal;
/** A step's stretch ends, holds this long on screen, s, and starts again. */
const HOLD_S = 0.8;
const RPM = 30 / Math.PI;
const TAU = Math.PI * 2;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export interface LabSettings {
  forceN: number;
  /** Full roof angle 2γ, degrees. */
  roof: number;
  /** Cone half angle α, degrees. */
  cone: number;
  cold: boolean;
  direction: 'up' | 'down';
}

export const LAB_DEFAULTS: LabSettings = { forceN: SHIFT_FORCE_N.normal, roof: 2 * LAB_SYNCHRO.chamfer, cone: LAB_SYNCHRO.coneHalfAngle, cold: false, direction: 'up' };

/** The engagement the lab plays for these settings on this box: 2→3 at LAB_RPM, or 3→2 at the same road speed. */
export function labCase(box: Gearbox, s: LabSettings): SynchroLabCase | null {
  const i2 = stateByName(box, '2').ratio;
  const i3 = stateByName(box, '3').ratio;
  const to = s.direction === 'up' ? '3' : '2';
  const loose = looseGearRatio(box, to);
  if (i2 === null || i3 === null || !loose) return null;
  const def: SynchroDef = { ...LAB_SYNCHRO, chamfer: s.roof / 2, coneHalfAngle: s.cone };
  const out = LAB_RPM / RPM / i2;
  return {
    def,
    forceN: s.forceN,
    inputInertia: inputSideInertia(box, DISC_HUB),
    ratio: loose.ratio,
    outputOmega: (out * (s.direction === 'up' ? i3 : i2)) / loose.ratio,
    inputOmega: out * (s.direction === 'up' ? i2 : i3),
    spinLoss: MANUAL_SPIN_LOSS,
    dragScale: s.cold ? COLD_OIL_DRAG : 1,
  };
}

interface LabStep {
  title: string;
  text: string;
  /** The stretch of the run it plays, from the phase starts; the slow-down it suggests. */
  from: (r: SynchroLabRun) => number;
  to: (r: SynchroLabRun) => number;
  factor: number;
  /** Keeps the visitor's settings; the others start from the defaults. */
  free?: boolean;
}

const phaseName = (p: SynchroPhase): string =>
  ({
    neutral: t('нейтраль'),
    presync: t('переддотик'),
    blocking: t('синхронізація'),
    unblock: t('розблокування'),
    flight: t('переліт'),
    engage: t('включення'),
    engaged: t('увімкнено'),
    crunch: t('хрускіт'),
  })[p];

/** A start that is NaN (a phase the run did not have) gives way to the run's start or end. */
const at = (v: number, fallback: number): number => (Number.isNaN(v) ? fallback : v);

export interface SynchroLabHost {
  stage: Stage;
  time: TimeControl;
  view: () => ViewMode;
  /** Sound off on the page. */
  muted: () => boolean;
  volume: () => number;
  /** The visitor closed the lab. */
  close: () => void;
}

export class SynchroLab {
  private readonly root: HTMLElement;
  private readonly box: Gearbox;
  private readonly host: SynchroLabHost;
  private readonly steps: LabStep[];
  private settings: LabSettings = { ...LAB_DEFAULTS };
  private run!: SynchroLabRun;
  /** Gear angle relative to the hub at each frame, rad, indexed home at the engagement. */
  private gearAngle!: Float32Array;
  private slipStart = 1;
  private model: SynchroModel | null = null;
  private modelKey = '';
  private at = 0;
  private time = 0;
  private held = 0;
  private playing = true;
  /** The slider was moved: the run plays from there to its end, then loops whole. */
  private free = false;
  private readonly frame: SynchroFrame = { x: 0, ring: 0, gear: 0, slip: 0, cone: 0, crunch: false, force: 0 };
  private readonly shown = new Map<string, string>();
  private drawnIndex = -1;
  private audio: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;

  constructor(root: HTMLElement, box: Gearbox, host: SynchroLabHost) {
    this.root = root;
    this.box = box;
    this.host = host;
    this.steps = this.buildSteps();
    root.innerHTML = labHtml();
    this.listen();
  }

  /** Shows the first step, once the page offers the lab's time modes. */
  begin(): void {
    this.go(0);
  }

  /** Whether this box can have the lab: gears 2 and 3 behind synchronisers. */
  static offered(box: Gearbox): boolean {
    return labCase(box, LAB_DEFAULTS) !== null;
  }

  get step(): number {
    return this.at;
  }

  get seconds(): number {
    return this.time;
  }

  get current(): SynchroLabRun {
    return this.run;
  }

  /** The close-up on the stage. */
  get sceneModel(): SynchroModel | null {
    return this.model;
  }

  /** The visitor's settings, for a script or a test (window.__engine). */
  set(change: Partial<LabSettings>): void {
    this.settings = { ...this.settings, ...change };
    this.showSettings();
    this.compute();
  }

  private buildSteps(): LabStep[] {
    const end = (r: SynchroLabRun) => r.length * r.dt;
    return [
      {
        title: t('Сухарі притискають кільце'),
        text: t('Муфта сходить із фіксатора й штовхає сухарями блокувальне кільце до конуса шестерні. Олива між конусами витискається, і в’язке тертя провертає кільце на пів кроку: тепер його зубці стоять навпроти зубців муфти.'),
        from: () => 0,
        to: (r) => at(r.starts.blocking, at(r.starts.crunch, end(r))) + 0.002,
        factor: 0.005,
      },
      {
        title: t('Фаски впираються, муфта стоїть'),
        text: t('Фаски на кінцях зубців муфти лягають на фаски кільця. Далі муфта не йде: кільце притиснуте до конуса й тримає її, доки шестерня крутиться інакше, ніж вал.'),
        from: (r) => at(r.starts.presync, 0),
        to: (r) => at(r.starts.blocking, 0) + 0.03,
        factor: 0.005,
      },
      {
        title: t('Конус вирівнює оберти'),
        text: t('Конус ковзає, і тертя гальмує шестерню разом із первинним валом, зчепленням і проміжним валом: стрілка Δω коротшає. Стовпчики в картці — нерівність блокування. Момент конуса тримає кільце, момент фасок намагається його повернути. Обидва ростуть із силою однаково, тож поки перший більший, муфта стоїть.'),
        from: (r) => at(r.starts.blocking, 0),
        // It holds on the moment the speeds have matched: the sleeve is home a couple of milliseconds later, which is
        // the next step's to show.
        to: (r) => at(r.starts.unblock, end(r)),
        factor: 0.1,
      },
      {
        title: t('Кільце відходить, муфта проходить'),
        text: t('Оберти зрівнялися, і конус більше не тримає кільце. Фаски муфти повертають його назад на пів кроку, і муфта проходить крізь його зубці.'),
        from: (r) => at(r.starts.unblock, 0) - 0.002,
        to: (r) => at(r.starts.flight, end(r)) + 0.0005,
        factor: 0.001,
      },
      {
        title: t('Муфта входить у вінець'),
        text: t('Муфта долітає до вінця шестерні. За цей переліт опір оливи знову трохи розвів оберти, тож фаски вінця ще раз штовхають шестерню, і муфта насувається на вінець: передачу увімкнено.'),
        from: (r) => at(r.starts.flight, 0) - 0.0005,
        to: (r) => at(r.starts.engaged, end(r)) + 0.004,
        factor: 0.001,
      },
      {
        title: t('Сильніше, гостріше, холодніше'),
        text: t('Спробуйте самі. Сильніший поштовх лише прискорює синхронізацію: сила є в обох моментах нерівності й скорочується, тож раніше кільце не пустить. Гостріший дах фасок (100°) порушує нерівність: кільце відходить одразу, муфта проскакує по вінцю й хрустить, і тон падає разом із Δω. Униз синхронізація довша, ніж угору: опір оливи допомагає гальмувати вал і заважає його розганяти, а холодна олива посилює різницю.'),
        from: () => 0,
        to: (r) => end(r),
        factor: 0.1,
        free: true,
      },
    ];
  }

  // ---- Steps ----

  private go(index: number): void {
    this.at = Math.max(0, Math.min(this.steps.length - 1, index));
    const step = this.steps[this.at]!;
    if (!step.free) {
      this.settings = { ...LAB_DEFAULTS };
      this.showSettings();
    }
    this.compute();
    this.free = false;
    this.playing = true;
    this.time = step.from(this.run);
    this.held = 0;
    this.host.time.set('slowdown', step.factor);
    this.text('gbx-lab-count', t('Синхронізатор у повільному русі · {n} з {count}', { n: this.at + 1, count: this.steps.length }));
    this.text('gbx-lab-title', step.title);
    this.text('gbx-lab-text', step.text);
    this.el<HTMLButtonElement>('gbx-lab-prev').disabled = this.at === 0;
    this.el<HTMLButtonElement>('gbx-lab-next').disabled = this.at === this.steps.length - 1;
    this.el<HTMLDetailsElement>('gbx-lab-settings').open = step.free === true;
    this.startSound();
  }

  /** The run for the settings now, and the model for its synchroniser when its shape changed. */
  private compute(): void {
    const c = labCase(this.box, this.settings)!;
    this.run = runSynchroLab(c);
    this.buffer = null;
    const r = this.run;
    this.slipStart = Math.max(1e-6, Math.abs(r.slip[0]!));
    // The gear's angle in the hub's frame: the slip integrated, shifted so the dog teeth stand home when it engages.
    const angle = new Float32Array(r.length);
    let a = 0;
    for (let i = 0; i < r.length; i++) {
      angle[i] = a;
      a += r.slip[i]! * r.dt;
    }
    const pitch = TAU / c.def.dogTeeth;
    const home = at(r.starts.engage, r.length * r.dt);
    const k = labFrame(r, home);
    const shift = -angle[k]! + Math.round(angle[k]! / pitch) * pitch;
    for (let i = 0; i < r.length; i++) angle[i]! += shift;
    this.gearAngle = angle;
    this.time = Math.min(this.time, r.length * r.dt);
    const range = this.el<HTMLInputElement>('gbx-lab-time');
    range.max = String(Math.round(r.length * r.dt * 10000));
    const key = JSON.stringify([c.def.chamfer, c.def.coneHalfAngle]);
    if (key !== this.modelKey) {
      // A new roof or cone angle redraws the teeth; the camera stays where the visitor put it.
      const keep = this.model !== null;
      this.modelKey = key;
      this.model = new SynchroModel(c.def);
      this.host.stage.setModel(this.model, { home: SYNCHRO_HOME, keepCamera: keep, keepScale: keep, fitScale: 0.7 });
      this.model.setView(this.host.view());
    }
    this.drawnIndex = -1;
    this.figuresFor(r);
  }

  /** The figures of the run that do not change with time: margin, times, the bars' scale. */
  private figuresFor(r: SynchroLabRun): void {
    const margin = blockingMargin(r.case.def);
    const sticks = selfLocking(r.case.def);
    const verdict = margin >= 1 ? t('кільце тримає муфту') : t('кільце пропускає муфту зарано');
    this.text('gbx-lab-margin', t('Запас блокування {m}: {verdict}', { m: num(margin, 2), verdict }));
    this.el('gbx-lab-margin').classList.toggle('gbx-lab-bad', margin < 1);
    const sync = at(r.starts.unblock, at(r.starts.engage, Number.NaN)) - at(r.starts.blocking, at(r.starts.crunch, Number.NaN));
    const whole = at(r.doneS, r.length * r.dt);
    this.text('gbx-lab-sync', Number.isFinite(sync) ? t('Синхронізація {ms} мс, усе перемикання {all} мс', { ms: num(sync * 1000), all: num(whole * 1000) }) : '');
    this.el('gbx-lab-stick').hidden = !sticks;
    const scale = Math.max(r.coneFullNm, r.indexNm) * 1.1;
    this.el('gbx-lab-bar-c-max').style.width = `${(100 * r.coneFullNm) / scale}%`;
    this.el('gbx-lab-bar-i-max').style.width = `${(100 * r.indexNm) / scale}%`;
    this.el('gbx-lab-bars').dataset.scale = String(scale);
  }

  // ---- Controls ----

  private listen(): void {
    this.el('gbx-lab-close').addEventListener('click', () => this.host.close());
    // On a phone the step's text shows two lines; a tap shows the rest.
    this.el('gbx-lab-text').addEventListener('click', (e) => (e.currentTarget as HTMLElement).classList.toggle('open'));
    this.el('gbx-lab-prev').addEventListener('click', () => this.go(this.at - 1));
    this.el('gbx-lab-next').addEventListener('click', () => this.go(this.at + 1));
    this.el('gbx-lab-again').addEventListener('click', () => this.go(this.at));
    this.el('gbx-lab-play').addEventListener('click', () => {
      this.playing = !this.playing;
      if (this.playing && this.time >= this.run.length * this.run.dt - this.run.dt) this.time = 0;
      this.held = 0;
      this.showPlay();
    });
    const range = this.el<HTMLInputElement>('gbx-lab-time');
    range.addEventListener('input', () => {
      this.time = Number(range.value) / 10000;
      this.free = true;
      this.playing = false;
      this.showPlay();
    });
    const slider = (id: string, apply: (v: number) => Partial<LabSettings>): void => {
      const input = this.el<HTMLInputElement>(id);
      input.addEventListener('input', () => this.changed(apply(Number(input.value))));
    };
    slider('gbx-lab-force', (v) => ({ forceN: v }));
    slider('gbx-lab-roof', (v) => ({ roof: v }));
    slider('gbx-lab-cone', (v) => ({ cone: v }));
    this.el<HTMLInputElement>('gbx-lab-cold').addEventListener('change', (e) => this.changed({ cold: (e.target as HTMLInputElement).checked }));
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('#gbx-lab-dir button')) {
      b.addEventListener('click', () => this.changed({ direction: b.dataset.dir as 'up' | 'down' }));
    }
  }

  /** A control moved: the experiment step, the run again from its start. */
  private changed(change: Partial<LabSettings>): void {
    this.settings = { ...this.settings, ...change };
    if (!this.steps[this.at]!.free) {
      this.at = this.steps.length - 1;
      const step = this.steps[this.at]!;
      this.text('gbx-lab-count', t('Синхронізатор у повільному русі · {n} з {count}', { n: this.at + 1, count: this.steps.length }));
      this.text('gbx-lab-title', step.title);
      this.text('gbx-lab-text', step.text);
      this.el<HTMLButtonElement>('gbx-lab-prev').disabled = false;
      this.el<HTMLButtonElement>('gbx-lab-next').disabled = true;
    }
    this.showSettings();
    this.compute();
    this.time = 0;
    this.held = 0;
    this.free = false;
    this.playing = true;
    this.showPlay();
    this.startSound();
  }

  private showSettings(): void {
    const s = this.settings;
    this.el<HTMLInputElement>('gbx-lab-force').value = String(s.forceN);
    this.el<HTMLInputElement>('gbx-lab-roof').value = String(s.roof);
    this.el<HTMLInputElement>('gbx-lab-cone').value = String(s.cone);
    this.el<HTMLInputElement>('gbx-lab-cold').checked = s.cold;
    this.text('gbx-lab-force-v', t('{n} Н', { n: num(s.forceN) }));
    this.text('gbx-lab-roof-v', `${num(s.roof)}°`);
    this.text('gbx-lab-cone-v', `${num(s.cone, 1)}°`);
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('#gbx-lab-dir button')) b.setAttribute('aria-pressed', String(b.dataset.dir === s.direction));
  }

  private showPlay(): void {
    const b = this.el<HTMLButtonElement>('gbx-lab-play');
    b.textContent = this.playing ? t('Пауза') : t('Грати');
  }

  // ---- Frame ----

  /** Moves the run on by `dt` real seconds at the shell's time, and draws it. */
  update(dt: number): void {
    const r = this.run;
    const time = this.host.time;
    const slowed = time.mode === 'slowdown';
    const step = this.steps[this.at]!;
    const end = r.length * r.dt;
    const from = this.free ? 0 : Math.max(0, step.from(r));
    const to = this.free ? end : Math.min(end, step.to(r));
    if (this.playing && dt > 0) {
      if (this.time >= to) {
        this.held += dt;
        if (this.held >= HOLD_S) {
          this.time = from;
          this.held = 0;
          this.free = false;
          this.startSound();
        }
      } else this.time = Math.min(to, this.time + dt * (slowed ? time.factor : 1));
    }
    time.clock(this.time);
    this.el('gbx-lab-quiet').hidden = !slowed;
    const i = labFrame(r, this.time);
    const f = this.frame;
    const phase = SYNCHRO_PHASES[r.phase[i]!]!;
    f.x = r.x[i]!;
    f.crunch = r.crunchHz[i]! > 0;
    if (f.crunch && this.model) {
      // The sleeve rides over each dog tooth's roof as the gear turns under it.
      const pitch = TAU / r.case.def.dogTeeth;
      const u = (((this.gearAngle[i]! / pitch) % 1) + 1) % 1;
      f.x -= this.model.roofShare * (1 - Math.abs(2 * u - 1));
    }
    f.ring = r.ring[i]!;
    f.gear = this.gearAngle[i]!;
    f.slip = r.slip[i]! / this.slipStart;
    f.cone = r.coneNm[i]! / Math.max(1e-9, r.coneFullNm);
    f.force = phase === 'engaged' ? 0 : r.case.forceN / MAX_FORCE;
    this.model?.update(f);
    if (i === this.drawnIndex) return;
    this.drawnIndex = i;
    this.el<HTMLInputElement>('gbx-lab-time').value = String(Math.round(this.time * 10000));
    this.text('gbx-lab-phase', phaseName(phase));
    this.text('gbx-lab-slip', t('{rpm} об/хв', { rpm: num(Math.abs(r.slip[i]!) * RPM) }));
    this.text('gbx-lab-input', t('{rpm} об/хв', { rpm: num(r.input[i]! * RPM) }));
    this.text('gbx-lab-force-now', t('{n} Н', { n: num(r.case.forceN) }));
    const scale = Number(this.el('gbx-lab-bars').dataset.scale) || 1;
    const chamfersOn = phase === 'blocking' || (phase === 'crunch' && r.x[i]! < SLEEVE_AT.passed);
    this.el('gbx-lab-bar-c').style.width = `${(100 * r.coneNm[i]!) / scale}%`;
    this.el('gbx-lab-bar-i').style.width = `${chamfersOn ? (100 * r.indexNm) / scale : 0}%`;
    this.text('gbx-lab-c-v', t('{n} Н·м', { n: num(r.coneNm[i]!, 1) }));
    this.text('gbx-lab-i-v', t('{n} Н·м', { n: num(chamfersOn ? r.indexNm : 0, 1) }));
    this.text('gbx-lab-crunch', f.crunch ? t('Хрускіт: {hz} Гц', { hz: num(r.crunchHz[i]!) }) : '');
  }

  setView(view: ViewMode): void {
    this.model?.setView(view);
  }

  // ---- Sound, only in real time ----

  private startSound(): void {
    this.source?.stop();
    this.source = null;
    const time = this.host.time;
    if (time.mode === 'slowdown' || this.host.muted()) return;
    const r = this.run;
    const crunches = r.crunchHz.some((v) => v > 0);
    if (!crunches && r.clunkJ <= 0) return;
    // As far as the stretch on screen goes: the rest of the run is heard when it is shown.
    const to = this.free ? r.length * r.dt : Math.min(r.length * r.dt, this.steps[this.at]!.to(r));
    const from = Math.max(0, this.time);
    if (to <= from) return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume();
      const fs = this.audio.sampleRate;
      if (!this.buffer) {
        const every = 16;
        const steps = Math.ceil((r.length * r.dt * fs) / every);
        const engage = Number.isNaN(r.starts.engage) ? -1 : Math.round((r.starts.engage * fs) / every);
        const data = renderGearSound((k, into) => {
          into.crunchHz = r.crunchHz[labFrame(r, (k * every) / fs)]!;
          if (k === engage) into.clunkJ = r.clunkJ;
        }, steps, every, fs);
        this.buffer = this.audio.createBuffer(1, data.length, fs);
        this.buffer.copyToChannel(data, 0);
      }
      const gain = this.audio.createGain();
      gain.gain.value = this.host.volume();
      const src = this.audio.createBufferSource();
      src.buffer = this.buffer;
      src.connect(gain).connect(this.audio.destination);
      src.start(0, from, to - from);
      this.source = src;
    } catch {
      // No sound on this browser: the lab works silently.
    }
  }

  dispose(): void {
    this.source?.stop();
    void this.audio?.close();
    this.audio = null;
    this.host.time.clock(null);
  }

  // ---- Helpers ----

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  private text(id: string, value: string): void {
    if (this.shown.get(id) === value) return;
    this.shown.set(id, value);
    this.el(id).textContent = value;
  }
}

function labHtml(): string {
  const d = LAB_DEFAULTS;
  return `<header><span id="gbx-lab-count"></span><button class="btn" id="gbx-lab-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbx-lab-title"></h3>
    <p id="gbx-lab-text"></p>
    <div class="gbx-lab-play-row">
      <button class="btn" id="gbx-lab-play" type="button">${t('Пауза')}</button>
      <input type="range" id="gbx-lab-time" min="0" max="1000" step="1" value="0" aria-label="${t('Час перемикання')}" />
    </div>
    <p class="gbx-lab-quiet small" id="gbx-lab-quiet">${t('У сповільненні звуку немає: справжні шестерні так повільно не звучать.')}</p>
    <dl class="gbx-lab-figures">
      <div><dt>${t('Фаза')}</dt><dd id="gbx-lab-phase"></dd></div>
      <div><dt>${t('Δω на конусі')}</dt><dd id="gbx-lab-slip"></dd></div>
      <div><dt>${t('Первинний вал')}</dt><dd id="gbx-lab-input"></dd></div>
      <div><dt>${t('Сила на муфті')}</dt><dd id="gbx-lab-force-now"></dd></div>
    </dl>
    <div class="gbx-lab-bars" id="gbx-lab-bars">
      <div class="gbx-lab-bar"><span>${t('Момент конуса')}</span><i><b class="max" id="gbx-lab-bar-c-max"></b><b class="now cone" id="gbx-lab-bar-c"></b></i><em id="gbx-lab-c-v"></em></div>
      <div class="gbx-lab-bar"><span>${t('Момент фасок')}</span><i><b class="max" id="gbx-lab-bar-i-max"></b><b class="now index" id="gbx-lab-bar-i"></b></i><em id="gbx-lab-i-v"></em></div>
    </div>
    <p class="gbx-lab-margin small" id="gbx-lab-margin"></p>
    <p class="small" id="gbx-lab-sync"></p>
    <p class="gbx-lab-crunch" id="gbx-lab-crunch" aria-live="polite"></p>
    <p class="gbx-lab-bad small" id="gbx-lab-stick" hidden>${t('Конус крутіший за кут тертя: кільце прилипне до конуса й після перемикання.')}</p>
    <details class="gbx-lab-settings" id="gbx-lab-settings">
      <summary>${t('Параметри')}</summary>
      <div class="segmented gbx-lab-dir" id="gbx-lab-dir" role="group" aria-label="${t('Напрям перемикання')}">
        <button type="button" data-dir="up" aria-pressed="true">${t('Угору 2→3')}</button>
        <button type="button" data-dir="down" aria-pressed="false">${t('Униз 3→2')}</button>
      </div>
      <label class="gbx-lab-range"><span>${t('Сила на муфті')} <b id="gbx-lab-force-v"></b></span>
        <input type="range" id="gbx-lab-force" min="300" max="${MAX_FORCE}" step="50" value="${d.forceN}" /></label>
      <label class="gbx-lab-range"><span>${t('Кут даху фасок')} <b id="gbx-lab-roof-v"></b></span>
        <input type="range" id="gbx-lab-roof" min="90" max="140" step="1" value="${d.roof}" /></label>
      <label class="gbx-lab-range"><span>${t('Кут конуса')} <b id="gbx-lab-cone-v"></b></span>
        <input type="range" id="gbx-lab-cone" min="4" max="10" step="0.5" value="${d.cone}" /></label>
      <label class="check"><input type="checkbox" id="gbx-lab-cold" /> ${t('Холодна олива')}</label>
      <p class="small">${t('2→3 на {rpm} об/хв цієї коробки, униз — на тій самій швидкості авто. Кільце: один латунний конус 35 × 8 мм, тертя 0,09.', { rpm: num(LAB_RPM) })}</p>
    </details>
    <footer>
      <button class="btn" id="gbx-lab-prev" type="button">${t('Назад')}</button>
      <button class="btn" id="gbx-lab-again" type="button">${t('Ще раз')}</button>
      <button class="btn" id="gbx-lab-next" type="button">${t('Далі')}</button>
    </footer>`;
}

/** The section's way in (page-lab.ts): the lab on this box, or null when its gears 2 and 3 have no synchronisers. */
export function openPageLab(root: HTMLElement, box: Gearbox, host: SynchroLabHost): SynchroLab | null {
  return SynchroLab.offered(box) ? new SynchroLab(root, box, host) : null;
}
