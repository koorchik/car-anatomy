// The shift-quality lab's card (demonstration 10; stages K12b and K13), shared by the gearbox pages that shift under
// load: a page puts shiftLabHtml() into its status slot and hands the card its cases and a way to compute their runs
// (src/drivetrain/lab/shift-quality.ts). One run plays at the shell's slow-down in a loop over the shift; the chart
// stacks the output torque, the car's jerk and the oncoming element's slip with the torque phase and the inertia
// phase shaded, and the table sets the comfortable and the quick shift beside KAIST's figures. The page turns its 3D
// by what frame() returns.
//
// The planetary automatic's cases (stage K12b) are automaticShiftCases(), the dual-clutch box's (K13) dctShiftCases().

import { KAIST_SHIFTS, type ShiftLabRun } from '../../drivetrain/lab/shift-quality.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import './shift-quality-lab.css';
import type { PageLookup } from '../gearboxes/page-scope.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
/** The run plays from this long before the request to this long after the shift's end, s, then holds and starts again. */
const LEAD_S = 0.12;
const TAIL_S = 0.25;
const HOLD_S = 0.6;
/** Chart box, SVG units: three panels one over another. */
const W = 340;
const PANEL_H = 56;
const GAP = 18;
const PAD = { l: 44, r: 10, t: 16, b: 22 };
const H = PAD.t + 3 * PANEL_H + 2 * GAP + PAD.b;

/** A case of the page: its button, its words, and whether it joins the comfort/quick comparison. */
export interface ShiftLabCaseView {
  id: string;
  label: string;
  /** What the run shows, in words, with the run's figures (and the plain shift's, for comparing). */
  text: (run: ShiftLabRun, plain: ShiftLabRun) => string;
  compare?: 'comfort' | 'fast';
}

/** What the page draws of the lab in a frame. */
export interface ShiftLabShown {
  /** Run time the last frame moved on, s. */
  moved: number;
  engineRpm: number;
  /** The gear the box is in for the picture: the old one until the inertia phase, the new one from there. */
  gear: string;
}

export const shiftLabHtml = (): string => `<section class="gbx-demo gba-lab sq-lab" id="sq-lab" role="group" aria-live="off" aria-label="${t('Лабораторія')}" hidden>
    <div class="segmented sq-cases" role="group" aria-label="${t('Як перемикати')}" id="sq-cases"></div>
    <div class="gba-lab-chart sq-chart" id="sq-chart"></div>
    <p class="sq-legend"><i class="sq-torque"></i>${t('фаза моменту')} <i class="sq-inertia"></i>${t('інерційна фаза')}</p>
    <dl class="gba-lab-figures">
      <div><dt>${t('Провал моменту')}</dt><dd id="sq-dip"></dd></div>
      <div><dt>${t('Найбільший ривок')}</dt><dd id="sq-jerk"></dd></div>
      <div><dt>${t('Тривалість')}</dt><dd id="sq-time"></dd></div>
      <div><dt>${t('Тепло в муфтах')}</dt><dd id="sq-heat"></dd></div>
      <div><dt>${t('Злет обертів')}</dt><dd id="sq-flare"></dd></div>
      <div><dt>${t('Двигун')}</dt><dd id="sq-engine"></dd></div>
    </dl>
    <table class="sq-kaist" id="sq-kaist" hidden></table>
  </section>`;

export class ShiftQualityLab {
  private readonly root: PageLookup;
  private readonly cases: readonly ShiftLabCaseView[];
  private readonly runOf: (id: string) => ShiftLabRun;
  private current: ShiftLabCaseView;
  private run: ShiftLabRun;
  private time = 0;
  private held = 0;
  private drawnIndex = -1;
  private readonly texts = new Map<string, string>();
  private readonly shown: ShiftLabShown = { moved: 0, engineRpm: 0, gear: '' };
  private sx: (v: number) => number = (v) => v;

  private readonly slipLabel: (id: string) => string;
  /**
   * The case's words, for the card the lab stands in (the shell's DemoCard): its name with the shift, and what it shows.
   * Called on each case chosen; the card's Again restarts the run.
   */
  told: ((words: { title: string; text: string }) => void) | null = null;
  private words = { title: '', text: '' };

  /** `slipLabel` names the oncoming element's slip panel: a planetary box's clutch packs, or a DCT's K1 and K2. */
  constructor(root: PageLookup, cases: readonly ShiftLabCaseView[], runOf: (id: string) => ShiftLabRun, start?: string, slipLabel?: (id: string) => string) {
    this.root = root;
    this.slipLabel = slipLabel ?? ((id) => t('ковзання муфти {id}', { id }));
    this.cases = cases;
    this.runOf = runOf;
    this.current = cases.find((c) => c.id === start) ?? cases[0]!;
    this.run = runOf(this.current.id);
    this.el('sq-cases').innerHTML = cases.map((c) => `<button type="button" data-case="${c.id}" aria-pressed="false">${c.label}</button>`).join('');
    this.el('sq-cases').onclick = (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-case]');
      if (button) this.select(button.dataset.case!);
    };
    this.select(this.current.id);
  }

  /** The case on show's words: its name with the shift, and what it shows. */
  get caseWords(): { title: string; text: string } {
    return this.words;
  }

  /** The case on show. */
  get caseId(): string {
    return this.current.id;
  }

  /** The run's time now, s. */
  get seconds(): number {
    return this.time;
  }

  select(id: string): void {
    const view = this.cases.find((c) => c.id === id);
    if (!view) return;
    this.current = view;
    this.run = this.runOf(id);
    for (const b of this.el('sq-cases').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.case === id));
    const r = this.run;
    this.words = { title: t('{from} → {to}: {case}', { from: r.from, to: r.to, case: view.label }), text: view.text(r, this.runOf(this.cases[0]!.id)) };
    this.told?.(this.words);
    const f = r.figures;
    this.set('sq-dip', t('{nm} Н·м', { nm: num(f.dipNm) }));
    this.set('sq-jerk', t('{j} м/с³', { j: num(f.jerk) }));
    this.set('sq-time', t('{s} с', { s: num(f.timeS, 2) }));
    this.set('sq-heat', t('{kj} кДж', { kj: num(f.heatKJ, 1) }));
    this.set('sq-flare', f.flareRpm > 20 ? t('{rpm} об/хв', { rpm: num(f.flareRpm) }) : t('немає'));
    this.el('sq-chart').innerHTML = this.chartSvg();
    this.kaist();
    this.restart();
  }

  /** The run again from just before the request. */
  restart(): void {
    this.time = Math.max(0, this.run.requestS - LEAD_S);
    this.held = 0;
    this.drawnIndex = -1;
    this.update();
  }

  /** Advances the run by `dt` seconds of run time (the frame's time times the slow-down) and returns what to draw. */
  frame(dt: number): ShiftLabShown {
    const r = this.run;
    const end = Math.min(r.durationS, (Number.isNaN(r.endS) ? r.durationS : r.endS) + TAIL_S);
    const before = this.time;
    if (this.time < end) this.time = Math.min(end, this.time + dt);
    else if ((this.held += dt) > HOLD_S) {
      this.restart();
    }
    const i = this.index();
    this.shown.moved = Math.max(0, this.time - before);
    this.shown.engineRpm = r.engineRpm[i]!;
    this.shown.gear = r.inertiaPhase && this.time >= r.inertiaPhase[0] ? r.to : r.from;
    this.update();
    return this.shown;
  }

  private index(): number {
    return Math.max(0, Math.min(this.run.frames - 1, Math.round(this.time / this.run.frameS)));
  }

  private update(): void {
    const i = this.index();
    if (i === this.drawnIndex) return;
    this.drawnIndex = i;
    const r = this.run;
    this.set('sq-engine', t('{rpm} об/хв · {nm} Н·м', { rpm: num(r.engineRpm[i]!), nm: num(r.engineNm[i]!) }));
    const cursor = this.root.querySelector<SVGLineElement>('#sq-cursor');
    if (!cursor) return;
    const x = this.sx(i * r.frameS).toFixed(1);
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
  }

  /** The comparison with KAIST, filled once both of the page's comfort and quick runs exist. */
  private kaist(): void {
    const table = this.el('sq-kaist');
    const comfort = this.cases.find((c) => c.compare === 'comfort');
    const fast = this.cases.find((c) => c.compare === 'fast');
    if (!comfort || !fast || !this.current.compare) {
      table.hidden = true;
      return;
    }
    const a = this.runOf(comfort.id).figures;
    const b = this.runOf(fast.id).figures;
    const k = KAIST_SHIFTS;
    const row = (name: string, ours: [number, number], theirs: [number, number], digits: number) =>
      `<tr><th>${name}</th><td>${num(ours[0], digits)}</td><td>${num(ours[1], digits)}</td><td>${num(theirs[0], digits)}</td><td>${num(theirs[1], digits)}</td></tr>`;
    table.innerHTML = `<thead><tr><th></th><th colspan="2">${t('Модель')}</th><th colspan="2">KAIST</th></tr>
      <tr><th></th><th>${comfort.label}</th><th>${fast.label}</th><th>${comfort.label}</th><th>${fast.label}</th></tr></thead>
      <tbody>
        ${row(t('Прискорення, м/с²'), [a.accel, b.accel], [k.comfort.accel, k.fast.accel], 1)}
        ${row(t('Ривок, м/с³'), [a.jerk, b.jerk], [k.comfort.jerk, k.fast.jerk], 0)}
        ${row(t('Провал, Н·м'), [a.dipNm, b.dipNm], [k.comfort.dipNm, k.fast.dipNm], 0)}
        ${row(t('Час, с'), [a.timeS, b.timeS], [k.comfort.timeS, k.fast.timeS], 2)}
        ${row(t('Тепло, кДж'), [a.heatKJ, b.heatKJ], [k.comfort.heatKJ, k.fast.heatKJ], 1)}
      </tbody>
      <caption>${t('KAIST моделював коробку з двома зчепленнями для авто масою 1600 кг і з меншим моментом, тому числа інші; порівнювати варто напрям: швидше перемикання дає більший ривок і менше тепла.')}</caption>`;
    table.hidden = false;
  }

  private chartSvg(): string {
    const r = this.run;
    const end = Math.min(r.durationS, (Number.isNaN(r.endS) ? r.durationS : r.endS) + TAIL_S);
    const x0 = Math.max(0, r.requestS - LEAD_S);
    const x1 = end;
    const sx = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
    this.sx = sx;
    const from = Math.round(x0 / r.frameS);
    const to = Math.min(r.frames - 1, Math.round(x1 / r.frameS));
    const panel = (k: number, values: Float32Array, cls: string, label: string, unit: string, zero = false): string => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = from; i <= to; i++) {
        lo = Math.min(lo, values[i]!);
        hi = Math.max(hi, values[i]!);
      }
      if (zero) lo = Math.min(lo, 0);
      const span = Math.max(hi - lo, 1e-6);
      lo = zero && lo === 0 ? 0 : lo - 0.08 * span;
      hi += 0.08 * span;
      const top = PAD.t + k * (PANEL_H + GAP);
      const sy = (v: number) => top + PANEL_H - ((v - lo) / (hi - lo)) * PANEL_H;
      const d: string[] = [];
      for (let i = from; i <= to; i++) d.push(`${d.length ? 'L' : 'M'}${sx(i * r.frameS).toFixed(1)} ${sy(values[i]!).toFixed(1)}`);
      const zeroLine = lo < 0 && hi > 0 ? `<line class="gba-lab-one" x1="${PAD.l}" x2="${W - PAD.r}" y1="${sy(0).toFixed(1)}" y2="${sy(0).toFixed(1)}"/>` : '';
      return `<rect class="sq-frame" x="${PAD.l}" y="${top}" width="${W - PAD.l - PAD.r}" height="${PANEL_H}"/>
        ${zeroLine}
        <text class="gba-lab-tick" x="${PAD.l - 4}" y="${(top + 9).toFixed(1)}" text-anchor="end">${num(hi > 100 ? Math.round(hi / 10) * 10 : hi, 0)}</text>
        <text class="gba-lab-tick" x="${PAD.l - 4}" y="${(top + PANEL_H).toFixed(1)}" text-anchor="end">${num(lo > 100 || lo < -100 ? Math.round(lo / 10) * 10 : lo, 0)}</text>
        <text class="gba-lab-key" x="${PAD.l}" y="${(top - 4).toFixed(1)}">${label}, ${unit}</text>
        <path class="${cls}" d="${d.join('')}"/>`;
    };
    const shade = (span: [number, number] | null, cls: string) =>
      span ? `<rect class="${cls}" x="${sx(span[0]).toFixed(1)}" y="${PAD.t}" width="${Math.max(1, sx(span[1]) - sx(span[0])).toFixed(1)}" height="${H - PAD.b - PAD.t}"/>` : '';
    const ticks: string[] = [];
    for (let v = Math.ceil(x0 * 10) / 10; v <= x1 + 1e-9; v += 0.1) {
      ticks.push(`<text class="gba-lab-tick" x="${sx(v).toFixed(1)}" y="${H - PAD.b + 13}" text-anchor="middle">${num(v, 1)}</text>`);
    }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Момент на виході, ривок і ковзання муфти під час перемикання')}">
      ${shade(r.torquePhase, 'sq-torque')}
      ${shade(r.inertiaPhase, 'sq-inertia')}
      ${panel(0, r.outputNm, 'gba-lab-pump', t('момент на виході'), t('Н·м'))}
      ${panel(1, r.jerk, 'gba-lab-engine', t('ривок'), t('м/с³'), true)}
      ${panel(2, r.slipRpm, 'sq-slip', this.slipLabel(r.onElement), t('об/хв'), true)}
      ${ticks.join('')}
      <text class="gba-lab-tick" x="${W - PAD.r}" y="${H - 2}" text-anchor="end">${t('с')}</text>
      <line id="sq-cursor" class="sq-cursor" x1="0" x2="0" y1="${PAD.t}" y2="${H - PAD.b}"/>
    </svg>`;
  }

  private set(id: string, text: string): void {
    if (this.texts.get(id) === text) return;
    this.texts.set(id, text);
    this.el(id).textContent = text;
  }

  private el(id: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`#${id}`)!;
  }
}

/** The planetary automatic's cases (stage K12b), by the ids of SHIFT_LAB_CASES. */
export function automaticShiftCases(): ShiftLabCaseView[] {
  return [
    {
      id: 'normal',
      label: t('Вчасно'),
      text: (r) =>
        t(
          'Фаза моменту: {on} бере момент, а {off} відпускає саме тоді, коли його момент перетинає нуль. Оберти ще ті, що на {from}-й, тож момент на виході падає з рівня нижчої передачі до рівня вищої: це провал {dip} Н·м, і жодне керування його не прибере. Далі інерційна фаза: {on} ковзає й тягне двигун до обертів {to}-ї за {s} с, а двигун на цей час віддає менше моменту — рівно на стільки, скільки вивільняє інерція, тож момент на виході не підскакує.',
          { on: r.onElement, off: r.offElement, from: r.from, to: r.to, dip: num(r.figures.dipNm), s: num(r.inertiaPhase ? r.inertiaPhase[1] - r.inertiaPhase[0] : 0, 2) },
        ),
    },
    {
      id: 'early',
      label: t('Рано'),
      text: (r, plain) =>
        t(
          '{off} відпускає на початку фази моменту, поки {on} ще не тримає. Двигуна ніщо не тримає, і він злітає на {flare} об/хв понад оберти {from}-ї передачі, а момент на виході провалюється на {dip} Н·м замість {plainDip}. Потім {on} мусить погасити злет ковзанням: {heat} кДж тепла замість {plainHeat}.',
          { off: r.offElement, on: r.onElement, from: r.from, flare: num(r.figures.flareRpm), dip: num(r.figures.dipNm), plainDip: num(plain.figures.dipNm), heat: num(r.figures.heatKJ, 1), plainHeat: num(plain.figures.heatKJ, 1) },
        ),
    },
    {
      id: 'late',
      label: t('Пізно'),
      text: (r, plain) =>
        t(
          '{off} тримає ще трохи після нуля, а {on} вже стискається далі: дві передачі ввімкнені разом і борються одна з одною. Момент на виході провалюється глибше, на {dip} Н·м замість {plainDip}, а муфти гріються сильніше: {heat} кДж замість {plainHeat}.',
          { off: r.offElement, on: r.onElement, dip: num(r.figures.dipNm), plainDip: num(plain.figures.dipNm), heat: num(r.figures.heatKJ, 1), plainHeat: num(plain.figures.heatKJ, 1) },
        ),
    },
    {
      id: 'comfort',
      label: t('Комфорт'),
      compare: 'comfort',
      text: (r, plain) =>
        t('Інерційна фаза 0,4 с замість 0,2 с: ривок {jerk} м/с³ проти {plainJerk} у звичайному перемиканні, але муфта ковзає довше й набирає {heat} кДж тепла замість {plainHeat}.', { jerk: num(r.figures.jerk), plainJerk: num(plain.figures.jerk), heat: num(r.figures.heatKJ, 1), plainHeat: num(plain.figures.heatKJ, 1) }),
    },
    {
      id: 'fast',
      label: t('Швидко'),
      compare: 'fast',
      text: (r) =>
        t('Фаза моменту 0,08 с, інерційна 0,15 с: перемикання за {s} с, ривок {jerk} м/с³, тепла лише {heat} кДж. У KAIST та сама картина: швидше перемикання дає більший ривок і менше тепла.', {
          s: num(r.figures.timeS, 2),
          jerk: num(r.figures.jerk),
          heat: num(r.figures.heatKJ, 1),
        }),
    },
  ];
}

/** The dual-clutch box's cases (stage K13), by the ids of DCT_LAB_CASES (lab/dct-shift.ts): the upshift 1→2 to the waiting gear. */
export function dctShiftCases(): ShiftLabCaseView[] {
  return [
    {
      id: 'normal',
      label: t('Вчасно'),
      text: (r) =>
        t(
          'Друга вже ввімкнена на парному валу, тож перемикання — лише обмін зчеплень. Фаза моменту: {on} стискається й бере момент, а {off} відпускає саме тоді, коли його момент перетинає нуль. Оберти ще ті, що на {from}-й, тож момент на виході падає з рівня нижчої передачі до рівня вищої: провал {dip} Н·м, але не до нуля, як у механічній коробці. Далі {on} ковзає й тягне двигун до обертів {to}-ї за {s} с, а двигун на цей час віддає менше: це «брап» у вихлопі.',
          { on: r.onElement, off: r.offElement, from: r.from, to: r.to, dip: num(r.figures.dipNm), s: num(r.inertiaPhase ? r.inertiaPhase[1] - r.inertiaPhase[0] : 0, 2) },
        ),
    },
    {
      id: 'early',
      label: t('Рано'),
      text: (r, plain) =>
        t(
          '{off} відпускає на початку фази моменту, поки {on} ще не тримає. Двигуна ніщо не тримає, і він злітає на {flare} об/хв понад оберти {from}-ї, а момент на виході провалюється на {dip} Н·м замість {plainDip}. Потім {on} мусить погасити злет ковзанням: {heat} кДж тепла замість {plainHeat}.',
          { off: r.offElement, on: r.onElement, from: r.from, flare: num(r.figures.flareRpm), dip: num(r.figures.dipNm), plainDip: num(plain.figures.dipNm), heat: num(r.figures.heatKJ, 1), plainHeat: num(plain.figures.heatKJ, 1) },
        ),
    },
    {
      id: 'late',
      label: t('Пізно'),
      text: (r, plain) =>
        t(
          '{off} тримає ще трохи після нуля, а {on} вже стискається далі: обидва зчеплення замкнені на різних передачах і борються одне з одним. Момент на виході провалюється глибше, на {dip} Н·м замість {plainDip}, а диски гріються сильніше: {heat} кДж замість {plainHeat}.',
          { off: r.offElement, on: r.onElement, dip: num(r.figures.dipNm), plainDip: num(plain.figures.dipNm), heat: num(r.figures.heatKJ, 1), plainHeat: num(plain.figures.heatKJ, 1) },
        ),
    },
    {
      id: 'comfort',
      label: t('Комфорт'),
      compare: 'comfort',
      text: (r, plain) =>
        t('Фаза моменту 0,14 с замість 0,1 с, інерційна 0,4 с замість 0,2 с: ривок {jerk} м/с³ проти {plainJerk} під час звичайного перемикання, але зчеплення ковзає довше й набирає {heat} кДж тепла замість {plainHeat}.', { jerk: num(r.figures.jerk), plainJerk: num(plain.figures.jerk), heat: num(r.figures.heatKJ, 1), plainHeat: num(plain.figures.heatKJ, 1) }),
    },
    {
      id: 'fast',
      label: t('Швидко'),
      compare: 'fast',
      text: (r) =>
        t('Фаза моменту 0,06 с, інерційна 0,12 с: перемикання за {s} с, ривок {jerk} м/с³, тепла лише {heat} кДж. У KAIST та сама картина: швидше перемикання дає більший ривок і менше тепла.', {
          s: num(r.figures.timeS, 2),
          jerk: num(r.figures.jerk),
          heat: num(r.figures.heatKJ, 1),
        }),
    },
  ];
}
