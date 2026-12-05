// The tooth lab on the manual page (stage K8, demonstration 7 «Make a gear», `?demo=teeth`): a pair of gears cut by
// the rack (drivetrain/tooth-lab.ts) on the stage (scene/gearbox/tooth-pair-model.ts), and in the card the steps, the
// transverse section close up with its line of action and contact points (teeth-figures.ts), the counter of pairs in
// contact and the controls: the pinion's teeth z, its profile shift x, the helix β and the wheel's phase error.
//
// Time: slowed down by the shell's «×k», or real at LAB_RPM, where the pair whines (gear-voice.ts, gear-whine.ts's
// law with the overlap the cut teeth have). A pair whose phase error binds does not turn: it stands with its teeth in
// each other, and the points where they overlap light red.

import { renderGearSound } from '../../audio/gear-voice.ts';
import type { MeshWhine } from '../../drivetrain/gear-whine.ts';
import { WHINE_GAIN } from '../../drivetrain/gear-whine.ts';
import { undercut } from '../../drivetrain/gear-geometry.ts';
import {
  binds, LAB_DEFAULTS, LAB_PAIR, LAB_RANGES, LAB_RPM, labPair, labWhine, phaseInterference, POINTED_TIP, wheelAngle, type LabPair, type ToothLabSettings,
} from '../../drivetrain/tooth-lab.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { PartDictionary } from '../../scene/parts-registry.ts';
import { TOOTH_PAIR_HOME, ToothPairModel, type ToothPairFrame } from '../../scene/gearbox/tooth-pair-model.ts';
import type { PageLabHost } from './page-lab.ts';
import { MeshFigure, StringFigure } from './teeth-figures.ts';

/** The lab's slow-down factors, slowest last; a step picks one. */
export const LAB_SLOWDOWN = [0.02, 0.004, 0.001] as const;
/** The default pair's whine at full level, against the voice's ±1 [lab choice: clearly heard, never clipped]. */
const REFERENCE_LEVEL = 0.12;
/** Whole revolutions of the pinion in the looped sound, and the revolutions rendered before them to settle the case. */
const LOOP_REVS = 25;
const SETTLE_REVS = 10;
const TAU = Math.PI * 2;
const RPM_TO_RAD = TAU / 60;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

interface LabStep {
  title: string;
  /** The text, from the pair the step sets. */
  text: (lab: LabPair) => string;
  settings: Partial<ToothLabSettings>;
  /** The string figure instead of the mesh. */
  string?: boolean;
  factor: number;
  /** Keeps the visitor's settings. */
  free?: boolean;
}

/** Cards of the lab's parts (the model's own words, SceneModel.parts). */
const PARTS: PartDictionary = {
  'gbx-lab-pinion': {
    name: t('Шестірня'),
    text: t('Менша шестерня пари, з кількістю зубців, зміщенням і нахилом, які ви задали. Її зубці нарізала рейка, тож якщо зубців замало, рейка підрізала їх біля основи.'),
  },
  'gbx-lab-wheel': {
    name: t('Колесо'),
    text: t('Більша шестерня пари, 30 зубців. Вона бере зміщення шестірні з протилежним знаком, тож міжосьова відстань не змінюється.'),
  },
  'gbx-lab-shaft': { name: t('Вал'), text: t('Вал, на якому сидить шестерня.') },
  'gbx-lab-base-circle': {
    name: t('Основне коло'),
    text: t('Коло, з якого змотується нитка, що малює евольвенту. Нижче нього евольвенти немає.'),
  },
  'gbx-lab-line': {
    name: t('Лінія зачеплення'),
    text: t('Спільна дотична до двох основних кіл. Зубці торкаються лише на ній, і сила між ними йде вздовж неї. Помаранчева ділянка — де обидва профілі евольвентні: тут пара справді в контакті.'),
  },
  'gbx-lab-contact': {
    name: t('Лінія контакту'),
    text: t('Де зараз торкаються зубці. У прямозубої пари це відрізок уздовж усього зубця, у косозубої він іде навскіс, і пар у контакті більше.'),
  },
};

export class TeethLab {
  private readonly root: HTMLElement;
  private readonly host: PageLabHost;
  private readonly steps: LabStep[];
  private settings: ToothLabSettings = { ...LAB_DEFAULTS };
  private lab: LabPair;
  private model: ToothPairModel | null = null;
  private modelKey = '';
  private readonly mesh = new MeshFigure(2.3);
  private readonly string = new StringFigure();
  private at = 0;
  private theta = 0;
  private stringClock = 0;
  private playing = true;
  private jammed = false;
  private overlap: Array<[number, number]> = [];
  private readonly frame: ToothPairFrame = { theta: 0, jammed: false, overlap: [] };
  private readonly shown = new Map<string, string>();
  /** The rebuild after a control moved waits for the visitor to pause, s. */
  private pending = 0;
  private audio: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private soundKey = '';
  /** The level of the default pair's whine before the trim, to scale every other pair against. */
  private readonly reference: number;

  constructor(root: HTMLElement, host: PageLabHost) {
    this.root = root;
    this.host = host;
    this.steps = this.buildSteps();
    root.innerHTML = labHtml();
    const figure = this.el('gbx-teeth-figure');
    figure.append(this.mesh.svg, this.string.svg);
    const base = labPair(LAB_DEFAULTS);
    const w = labWhine(base);
    this.reference = w.hz * w.teUm;
    this.lab = base;
    this.listen();
  }

  begin(): void {
    this.go(0);
  }

  get step(): number {
    return this.at;
  }

  get current(): LabPair {
    return this.lab;
  }

  get sceneModel(): ToothPairModel | null {
    return this.model;
  }

  get isJammed(): boolean {
    return this.jammed;
  }

  /** The visitor's settings, for a script or a test (window.__engine). */
  set(change: Partial<ToothLabSettings>): void {
    this.changed(change, true);
  }

  private buildSteps(): LabStep[] {
    return [
      {
        title: t('Нитка малює евольвенту'),
        text: () => t('Намотайте на коло нитку й змотуйте її натягнутою: кінець нитки малює евольвенту. Це коло називають основним. Нитка завжди перпендикулярна до кривої, тож дві евольвенти тиснуть одна на одну вздовж однієї прямої, і пара крутиться рівно.'),
        settings: {},
        string: true,
        factor: 0.004,
      },
      {
        title: t('Лінія зачеплення'),
        text: (lab) => t('Зубці торкаються лише на спільній дотичній до двох основних кіл (синя лінія). Точка контакту біжить нею від вершини зубця колеса до вершини зубця шестірні (помаранчева ділянка). Поки одна пара не вийшла, наступна вже ввійшла: у контакті то одна, то дві пари, у середньому ε_α = {e}.', { e: num(lab.epsAlpha, 2) }),
        settings: {},
        factor: 0.004,
      },
      {
        title: t('Замало зубців: підрізання'),
        text: (lab) => t('Із 12 зубцями вершина зубця колеса хоче торкатися шестірні нижче основного кола, де евольвенти немає. Рейка, що нарізає шестірню, там і вирізає метал: зубець має талію (червоне), евольвента починається вище, і в контакті в середньому {e} пари замість {iso} за формулою. Підрізаний зубець ще й слабший біля основи.', {
          e: num(lab.epsAlpha, 2),
          iso: num(lab.pair.epsAlpha, 2),
        }),
        settings: { teeth: 12 },
        factor: 0.004,
      },
      {
        title: t('Зміщення профілю'),
        text: (lab) => t('Відсуньте рейку від осі на x модулів, і вона наріже ті самі 12 зубців товщими біля основи й тоншими на вершині. Із x = (17 − 12)/17 = {x} талії немає, а перекриття знову {e}. Колесо бере зміщення −{x}, тож міжосьова відстань та сама.', {
          x: num(lab.settings.shift, 2),
          e: num(lab.epsAlpha, 2),
        }),
        settings: { teeth: 12, shift: 5 / 17 },
        factor: 0.004,
      },
      {
        title: t('Кут нахилу'),
        text: (lab) => {
          const spur = labPair({ ...lab.settings, helix: 0 });
          const db = 20 * Math.log10(labWhine(lab).teUm / labWhine(spur).teUm);
          return t('Косий зубець заходить у зачеплення поступово, від одного торця до другого: лінії контакту йдуть навскіс. На всій ширині вінця в контакті в середньому {g} пари: ε_γ = ε_α + ε_β = {a} + {b}. Жорсткість зачеплення майже не скаче від зубця до зубця, і пара завиває на {db} дБ тихіше за прямозубу.', {
            g: num(lab.epsGamma, 2),
            a: num(lab.epsAlpha, 2),
            b: num(lab.epsBeta, 2),
            db: num(Math.abs(db), 0),
          });
        },
        settings: { helix: 25 },
        factor: 0.004,
      },
      {
        title: t('Помилка фази'),
        text: () => t('Поставте колесо на пів кроку не так, і зубець стане на зубець: колеса заклинило. Червоні точки — де контури залазять один в одного. Зазору між зубцями вистачає лише на кілька сотих кроку. У простій парі зубець сам знаходить западину, але шестерню, зачеплену з кількома одразу (сателіти, два проміжні вали), збирають за мітками: там фазу треба витримати.'),
        settings: { phaseError: 0.5 },
        factor: 0.004,
      },
      {
        title: t('Спробуйте самі'),
        text: () => t('Менше зубців — менше перекриття й раніше підрізання. Додатне зміщення прибирає підрізання, але загострює вершину. Нахил додає перекриття по ширині. «Реально» крутить шестірню на {rpm} об/хв і дає почути, як пара завиває: тон дорівнює кількості зубців, помноженій на оберти за секунду.', { rpm: num(LAB_RPM) }),
        settings: {},
        factor: 0.004,
        free: true,
      },
    ];
  }

  // ---- Steps ----

  private go(index: number): void {
    this.at = Math.max(0, Math.min(this.steps.length - 1, index));
    const step = this.steps[this.at]!;
    if (!step.free) this.settings = { ...LAB_DEFAULTS, ...step.settings };
    this.host.time.set('slowdown', step.factor);
    this.compute(true);
    this.theta = 0;
    this.stringClock = 0;
    this.playing = true;
    this.showStep();
    this.showPlay();
  }

  private showStep(): void {
    const step = this.steps[this.at]!;
    this.text('gbx-teeth-count', t('Зроби шестерню · {n} з {count}', { n: this.at + 1, count: this.steps.length }));
    this.text('gbx-teeth-title', step.title);
    this.text('gbx-teeth-text', step.text(this.lab));
    this.el<HTMLButtonElement>('gbx-teeth-prev').disabled = this.at === 0;
    this.el<HTMLButtonElement>('gbx-teeth-next').disabled = this.at === this.steps.length - 1;
    this.mesh.svg.style.display = step.string ? 'none' : '';
    this.string.svg.style.display = step.string ? '' : 'none';
  }

  /** The pair for the settings now; its model on the stage when its shape changed. */
  private compute(now: boolean): void {
    this.lab = labPair(this.settings);
    this.jammed = binds(this.lab);
    this.overlap = [];
    if (this.jammed) {
      // Stopped where the teeth stand deepest in each other in this pitch: at the angle shown.
      phaseInterference(this.lab, this.theta, 24, this.overlap);
    }
    this.showSettings();
    this.figures();
    this.mesh.show(this.lab);
    this.mesh.overlap(this.overlap);
    const key = JSON.stringify([this.settings.teeth, this.settings.shift, this.settings.helix, this.settings.phaseError]);
    if (key !== this.modelKey && now) this.buildModel(key);
    else if (key !== this.modelKey) this.pending = 0.25;
  }

  private buildModel(key: string): void {
    const keep = this.model !== null;
    this.modelKey = key;
    this.model = new ToothPairModel(this.lab, window.innerWidth <= 860 ? 'low' : 'high', PARTS);
    // The stage disposes the pair it replaces.
    this.host.stage.setModel(this.model, { home: TOOTH_PAIR_HOME, keepCamera: keep, keepScale: keep, fitScale: 1.05 });
    this.model.setView(this.host.view());
    this.pending = 0;
  }

  /** The figures that do not change as the pair turns. */
  private figures(): void {
    const lab = this.lab;
    const s = this.settings;
    this.text('gbx-teeth-ea', lab.epsAlpha < 0.98 * lab.pair.epsAlpha
      ? t('{e} (за формулою {iso})', { e: num(lab.epsAlpha, 2), iso: num(lab.pair.epsAlpha, 2) })
      : num(lab.epsAlpha, 2));
    this.text('gbx-teeth-eb', num(lab.epsBeta, 2));
    this.text('gbx-teeth-eg', num(lab.epsGamma, 2));
    const w = labWhine(lab);
    this.text('gbx-teeth-hz', this.jammed ? t('стоїть') : t('{hz} Гц', { hz: num(w.hz) }));
    const notes: string[] = [];
    const cut = lab.pinion.tooth.undercutMm > 0.002 * LAB_PAIR.module || undercut(s.teeth, s.shift, s.helix, LAB_PAIR.pressureAngle).undercut;
    if (cut) {
      notes.push(lab.epsAlpha < 0.98 * lab.pair.epsAlpha
        ? t('Підрізання: рейка вирізала метал біля основи зубця (червоне), і контакт починається пізніше (червоний відрізок лінії зачеплення).')
        : t('Підрізання: рейка вирізала метал біля основи зубця (червоне).'));
    }
    if (lab.pinion.tipThickness < POINTED_TIP) {
      notes.push(lab.pinion.tipThickness <= 0
        ? t('Вершина загострена: бічні сторони зубця сходяться нижче кола вершин.')
        : t('Вершина затонка: {s} модуля, а треба щонайменше {min}.', { s: num(lab.pinion.tipThickness, 2), min: num(POINTED_TIP, 1) }));
    }
    if (this.jammed) notes.push(t('Колеса заклинило: зубці колеса стоять на зубцях шестірні.'));
    this.text('gbx-teeth-notes', notes.join(' '));
    this.el('gbx-teeth-notes').hidden = notes.length === 0;
  }

  // ---- Controls ----

  private listen(): void {
    this.el('gbx-teeth-close').addEventListener('click', () => this.host.close());
    this.el('gbx-teeth-text').addEventListener('click', (e) => (e.currentTarget as HTMLElement).classList.toggle('open'));
    this.el('gbx-teeth-prev').addEventListener('click', () => this.go(this.at - 1));
    this.el('gbx-teeth-next').addEventListener('click', () => this.go(this.at + 1));
    this.el('gbx-teeth-again').addEventListener('click', () => this.go(this.at));
    this.el('gbx-teeth-play').addEventListener('click', () => {
      this.playing = !this.playing;
      this.showPlay();
    });
    const slider = (id: string, apply: (v: number) => Partial<ToothLabSettings>): void => {
      const input = this.el<HTMLInputElement>(id);
      input.addEventListener('input', () => this.changed(apply(Number(input.value)), false));
      input.addEventListener('change', () => this.flush());
    };
    slider('gbx-teeth-z', (v) => ({ teeth: Math.round(v) }));
    slider('gbx-teeth-x', (v) => ({ shift: v }));
    slider('gbx-teeth-beta', (v) => ({ helix: v }));
    slider('gbx-teeth-phase', (v) => ({ phaseError: v }));
    this.el('gbx-teeth-fix').addEventListener('click', () => this.changed({ shift: Math.max(0, Math.ceil(((17 - this.settings.teeth) / 17) * 100) / 100) }, true));
  }

  /** A control moved: the free step, the pair again. */
  private changed(change: Partial<ToothLabSettings>, now: boolean): void {
    this.settings = { ...this.settings, ...change };
    if (!this.steps[this.at]!.free) this.at = this.steps.length - 1;
    this.compute(now);
    this.showStep();
  }

  /** The visitor let go of a slider: the 3D follows at once. */
  private flush(): void {
    if (this.pending > 0) this.pending = 1e-6;
  }

  private showSettings(): void {
    const s = this.settings;
    this.el<HTMLInputElement>('gbx-teeth-z').value = String(s.teeth);
    this.el<HTMLInputElement>('gbx-teeth-x').value = String(s.shift);
    this.el<HTMLInputElement>('gbx-teeth-beta').value = String(s.helix);
    this.el<HTMLInputElement>('gbx-teeth-phase').value = String(s.phaseError);
    this.text('gbx-teeth-z-v', num(s.teeth));
    this.text('gbx-teeth-x-v', (s.shift > 0 ? '+' : '') + num(s.shift, 2));
    this.text('gbx-teeth-beta-v', `${num(s.helix)}°`);
    this.text('gbx-teeth-phase-v', t('{n} кроку', { n: num(s.phaseError, 2) }));
  }

  private showPlay(): void {
    this.el<HTMLButtonElement>('gbx-teeth-play').textContent = this.playing ? t('Пауза') : t('Грати');
  }

  // ---- Frame ----

  update(dt: number): void {
    const time = this.host.time;
    const slowed = time.mode === 'slowdown';
    const step = this.steps[this.at]!;
    if (this.pending > 0) {
      this.pending -= dt;
      if (this.pending <= 0) this.buildModel(JSON.stringify([this.settings.teeth, this.settings.shift, this.settings.helix, this.settings.phaseError]));
    }
    if (this.playing && dt > 0) {
      if (!this.jammed) this.theta = (this.theta + LAB_RPM * RPM_TO_RAD * dt * (slowed ? time.factor : 1)) % (TAU * LAB_PAIR.wheelTeeth);
      this.stringClock += dt;
    }
    time.clock(null);
    this.el('gbx-teeth-quiet').hidden = !slowed;
    if (step.string) this.string.set((this.stringClock % 5) / 4);
    const wheel = wheelAngle(this.lab, this.theta);
    const count = this.mesh.set(this.theta, wheel, this.jammed);
    this.text('gbx-teeth-pairs', this.jammed ? '—' : t('{s} у перерізі, {f} на всій ширині', { s: count.section, f: count.face }));
    const f = this.frame;
    f.theta = this.theta;
    f.jammed = this.jammed;
    f.overlap = this.overlap;
    if (this.model && this.model.lab === this.lab) this.model.update(f);
    else if (this.model) {
      f.overlap = [];
      f.jammed = false;
      this.model.update(f);
    }
    this.sound(!slowed && !this.host.muted() && !this.jammed && this.playing);
  }

  setView(view: ViewMode): void {
    this.model?.setView(view);
  }

  // ---- Sound, only in real time ----

  /** Plays the pair's whine in a loop while `on`, rendered again when the pair changes. */
  private sound(on: boolean): void {
    const key = on ? JSON.stringify([this.settings.teeth, this.settings.shift, this.settings.helix, this.host.volume()]) : '';
    if (key === this.soundKey) return;
    this.soundKey = key;
    this.source?.stop();
    this.source = null;
    if (!on) return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume();
      const fs = this.audio.sampleRate;
      const w = labWhine(this.lab);
      const trim = REFERENCE_LEVEL / (WHINE_GAIN * TAU * this.reference * 1e-6);
      const whine: MeshWhine = {
        count: 1,
        hz: new Float64Array([w.hz]),
        shaftHz: new Float64Array([w.shaftHz]),
        level: new Float64Array([WHINE_GAIN * trim * TAU * w.hz * w.teUm * 1e-6]),
        coast: 0,
      };
      const every = 64;
      const rev = fs / w.shaftHz;
      const settle = Math.ceil((SETTLE_REVS * rev) / every);
      const loop = Math.round(LOOP_REVS * rev);
      const steps = settle + Math.ceil(loop / every) + 1;
      const data = renderGearSound((_k, into) => {
        into.whine = whine;
      }, steps, every, fs);
      const start = settle * every;
      const buffer = this.audio.createBuffer(1, loop, fs);
      buffer.copyToChannel(data.subarray(start, start + loop), 0);
      const gain = this.audio.createGain();
      gain.gain.value = this.host.volume();
      const src = this.audio.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(gain).connect(this.audio.destination);
      src.start();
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

/** The section's way in (page-lab.ts): any box can have it, the pair is the lab's own. */
export function openPageLab(root: HTMLElement, _box: Gearbox, host: PageLabHost): TeethLab {
  return new TeethLab(root, host);
}

function labHtml(): string {
  const d = LAB_DEFAULTS;
  const r = LAB_RANGES;
  return `<header><span id="gbx-teeth-count"></span><button class="btn" id="gbx-teeth-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbx-teeth-title"></h3>
    <p id="gbx-teeth-text"></p>
    <div class="gbx-teeth-figure" id="gbx-teeth-figure"></div>
    <p class="gbx-teeth-legend small"><span><i class="line"></i>${t('лінія зачеплення')}</span> <span><i class="active"></i>${t('робоча ділянка')}</span> <span><i class="contact"></i>${t('контакт')}</span> <span><i class="cut"></i>${t('підрізання, перетин')}</span></p>
    <dl class="gbx-lab-figures">
      <div class="wide"><dt>${t('Пар у контакті')}</dt><dd id="gbx-teeth-pairs"></dd></div>
      <div><dt>ε_α</dt><dd id="gbx-teeth-ea"></dd></div>
      <div><dt>ε_β</dt><dd id="gbx-teeth-eb"></dd></div>
      <div><dt>${t('ε_γ, середнє')}</dt><dd id="gbx-teeth-eg"></dd></div>
      <div><dt>${t('Тон зубців')}</dt><dd id="gbx-teeth-hz"></dd></div>
    </dl>
    <p class="gbx-lab-bad small" id="gbx-teeth-notes" hidden></p>
    <div class="gbx-lab-play-row">
      <button class="btn" id="gbx-teeth-play" type="button">${t('Пауза')}</button>
      <span class="gbx-lab-quiet small" id="gbx-teeth-quiet">${t('Звук — у режимі «Реально».')}</span>
    </div>
    <label class="gbx-lab-range"><span>${t('Зубців у шестірні, z')} <b id="gbx-teeth-z-v"></b></span>
      <input type="range" id="gbx-teeth-z" min="${r.teeth[0]}" max="${r.teeth[1]}" step="1" value="${d.teeth}" /></label>
    <div class="gbx-teeth-shift">
      <label class="gbx-lab-range"><span>${t('Зміщення профілю, x')} <b id="gbx-teeth-x-v"></b></span>
        <input type="range" id="gbx-teeth-x" min="${r.shift[0]}" max="${r.shift[1]}" step="0.01" value="${d.shift}" /></label>
      <button class="btn small" id="gbx-teeth-fix" type="button">${t('без підрізання')}</button>
    </div>
    <label class="gbx-lab-range"><span>${t('Кут нахилу, β')} <b id="gbx-teeth-beta-v"></b></span>
      <input type="range" id="gbx-teeth-beta" min="${r.helix[0]}" max="${r.helix[1]}" step="1" value="${d.helix}" /></label>
    <label class="gbx-lab-range"><span>${t('Помилка фази колеса')} <b id="gbx-teeth-phase-v"></b></span>
      <input type="range" id="gbx-teeth-phase" min="${r.phaseError[0]}" max="${r.phaseError[1]}" step="0.01" value="${d.phaseError}" /></label>
    <p class="small">${t('Модуль {m} мм, кут профілю 20°, ширина вінця {b} мм, колесо {z} зубців. Шестірня крутиться за годинниковою стрілкою й веде колесо.', { m: num(LAB_PAIR.module), b: num(LAB_PAIR.faceWidth), z: num(LAB_PAIR.wheelTeeth) })}</p>
    <footer>
      <button class="btn" id="gbx-teeth-prev" type="button">${t('Назад')}</button>
      <button class="btn" id="gbx-teeth-again" type="button">${t('Ще раз')}</button>
      <button class="btn" id="gbx-teeth-next" type="button">${t('Далі')}</button>
    </footer>`;
}
