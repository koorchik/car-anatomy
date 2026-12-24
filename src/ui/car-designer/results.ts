// The car builder's results (whole-car plan, results and comparison): the big figures (0–100, v_max, the lap, the
// mass) with the level of each and the build saved for comparison beside them; the diagnoses; every figure of carMetrics with its
// level; oil and wear on the lap (after a pause); the traction of every gear against the road load and the speed over
// the lap, the saved build pale under both; and the honest limits of the builder as a list.
//
// The row under the big figures holds 'Save for comparison' and, when the build cannot go on the straight, why: 'Drive'
// itself is the page's primary action in the shell's TitleBlock (stage U9c, title.ts).

import type { CarDiagnostic } from '../../car-designer/diagnostics.ts';
import type { CarPerformance, OilAndWear } from '../../car-designer/evaluate.ts';
import { carMetrics, type CarMetric, type MetricLevel } from '../../car-designer/metrics.ts';
import { DESIGNER_ACTIONS } from '../../i18n/designer-actions.ts';
import { t } from '../../i18n/t.ts';
import { modelOpening } from '../../shell/model-note.ts';
import type { RiskBand } from '../../lubrication/run.ts';
import { tractionSvg } from '../gearbox-designer/charts.ts';
import { attackHref } from '../tyres/pages.ts';
import { factoryModelHtml, publishedOf, type FigureRow } from '../widgets/factory-model.ts';
import { lapSpeedSvg } from './charts.ts';
import { fmt, valueText } from './figure-text.ts';

/** A build kept for comparison: its figures stay pale beside the build shown. */
export interface PinnedBuild {
  p: CarPerformance;
  oil: OilAndWear | null;
}

export interface ResultsHandlers {
  pin(): void;
}

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** The way to the page a diagnosis speaks of; nothing while the site has no such page. */
function linkHtml({ link }: CarDiagnostic): string {
  const href = link && attackHref(link.type, link.car);
  return href ? `<p><a class="btn link" href="${escapeHtml(href)}">${t('Кола на час на цих шинах')}</a></p>` : '';
}

const LEVELS: Record<MetricLevel, () => string> = {
  estimate: () => t('оцінка'),
  'quasi-static': () => t('квазістатика'),
  lap: () => t('коло'),
  chassis: () => t('оцінка шасі'),
  geometry: () => t('геометрія'),
  brakes: () => t('модель гальм'),
};

const LEVEL_HELP: Record<MetricLevel, () => string> = {
  estimate: () => t('Оцінка моделей конструкторів, а не вимір.'),
  'quasi-static': () => t('Квазістатичний розгін за моделлю коробки: обережний водій, перемикання по 0,25 с, без часу реакції й без контролю старту.'),
  lap: () => t('Розрахункове коло, спільне для всього сайту: без часу перемикань і без притискної сили. Перенесення ваги між осями взято з даних авто, тож інша підвіска часу кола не змінює.'),
  chassis: () => t('Швидка оцінка шасі: однаковий склад гуми на обох осях, податливість підвіски й керма умовна, однакова для всіх авто. Межа на скідпеді — та сама, що в сцені «Поворот на швидкості» розділу «Підвіски». Вона на 5–20 % нижча, ніж межа на колі: коло не враховує, що на повороті шини гальмують авто, а колеса нахиляються. Гальмівний шлях рахується від першого дотику до педалі й для авто з ABS.'),
  geometry: () => t('Габарит двигуна проти моторного відсіку донора.'),
  brakes: () => t('Модель конструктора гальм для сухої дороги: сила на педалі з холодними гальмами й десять гальмувань поспіль зі 100 км/год (або з меншої швидкості, якщо авто не встигає так розігнатися). Гальмівний шлях у таблиці рахує модель шасі на межі шин. Якщо гальма до неї не дотягують, справжній шлях довший, і про це попереджає діагноз.'),
};

const SEVERITY: Record<CarDiagnostic['severity'], () => string> = {
  fatal: () => t('Небезпечно'),
  warning: () => t('Увага'),
  note: () => t('Примітка'),
};

const BAND_TEXT: Record<RiskBand, () => string> = {
  none: () => t('знос незначний'),
  hundreds: () => t('сотні кіл'),
  tens: () => t('десятки кіл'),
  few: () => t('кілька кіл'),
  lap: () => t('менш ніж коло'),
};

/** The change from A, signed, in the figure's own unit; empty when there is none to speak of. */
function deltaText(now: CarMetric, was: CarMetric): string {
  if (!Number.isFinite(now.value) || !Number.isFinite(was.value)) return '';
  const digits = now.format === 'percent' ? (now.id === 'gearboxLoad' ? 0 : 2) : (now.digits ?? 0);
  const scale = now.id === 'gearboxLoad' ? 100 : 1;
  const d = (now.value - was.value) * scale;
  if (Math.abs(d) < 0.5 * 10 ** -digits) return '';
  return `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), digits)}`;
}

/** Figures where less is better, for the colour of a change. */
const LESS_IS_BETTER = new Set(['mass', 'zeroTo100', 'zeroTo400', 'eightyTo120', 'lap', 'fuel90', 'fuel120', 'gearboxLoad', 'spin', 'fit', 'braking', 'comfort', 'discFront', 'discRear']);
const MORE_IS_BETTER = new Set(['vmax', 'clutch', 'skidpad', 'rearFirst']);

function deltaClass(now: CarMetric, was: CarMetric): string {
  const d = now.value - was.value;
  if (!d || !Number.isFinite(d)) return '';
  if (LESS_IS_BETTER.has(now.id)) return d < 0 ? ' cd-better' : ' cd-worse';
  if (MORE_IS_BETTER.has(now.id)) return d > 0 ? ' cd-better' : ' cd-worse';
  return '';
}

/** What is published of the donor, with the build's figures beside. */
function factoryRows(p: CarPerformance): FigureRow[] {
  const model = { zeroTo100: p.zeroTo100S, stop: p.chassis?.brakingM ?? null, vmax: p.vmaxKmh };
  return (['zeroTo100', 'stop', 'vmax'] as const).flatMap((figure) => {
    const published = publishedOf(p.donor, figure);
    return published ? [{ published, model: model[figure] }] : [];
  });
}

const BIG = ['zeroTo100', 'vmax', 'lap', 'mass'] as const;

export class BuildResults {
  readonly root = document.createElement('div');
  /** Why the build cannot go on the straight, under 'Save for comparison'; hidden when it can. */
  private readonly driveWhy = document.createElement('small');
  private readonly big = document.createElement('div');
  /** «Factory · model» of a ready car, under the big figures. */
  private readonly factory = document.createElement('div');
  private readonly pinButton = document.createElement('button');
  private readonly diagnoses = document.createElement('div');
  private readonly table = document.createElement('div');
  private readonly oil = document.createElement('div');
  private readonly traction = document.createElement('div');
  private readonly lap = document.createElement('div');
  private last: { p: CarPerformance; diagnoses: CarDiagnostic[]; pinned: PinnedBuild | null; factory: boolean } | null = null;
  private oilNow: OilAndWear | null = null;

  constructor(handlers: ResultsHandlers) {
    this.root.className = 'panel-scroll cd-results';
    this.root.id = 'cd-results';
    this.root.tabIndex = 0;
    this.big.className = 'cd-big';
    this.big.id = 'cd-big';
    this.factory.id = 'cd-factory';
    const row = document.createElement('div');
    row.className = 'cd-actions cd-result-actions';
    this.pinButton.type = 'button';
    this.pinButton.className = 'btn';
    this.pinButton.id = 'cd-pin';
    this.pinButton.addEventListener('click', () => handlers.pin());
    this.driveWhy.className = 'cd-drive-why';
    this.driveWhy.id = 'cd-drive-why';
    this.driveWhy.hidden = true;
    row.append(this.pinButton, this.driveWhy);
    this.diagnoses.className = 'cd-diagnoses';
    this.diagnoses.id = 'cd-diagnoses';
    this.table.className = 'cd-table';
    this.oil.className = 'cd-oil';
    this.oil.id = 'cd-oil';
    const head = (text: string): HTMLElement => {
      const h = document.createElement('h3');
      h.textContent = text;
      return h;
    };
    const card = (title: string, text: string, body: HTMLElement): HTMLElement => {
      const box = document.createElement('section');
      box.className = 'cd-card';
      const h = head(title);
      const p = document.createElement('p');
      p.className = 'cd-card-text';
      p.textContent = text;
      box.append(h, p, body);
      return box;
    };
    const limits = document.createElement('section');
    limits.className = 'cd-limits';
    limits.innerHTML = `<h3>${t('Межі моделі')}</h3><p>${escapeHtml(modelOpening())}</p><ul>${[
      t('Кузов і аеродинаміка донора не підлаштовуються під новий двигун.'),
      t('Маси пораховано моделями конструкторів, а не зважено.'),
      t('Якщо висоти центра мас ніхто не міряв, її взято за класом авто.'),
      t('Чи вистачить охолодження й впуску для нової потужності, не перевіряється.'),
      t('Кермо не перераховується під нову масу.'),
      t('Гальма змінюють силу на педалі, нагрів і масу авто, а гальмівний шлях у таблиці визначає межа шин: слабкі гальма до неї не дотягнуть, і про це попередить діагноз. До маси авто додається лише різниця між новими й заводськими дисками та барабанами. Сам конструктор гальм її не додає.'),
      t('Розгін квазістатичний: обережний водій тримає шини на 98 % зчеплення й перемикає по 0,25 с, без контролю старту, тож він буває повільніший за заводський. Коло пораховано без часу перемикань і без притискної сили.'),
      t('Тиск у шинах тут змінює лише їхню жорсткість, а з нею відгук на кермо й посадку авто. На розгін, гальмування й час кола він не впливає. Звичайний тиск для типу шин — оцінка.'),
      t('Зчеплення на колі взято з випробувань цілих авто, тож заводський розмір шин у ньому вже враховано. Інший розмір модель рахує як різницю із заводським, і величина цієї різниці — оцінка.'),
      // Else said only in the level's tooltip, which a finger never sees.
      LEVEL_HELP.chassis(),
      t('Габарит коробки не перевіряється, лише двигуна.'),
      t('Електронне обмеження швидкості донора не переноситься.'),
    ]
      .map((s) => `<li>${escapeHtml(s)}</li>`)
      .join('')}</ul>`;
    this.root.append(
      this.big,
      this.factory,
      row,
      head(t('Діагнози')),
      this.diagnoses,
      card(t('Тяга на колесах'), t('Сила на колесах на кожній передачі проти опору руху (пунктир). Зафіксовану збірку показано блідими лініями під нею.'), this.traction),
      card(t('Швидкість на колі'), t('Розрахункове коло, спільне для всього сайту. Зафіксована збірка — бліда лінія.'), this.lap),
      head(t('Олива й знос на колі')),
      this.oil,
      head(t('Усі показники')),
      this.table,
      limits,
    );
    this.setPinned(false);
  }

  /** The pin's word: 'Save for comparison', or 'Remove comparison' while a build is saved. */
  setPinned(on: boolean): void {
    this.pinButton.textContent = on ? DESIGNER_ACTIONS.unpin() : DESIGNER_ACTIONS.pin();
    this.pinButton.setAttribute('aria-pressed', String(on));
  }

  /** Why 'Drive' cannot take the build; empty when it can (the TitleBlock then offers it). */
  setDrive(why: string): void {
    this.driveWhy.textContent = why;
    this.driveWhy.hidden = !why;
  }

  /** A newer build is being worked out: the figures shown are the last one's. */
  setPending(on: boolean): void {
    this.root.classList.toggle('cd-pending', on);
  }

  update(p: CarPerformance, diagnoses: CarDiagnostic[], pinned: PinnedBuild | null, factory: boolean): void {
    this.last = { p, diagnoses, pinned, factory };
    const now = carMetrics(p);
    const was = pinned ? carMetrics(pinned.p) : null;
    const byId = (list: CarMetric[], id: string): CarMetric => list.find((m) => m.id === id)!;
    this.big.innerHTML = BIG.map((id) => {
      const m = byId(now, id);
      const a = was ? byId(was, id) : null;
      // v_max says in which gear it comes.
      const gear =
        id === 'vmax' && Number.isFinite(m.value)
          ? p.vmaxAtLimiter
            ? t('на {gear}-й, до відсічки', { gear: String(p.vmaxGear) })
            : t('на {gear}-й передачі', { gear: String(p.vmaxGear) })
          : '';
      const delta = a ? deltaText(m, a) : '';
      return `<div class="cd-big-item" data-metric="${id}">
        <span class="cd-big-name">${escapeHtml(m.name)}</span>
        <span class="cd-big-value">${escapeHtml(valueText(m))}</span>
        <span class="cd-level" title="${escapeHtml(LEVEL_HELP[m.level]())}">${escapeHtml(LEVELS[m.level]())}</span>
        ${gear && `<span class="cd-big-extra">${escapeHtml(gear)}</span>`}
        ${a ? `<span class="cd-big-a">${escapeHtml(t('було {value}', { value: valueText(a) }))}${delta ? ` <b class="${deltaClass(m, a).trim()}">${escapeHtml(delta)}</b>` : ''}</span>` : ''}
      </div>`;
    }).join('');
    // A ready car's figures beside the published ones, with why they differ; a build is no car anybody measured.
    this.factory.innerHTML = factory ? factoryModelHtml(factoryRows(p)) : '';
    this.diagnoses.innerHTML = diagnoses.length
      ? diagnoses
          .map(
            (d) =>
              `<div class="cd-diag cd-d-${d.severity}" data-diag="${escapeHtml(d.id)}"><h4><span class="cd-sev">${escapeHtml(SEVERITY[d.severity]())}</span> ${escapeHtml(d.title)}</h4><p>${escapeHtml(d.text)}</p>${d.fix ? `<p class="cd-fix">${escapeHtml(d.fix)}</p>` : ''}${linkHtml(d)}</div>`,
          )
          .join('')
      : `<p class="cd-clean">${t('Діагнозів немає: збірка виглядає здоровою.')}</p>`;
    this.table.innerHTML = `<table><thead><tr><th>${t('Показник')}</th><th>${t('Зараз')}</th>${was ? `<th>${t('Було')}</th>` : ''}<th>${t('Розрахунок')}</th></tr></thead><tbody>${now
      .map((m) => {
        const a = was ? byId(was, m.id) : null;
        const delta = a ? deltaText(m, a) : '';
        return `<tr data-metric="${m.id}"><th>${escapeHtml(m.name)}</th><td>${escapeHtml(valueText(m))}${delta ? ` <b class="${deltaClass(m, a!).trim()}">${escapeHtml(delta)}</b>` : ''}</td>${a ? `<td class="cd-a">${escapeHtml(valueText(a))}</td>` : ''}<td><span class="cd-level" title="${escapeHtml(LEVEL_HELP[m.level]())}">${escapeHtml(LEVELS[m.level]())}</span></td></tr>`;
      })
      .join('')}</tbody></table>`;
    this.traction.innerHTML = tractionSvg(p.gearbox.traction, pinned ? pinned.p.gearbox.traction : null);
    this.lap.innerHTML = lapSpeedSvg(p.lap, pinned ? pinned.p.lap : null);
    this.drawOil();
  }

  /** Oil and wear on the lap: null while they are being worked out. */
  setOil(oil: OilAndWear | null): void {
    this.oilNow = oil;
    this.drawOil();
  }

  private drawOil(): void {
    const last = this.last;
    if (!last) return;
    const ow = this.oilNow;
    if (!ow) {
      this.oil.innerHTML = `<p class="cd-card-text">${t('Рахую оливу на колі…')}</p>`;
      return;
    }
    const rows: Array<[string, string, string | null]> = [];
    const a = last.pinned?.oil ?? null;
    if (ow.oil) {
      rows.push([t('Мін. тиск, бар'), fmt(ow.oil.minPressure, 1), a?.oil ? fmt(a.oil.minPressure, 1) : null]);
      rows.push([t('Тиск нижчий за потрібний, с'), fmt(ow.oil.belowNeedS, 1), a?.oil ? fmt(a.oil.belowNeedS, 1) : null]);
      rows.push([t('Вкладиші витримають'), BAND_TEXT[ow.oil.band](), a?.oil ? BAND_TEXT[a.oil.band]() : null]);
    }
    const laps = (w: number): string => (w > 1e-6 ? t('кіл: {value}', { value: fmt(1 / w, 0) }) : BAND_TEXT.none());
    rows.push([t('Ресурс двигуна в темпі цього кола'), laps(ow.wearPerLap), a ? laps(a.wearPerLap) : null]);
    const pinned = !!last.pinned;
    this.oil.innerHTML = `${ow.oil ? '' : `<p class="cd-card-text">${t('Модель оливи охоплює лише поршневі двигуни.')}</p>`}<table><tbody>${rows
      .map(([name, value, was]) => `<tr><th>${escapeHtml(name)}</th><td>${escapeHtml(value)}</td>${pinned ? `<td class="cd-a">${was === null ? '' : escapeHtml(t('було {value}', { value: was }))}</td>` : ''}</tr>`)
      .join('')}</tbody></table>`;
  }
}
