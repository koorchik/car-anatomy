// The designer's left panel (stage V9b): the verdict, the figures beside those of the car as made or of a design the
// visitor kept, how the drive is split against how the tyres would like it, what the model says is wrong, and what moves
// a figure the most. The figures come at once; the causes from idle time, a control at a time (causesPass).

import { diagnoseDriveline, worstOf, type Finding } from '../../../drive-layout/designer/diagnostics.ts';
import type { DrivelinePerformance } from '../../../drive-layout/designer/evaluate.ts';
import type { DesignKey } from '../../../drive-layout/designer/design.ts';
import { DRIVE_METRICS, type DriveCause, type DriveMetric, type DriveMetricId } from '../../../drive-layout/designer/sensitivity.ts';
import { t } from '../../../i18n/t.ts';
import { OVERLAY_LEGEND } from '../../../scene/driveline/overlay-legend.ts';
import { esc, num, pct } from '../words.ts';
import { changeText, changeTone, figureRows } from './figures.ts';
import { tryText } from './controls.ts';
import { fieldName, FINDINGS, METRIC_NOTES, METRICS, SEVERITY_NAMES, VERDICTS } from './words.ts';

export interface ResultsHost {
  /** The visitor asks what moves this figure. */
  ask(metric: DriveMetricId): void;
  /** The visitor goes to a control a cause names. */
  show(key: DesignKey): void;
}

const section = (id: string, title: string, body = ''): string => `<section id="dld-${id}"><h3>${title}</h3><div class="dld-body">${body}</div></section>`;

export const findingHtml = (f: Finding): string => {
  const words = FINDINGS[f.code];
  return `<article class="dld-finding" data-severity="${f.severity}" data-code="${f.code}">
    <h4><small>${SEVERITY_NAMES[f.severity]()}</small> ${esc(words.title(f))}</h4>
    <p>${esc(words.text(f))}</p>${words.fix ? `<p class="dld-fix">${esc(words.fix(f))}</p>` : ''}</article>`;
};

/** How the link splits the drive, on a bar from all front to all rear, with the shares the tyres would like. */
export function splitHtml(p: DrivelinePerformance): string {
  if (p.design.driven !== 'both') return '';
  const { split, idealSplit } = p;
  const mark = (share: number, name: string, id: string): string => `<i class="dld-split-mark" data-surface="${id}" style="left:${(100 * share).toFixed(1)}%" title="${esc(name)}"></i>`;
  const row = (name: string, value: string): string => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
  return `<div class="dld-split" aria-hidden="true"><i class="dld-split-front" style="width:${(100 * split).toFixed(1)}%"></i>${mark(idealSplit.dry, t('Вигідно на сухому'), 'dry')}${mark(idealSplit.snow, t('Вигідно на снігу'), 'snow')}</div>
    <dl class="dl-speeds">
      ${row(t('Цей привід дає'), t('{n} % уперед', { n: pct(split) }))}
      ${row(t('Вигідно на сухому'), t('{n} % уперед', { n: pct(idealSplit.dry) }))}
      ${row(t('Вигідно на снігу'), t('{n} % уперед', { n: pct(idealSplit.snow) }))}
    </dl>
    <p class="dl-note">${t('Вигідний поділ доводить шини обох осей до межі зчеплення одночасно. Суцільна риска — на сухому, пунктирна — на снігу.')}</p>`;
}

export function tableHtml(now: readonly DriveMetric[], was: readonly DriveMetric[] | null, wasName: string, asked: DriveMetricId, waiting: boolean): string {
  const rows = figureRows(now, was);
  if (waiting) rows.unshift({ id: 'dry100', name: METRICS.dry100.name, now: '…', was: was ? '…' : null, moved: false });
  return `<table class="dl-table dld-figures">
    ${was ? `<thead><tr><th scope="col"></th><th scope="col">${t('Зараз')}</th><th scope="col">${esc(wasName)}</th></tr></thead>` : ''}
    <tbody>${rows
      .map(({ id, name, now: a, was: b, moved }) => {
        const note = METRIC_NOTES[id]?.();
        const from = was?.find((m) => m.id === id);
        const to = now.find((m) => m.id === id);
        const tone = moved && from && to ? changeTone({ id, from: from.value, to: to.value }) : null;
        return `<tr data-metric="${id}"><th scope="row"><button type="button" class="dld-ask" data-ask="${id}" aria-pressed="${id === asked}">${esc(name)}</button>${note ? `<small>${note}</small>` : ''}</th><td data-tone="${tone ?? ''}">${esc(a ?? '—')}</td>${was ? `<td class="dld-was">${esc(b ?? '—')}</td>` : ''}</tr>`;
      })
      .join('')}</tbody></table>`;
}

const legendHtml = (): string =>
  OVERLAY_LEGEND.map(
    ({ name, scale, items }) => `<h4>${name}</h4><ul class="dld-legend">${items.map(({ shape, color, text }) => `<li><i data-shape="${shape}" style="--c:${color}" aria-hidden="true"></i>${text}</li>`).join('')}</ul>${scale ? `<p class="dl-note">${scale}</p>` : ''}`,
  ).join('');

const limitsHtml = (): string =>
  [
    t('Розгін у таблиці рахує швидка модель: авто — одна маса, а водій не помиляється. «Проїхати» рахує все авто крок за кроком, з підвіскою, шинами й валами, тому може трохи розійтися з таблицею.'),
    t('Водій у прогоні тисне на газ настільки, наскільки дозволяє зчеплення всіх шин разом, і не відпускає його, коли зірвалося одне колесо. Тому на снігу повний привід лише з вільними диференціалами або зі слабкою муфтою другої осі може розганятися помітно довше, ніж у таблиці, іноді на третину.'),
    t('Час 0–100 заводського приводу — той самий, що на решті сторінок сайту. Для твого приводу його змінено в стільки разів, у скільки він змінюється в моделі.'),
    t('Маси, втрати й жорсткість доданих мостів, валів і муфт — типові, а не чиїсь виміри. Електроніка стискає муфти за простими правилами, а як працюють справжні блоки керування, виробники не публікують.'),
    t('У кількох авто підвіска в прогоні типова для їхньої компоновки: власної в нашому розділі підвісок ще немає.'),
  ]
    .map((text) => `<p class="dl-note">${text}</p>`)
    .join('');

export interface ResultsModel {
  perf: DrivelinePerformance;
  now: readonly DriveMetric[];
  was: readonly DriveMetric[] | null;
  wasName: string;
  /** The site's 0–100 of the donor is still being worked out. */
  waiting: boolean;
}

export class DesignerResults {
  readonly root = document.createElement('div');
  asked: DriveMetricId = 'snow100';

  constructor(host: ResultsHost) {
    this.root.className = 'panel-scroll dld-results';
    this.root.id = 'dld-results';
    this.root.tabIndex = 0;
    this.root.innerHTML = `<p class="dld-verdict" id="dld-verdict"></p>
      ${section('findings', t('Діагнози'))}
      ${section('figures', t('Цифри'))}
      ${section('causes', t('Що це змінює'))}
      ${section('split-box', t('Поділ тяги між осями'))}
      <details class="dld-group"><summary>${t('Що намальовано під час прогону')}</summary>${legendHtml()}</details>
      <details class="dld-group"><summary>${t('Чого модель не знає')}</summary>${limitsHtml()}</details>`;
    this.root.addEventListener('click', (event) => {
      const at = event.target as HTMLElement;
      const ask = at.closest<HTMLElement>('[data-ask]')?.dataset.ask as DriveMetricId | undefined;
      const show = at.closest<HTMLElement>('[data-show]')?.dataset.show as DesignKey | undefined;
      if (ask) host.ask(ask);
      else if (show) host.show(show);
    });
  }

  private body(id: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`#dld-${id} .dld-body`)!;
  }

  update({ perf, now, was, wasName, waiting }: ResultsModel): void {
    const findings = diagnoseDriveline(perf);
    const worst = worstOf(findings) ?? 'clean';
    const verdict = this.root.querySelector<HTMLElement>('#dld-verdict')!;
    verdict.dataset.severity = worst;
    verdict.textContent = VERDICTS[worst]();
    this.body('findings').innerHTML = findings.length ? findings.map(findingHtml).join('') : `<p class="dl-note">${t('Модель не бачить у цьому приводі нічого, про що варто попередити.')}</p>`;
    // The figure asked about may be gone with the part that had it.
    if (!now.some((m) => m.id === this.asked)) this.asked = now.find((m) => m.id === 'snow100') ? 'snow100' : DRIVE_METRICS.find((id) => now.some((m) => m.id === id))!;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.ask;
    this.body('figures').innerHTML = `${tableHtml(now, was, wasName, this.asked, waiting)}<p class="dl-note">${t('Обери цифру, щоб побачити, що змінює її найдужче. {place}', { place: placeText(perf) })}</p>`;
    if (focused) this.root.querySelector<HTMLElement>(`[data-ask="${focused}"]`)?.focus({ preventScroll: true });
    this.root.querySelector<HTMLElement>('#dld-split-box')!.hidden = perf.design.driven !== 'both';
    this.body('split-box').innerHTML = splitHtml(perf);
  }

  /** What moves the figure asked about; null while it is being worked out. */
  setCauses(perf: DrivelinePerformance, causes: readonly DriveCause[] | null): void {
    const name = METRICS[this.asked].name;
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-ask]')) b.setAttribute('aria-pressed', String(b.dataset.ask === this.asked));
    this.body('causes').innerHTML = `<p class="dld-asked">${esc(name)}</p>${
      causes === null
        ? `<p class="dl-note">${t('Пробую кожен параметр…')}</p>`
        : causes.length
          ? `<ul class="dld-causes">${causes
              .map(({ key, value, change }) => `<li><button type="button" data-show="${key}"><span>${esc(fieldName(perf.design, key))}<small>${esc(tryText(perf.design, key, value))}</small></span><b data-tone="${changeTone(change) ?? ''}">${esc(changeText(change))}</b></button></li>`)
              .join('')}</ul>`
          : `<p class="dl-note">${t('Жоден параметр цієї цифри помітно не змінює.')}</p>`
    }`;
  }
}

/** Where the drive stands among the donor's own ones by what it loses. */
export const placeText = ({ efficiencyRank: { place, of } }: DrivelinePerformance): string =>
  of < 2 ? '' : place === 1 ? t('Жоден інший привід цього авто не втрачає менше.') : t('За втратами цей привід {place}-й серед {of} можливих у цього авто, рахуючи від найменших.', { place: num(place), of: num(of) });
