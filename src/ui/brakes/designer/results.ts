// The brake designer's left panel (stage B8c): the verdict, what the model says is wrong, the figures beside those of
// the car as made or of a design the visitor kept, and what moves a figure the most. The figures come with the design;
// the causes from idle time, a control at a time (causesPass).

import type { BrakeDesign, DesignKey } from '../../../brake-designer/design.ts';
import type { BrakeDiagnosis } from '../../../brake-designer/diagnostics.ts';
import type { BrakeCause, MetricId } from '../../../brake-designer/sensitivity.ts';
import { t } from '../../../i18n/t.ts';
import { HEAT_LEGEND, type HeatMode } from '../../../scene/brakes/heat-material.ts';
import type { Metric } from '../../../shared/sensitivity-core.ts';
import { carLegendHtml } from '../balance-legend.ts';
import { esc, num } from '../words.ts';
import { triedText } from './controls.ts';
import { figureRows } from './figures.ts';
import { FINDINGS, fullName, lawText, METRICS, SEVERITY_NAMES, VERDICTS } from './words.ts';

export interface ResultsHost {
  /** The visitor asks what moves this figure. */
  ask(metric: MetricId): void;
  /** The visitor goes to a control a cause names. */
  show(key: DesignKey): void;
}

const section = (id: string, title: string, body = ''): string => `<section id="bkd-${id}"><h3>${title}</h3><div class="bkd-body">${body}</div></section>`;

export const findingHtml = ({ id, severity, values }: BrakeDiagnosis): string => {
  const words = FINDINGS[id];
  return `<article class="bkd-finding" data-severity="${severity}" data-code="${id}">
    <h4><small>${SEVERITY_NAMES[severity]()}</small> ${esc(words.title(values))}</h4>
    <p>${esc(words.text(values))}</p>${words.fix && severity !== 'note' ? `<p class="bkd-fix">${esc(words.fix(values))}</p>` : ''}</article>`;
};

export function tableHtml(now: readonly Metric[], was: readonly Metric[] | null, wasName: string, asked: MetricId, main: boolean): string {
  return `<table class="bkd-figures">
    ${was ? `<thead><tr><th scope="col"></th><th scope="col">${t('Зараз')}</th><th scope="col">${esc(wasName)}</th></tr></thead>` : ''}
    <tbody>${figureRows(now, was)
      .filter((r) => r.main === main)
      .map(
        ({ id, name, now: a, was: b, tone }) =>
          `<tr data-metric="${id}"><th scope="row"><button type="button" class="bkd-ask" data-ask="${id}" aria-pressed="${id === asked}">${esc(name)}</button></th><td data-tone="${tone ?? ''}">${esc(a)}</td>${b !== null ? `<td class="bkd-was">${esc(b)}</td>` : ''}</tr>`,
      )
      .join('')}</tbody></table>`;
}

/** The colours of the heat in a mode of the 3D. */
const legendHtml = (mode: HeatMode): string =>
  `<ul class="bkd-legend">${HEAT_LEGEND[mode].map(({ celsius, color }) => `<li><i style="--c:${color}" aria-hidden="true"></i>${t('{n} °C', { n: num(celsius) })}</li>`).join('')}</ul>`;

const limitsHtml = (): string =>
  [
    t('Таблицю рахує швидка модель: авто — одна маса, а водій завжди використовує все зчеплення шин. «Гальмування цілого авто» враховує ще підвіску, ковзання й клапани ABS. На сухій дорозі обидва шляхи майже збігаються, а на снігу й льоду другий помітно довший; чому саме, пояснено в самій сцені.'),
    t('Те, як тертя колодок залежить від температури, типове для їхнього класу, а не виміряне на справжніх колодках. Обдув диска, повітроводи й жорсткість скоб теж оцінено.'),
    t('Шлях тепла спрощено: диск, маточина, колодки, скоба й рідина. Тріщин, жолоблення диска й зносу колодок модель не рахує.'),
    t('Маси дисків і барабанів ця сторінка до маси авто не додає: кілька кілограмів майже не змінюють гальмівного шляху. Різницю із заводськими враховує конструктор авто.'),
    lawText(),
  ]
    .map((text) => `<p class="bkd-note">${text}</p>`)
    .join('');

export interface ResultsModel {
  findings: readonly BrakeDiagnosis[];
  now: readonly Metric[];
  was: readonly Metric[] | null;
  wasName: string;
  /** The speed the stops are from, km/h: not every car reaches the usual one. */
  fromKmh: number;
}

export class DesignerResults {
  readonly root = document.createElement('div');
  asked: MetricId = 'tenthStop';

  constructor(host: ResultsHost) {
    this.root.className = 'panel-scroll bkd-results';
    this.root.id = 'bkd-results';
    this.root.tabIndex = 0;
    this.root.innerHTML = `<p class="bkd-verdict" id="bkd-verdict"></p>
      ${section('findings', t('Діагнози'))}
      ${section('figures', t('Цифри'))}
      ${section('causes', t('Що це змінює'))}
      <details class="bkd-group" id="bkd-more"><summary>${t('Усі цифри')}</summary><div class="bkd-body"></div></details>
      <details class="bkd-group"><summary>${t('Що намальовано на авто')}</summary>${carLegendHtml()}</details>
      <details class="bkd-group"><summary>${t('Кольори нагріву')}</summary><p class="bkd-note">${t('Так бачить око: метал світиться лише від 500 °C.')}</p>${legendHtml('glow')}<p class="bkd-note">${t('Умовні кольори, перемикач «Тепло кольором» під сценою:')}</p>${legendHtml('scale')}</details>
      <details class="bkd-group"><summary>${t('Чого модель не знає')}</summary>${limitsHtml()}</details>`;
    this.root.addEventListener('click', (event) => {
      const at = event.target as HTMLElement;
      const ask = at.closest<HTMLElement>('[data-ask]')?.dataset.ask as MetricId | undefined;
      const show = at.closest<HTMLElement>('[data-show]')?.dataset.show as DesignKey | undefined;
      if (ask) host.ask(ask);
      else if (show) host.show(show);
    });
  }

  private body(id: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`#bkd-${id} .bkd-body`)!;
  }

  update({ findings, now, was, wasName, fromKmh }: ResultsModel): void {
    // The model lists the worst first.
    const worst = findings[0]?.severity ?? 'clean';
    const verdict = this.root.querySelector<HTMLElement>('#bkd-verdict')!;
    verdict.dataset.severity = worst;
    verdict.textContent = VERDICTS[worst]();
    this.body('findings').innerHTML = findings.length ? findings.map(findingHtml).join('') : `<p class="bkd-note">${t('Модель не знайшла в цих гальмах нічого, про що варто попередити.')}</p>`;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.ask;
    this.body('figures').innerHTML = `${tableHtml(now, was, wasName, this.asked, true)}<p class="bkd-note">${t('Гальмування — з {v} км/год на повну силу. Вибери цифру, щоб побачити, що змінює її найбільше.', { v: num(fromKmh) })}</p>`;
    this.body('more').innerHTML = tableHtml(now, was, wasName, this.asked, false);
    if (focused) this.root.querySelector<HTMLElement>(`[data-ask="${focused}"]`)?.focus({ preventScroll: true });
  }

  /** What moves the figure asked about; null while it is being worked out. */
  setCauses(d: BrakeDesign, causes: readonly BrakeCause[] | null): void {
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-ask]')) b.setAttribute('aria-pressed', String(b.dataset.ask === this.asked));
    this.body('causes').innerHTML = `<p class="bkd-asked">${esc(METRICS[this.asked].name())}</p>${
      causes === null
        ? `<p class="bkd-note">${t('Пробую кожен параметр…')}</p>`
        : causes.length
          ? `<ul class="bkd-causes">${causes
              .map(({ key, label, effect }) => `<li><button type="button" data-show="${key}"><span>${esc(fullName(key))}<small>${esc(triedText(d, key, label))}</small></span><b>${esc(effect.text)}</b></button></li>`)
              .join('')}</ul>`
          : `<p class="bkd-note">${t('Жоден параметр цієї цифри помітно не змінює.')}</p>`
    }`;
  }
}
