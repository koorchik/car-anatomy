// What the page of the stopping distance puts into the shell's slots: the road with its legend, the panel's 'Setup'
// (what is compared, what all four share, each lane's own), the left panel's figures, and the dash with the button, the
// speeds and the curve.

import { t } from '../../../i18n/t.ts';
import { SURFACE_IDS } from '../../../vehicle/surface.ts';
import { actionColumnHtml } from '../../widgets/action-column.ts';
import { esc, surfaceName } from '../words.ts';
import { LANES, PRESETS, REACTION, REACTION_MARKS, sharedTyres, SPEED, STOP_CARS } from './comparison.ts';
import { carName, presetTitle, reactionMarkName, secondsText, tyreName } from './words.ts';

const lanes = <T,>(make: (i: number) => T): T[] => Array.from({ length: LANES }, (_, i) => make(i));

export const chip = (lane: number): string => `<i class="brs-chip" data-lane="${lane}" aria-hidden="true"></i>`;

export const roadHtml = (): string => `<div class="brs-road" id="brs-road">
    <canvas id="brs-canvas" role="img"></canvas>
    <p class="brs-legend">
      <span><i class="brs-key" data-key="reaction" aria-hidden="true"></i>${t('водій ще не натиснув')}</span>
      <span><i class="brs-key" data-key="braking" aria-hidden="true"></i>${t('гальмує')}</span>
      <span><i class="brs-key" data-key="skid" aria-hidden="true"></i>${t('колесо ковзає')}</span>
      <span><i class="brs-key" data-key="force" aria-hidden="true"></i>${t('сила гальм осі; контур — скільки тримають шини')}</span>
      <span><i class="brs-key" data-key="measured" aria-hidden="true"></i>${t('замір журналу')}</span>
      <span class="brs-legend-scale" id="brs-scale"></span>
    </p>
  </div>`;

const slider = (id: string, label: string, { min, max, step }: { min: number; max: number; step: number }, under = ''): string => `<div class="brk-ctl">
      <label class="brk-ctl-head" for="${id}"><span>${label}</span><output id="${id}-value" for="${id}"></output></label>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" />
      ${under}
    </div>`;

const segment = (id: string, label: string, options: ReadonlyArray<readonly [value: string, label: string]>, note = ''): string => `<div class="brk-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented brs-segment" id="${id}" role="group" aria-label="${label}">${options.map(([v, text]) => `<button type="button" data-v="${v}" aria-pressed="false">${text}</button>`).join('')}</div>
      ${note}
    </div>`;

const option = (value: string, label: string): string => `<option value="${value}">${esc(label)}</option>`;

const select = (id: string, label: string, options: string, note = ''): string => `<div class="brk-ctl">
      <label class="brk-ctl-head" for="${id}"><span>${label}</span></label>
      <select id="${id}">${options}</select>
      ${note}
    </div>`;

/** What a lane may have of its own; the options are written with the lane, since they name what all four have. */
const OWN = ['tyre', 'surface', 'abs', 'hot', 'option'] as const;
export type OwnChoice = (typeof OWN)[number];
const ownLabel = (choice: OwnChoice): string =>
  ({
    tyre: () => t('Шини'),
    surface: () => t('Дорога'),
    abs: () => t('ABS'),
    hot: () => t('Гальма перед зупинкою'),
    option: () => t('Комплект гальм'),
  })[choice]();

const laneHtml = (i: number): string => `<details class="brs-lane" id="brs-lane-${i}">
      <summary>${chip(i)}<span><b id="brs-lane-${i}-name"></b><small id="brs-lane-${i}-mark"></small></span></summary>
      ${select(`brs-lane-${i}-car`, t('Автомобіль'), STOP_CARS.map((car) => option(car, carName(car))).join(''))}
      ${OWN.map((choice) => `<div id="brs-lane-${i}-${choice}-row">${select(`brs-lane-${i}-${choice}`, ownLabel(choice), '')}</div>`).join('\n      ')}
    </details>`;

export const settingsHtml = (): string => `<div class="panel-scroll brs-settings" id="brs-setup" data-panel-tab="settings" tabindex="0">
    ${select('brs-preset', t('Що порівнюємо'), [...PRESETS.map((p) => option(p.id, presetTitle(p.id))), option('', presetTitle(null))].join(''), `<p class="brk-note" id="brs-alike"></p>`)}
    ${slider('brs-speed', t('Швидкість'), SPEED, '<p class="brk-note" id="brs-speed-note"></p>')}
    ${slider(
      'brs-reaction',
      t('Реакція водія'),
      REACTION,
      `<div class="brs-marks" id="brs-marks" role="group" aria-label="${t('Як швидко реагують водії')}">${REACTION_MARKS.map((m) => `<button type="button" data-v="${m.s}" aria-pressed="false"><b>${secondsText(m.s)}</b> ${reactionMarkName(m.id)}</button>`).join('')}</div>
      <p class="brk-note">${t('Позначки: перші три з огляду Green (2000), 2,5 с закладають у розрахунок доріг. Про ці оцінки сперечаються, тому тут повзунок.')}</p>`,
    )}
    ${segment('brs-surface', t('Дорога'), SURFACE_IDS.map((s) => [s, surfaceName(s)] as const))}
    ${select('brs-tyre', t('Шини'), [option('', t('у кожного авто свої')), ...sharedTyres().map((id) => option(id, tyreName(id)))].join(''), '<p class="brk-note" id="brs-tyre-note"></p>')}
    ${segment('brs-abs', t('ABS'), [['on', t('Працює')], ['off', t('Вимкнено')]], `<p class="brk-note" id="brs-abs-note"></p>`)}
    ${segment('brs-hot', t('Гальма перед зупинкою'), [['cold', t('Холодні')], ['hot', t('Після 10 гальмувань')]], `<p class="brk-note" id="brs-hot-note"></p>`)}
    <h3>${t('Кожна смуга окремо')}</h3>
    ${lanes(laneHtml).join('\n    ')}
    <button type="button" class="btn" id="brs-reset">${t('Як спочатку')}</button>
  </div>
  <div class="panel-scroll" id="brs-about" data-panel-tab="about" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll brk-results brs-results" id="brs-results" tabindex="0">
    <table class="brs-table">
      <thead><tr><th scope="col">${t('Смуга')}</th><th scope="col">${t('Реакція, м')}</th><th scope="col">${t('Гальма, м')}</th><th scope="col">${t('Разом, м')}</th></tr></thead>
      <tbody id="brs-rows"></tbody>
    </table>
    <h3>${t('Що тут видно')}</h3>
    <ul class="brs-says" id="brs-says"></ul>
  </div>`;

export const dashHtml = (): string => `${actionColumnHtml({
  id: 'brs-action',
  label: t('Поїхали'),
  primaryId: 'brs-start',
  more: [
    { id: 'brs-pause', label: t('Пауза'), pressed: false },
    { id: 'brs-end', label: t('До кінця') },
  ],
})}
    <section class="dash-col brs-now" id="brs-now">
      <h4>${t('Зараз')}</h4>
      <table class="brs-now-table"><tbody>${lanes((i) => `<tr data-lane="${i}"><th scope="row">${chip(i)}<span data-cell="name"></span></th><td><b data-cell="v">0</b><span class="brs-unit"> ${t('км/год')}</span></td><td data-cell="x"></td></tr>`).join('')}</tbody></table>
    </section>
    <section class="dash-col brs-chart-col">
      <h4>${t('Шлях до зупинки залежно від швидкості')}</h4>
      <canvas id="brs-chart" role="img"></canvas>
    </section>`;
