// What the comparison of tyres puts into the shell's slots: the bend over the stage with its verdict, the panel's
// 'Setup' and 'About the tyres', the left panel's figures and the dash with the button, the switch of what differs and
// the two charts.

import { TYRE_LANE } from '../../scene/palette.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_IDS } from '../../vehicle/vehicle.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { roadSettingsHtml, tyreSettingsHtml } from './setup-panel.ts';
import { COMPARE_CARS, DIFFERS, SPEED, type Differ } from './state.ts';
import { esc } from './words.ts';

const chip = (lane: number): string => `<i class="ty-chip" style="--lane:${TYRE_LANE[lane]}" aria-hidden="true"></i>`;

export const bendHtml = (): string => `<div class="ty-bend" id="ty-bend">
    <div class="ty-picture">
      <canvas id="ty-canvas" role="img"></canvas>
      <p class="ty-legend">
        <span><i class="ty-key ty-key-circle" aria-hidden="true"></i>${t('скільки тримає колесо')}</span>
        <span><i class="ty-key ty-key-arrow" aria-hidden="true"></i>${t('скільки треба на повороті')}</span>
        <span><i class="ty-key ty-key-over" aria-hidden="true"></i>${t('треба більше, ніж є')}</span>
        <span id="ty-scale"></span>
      </p>
      <aside class="ty-point" id="ty-point" hidden><div id="ty-point-body"></div><button type="button" class="btn ty-point-close" id="ty-point-close" aria-label="${t('Закрити')}">×</button></aside>
    </div>
    <p class="ty-verdict" id="ty-verdict" role="status"></p>
    <p class="ty-reason" id="ty-reason"></p>
  </div>`;

const slider = (id: string, label: string, { min, max }: { min: number; max: number }): string => `<div class="ty-ctl">
      <label class="ty-ctl-head" for="${id}"><span>${label}</span><output id="${id}-value" for="${id}"></output></label>
      <input type="range" id="${id}" min="${min}" max="${max}" step="1" />
      <p class="ty-note" id="${id}-note"></p>
    </div>`;

export const settingsHtml = (): string => `<div class="panel-scroll ty-settings" id="ty-settings" data-panel-tab="settings" tabindex="0">
    ${roadSettingsHtml()}
    ${slider('ty-speed', t('Швидкість у повороті'), SPEED)}
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="ty-car"><span>${t('Яке авто')}</span></label>
      <select id="ty-car">${COMPARE_CARS.map((car) => `<option value="${car.id}">${esc(car.name)}</option>`).join('')}</select>
      <p class="ty-note" id="ty-car-note"></p>
    </div>
    <fieldset class="ty-ctl ty-types" id="ty-types">
      <legend>${t('Які шини, від зовнішньої доріжки')}</legend>
      ${TYRE_LANE.map((_, lane) => `<label>${chip(lane)}<span class="visually-hidden">${t('Доріжка {n}', { n: lane + 1 })}</span><select data-lane="${lane}">${TYRE_IDS.map((id) => `<option value="${id}">${TYRE_NAMES[id]}</option>`).join('')}</select></label>`).join('')}
    </fieldset>
    <div class="ty-ctl" id="ty-lanes">
      <span class="ty-ctl-head"><span id="ty-lanes-title"></span></span>
      <div class="ty-lanes" role="group" aria-labelledby="ty-lanes-title">${TYRE_LANE.map((_, lane) => `<button type="button" data-lane="${lane}" aria-pressed="false">${chip(lane)}<span></span><small></small></button>`).join('')}</div>
      <p class="ty-note" id="ty-lanes-note"></p>
    </div>
    ${tyreSettingsHtml()}
    <button type="button" class="btn" id="ty-reset">${t('Скинути')}</button>
  </div>
  <div class="panel-scroll" id="ty-about" data-panel-tab="about" tabindex="0">
    <p id="ty-stop" hidden><a class="btn" id="ty-stop-link" href="#/brakes">${t('А як вони гальмують?')}</a></p>
    <div id="ty-article"></div>
    <h3>${t('Тести на цій дорозі')}</h3>
    <div id="ty-tests"></div>
  </div>`;

const row = (lane: number, cells: readonly string[]): string => `<tr data-lane="${lane}"><th scope="row">${chip(lane)}<span data-cell="name"></span></th>${cells.map((cell) => `<td data-cell="${cell}"></td>`).join('')}</tr>`;
const table = (id: string, heads: readonly string[], cells: readonly string[]): string => `<table class="ty-table" id="${id}">
      <thead><tr>${heads.map((head) => `<th scope="col">${head.replace('/', '/\u2060')}</th>`).join('')}</tr></thead>
      <tbody>${TYRE_LANE.map((_, lane) => row(lane, cells)).join('')}</tbody>
    </table>`;

/** The left panel: what the five cars come from. */
export const resultsHtml = (): string => `<div class="panel-scroll ty-results" id="ty-results" tabindex="0">
    <h3>${t('Хто тримає поворот')}</h3>
    <p class="ty-note" id="ty-asked"></p>
    ${table('ty-grip', [t('Шини'), t('Тертя'), t('Межа, км/год'), t('Спливає, км/год')], ['friction', 'speed', 'floats'])}
    <p class="ty-note" id="ty-grip-note"></p>
    <h3>${t('Пляма переднього колеса')}</h3>
    ${table('ty-patch', [t('Шини'), t('Довжина × ширина, мм'), t('Суха частка')], ['patch', 'dry'])}
    <p class="ty-note" id="ty-patch-note"></p>
    <h3>${t('Переднє зовнішнє колесо')}</h3>
    ${table('ty-wheel', [t('Шини'), t('Треба'), t('Може')], ['asked', 'holds'])}
    <p class="ty-note" id="ty-wheel-note"></p>
  </div>`;

const DIFFER_WORDS: Readonly<Record<Differ, () => string>> = {
  type: () => t('Типом'),
  width: () => t('Шириною'),
  pressure: () => t('Тиском'),
  tread: () => t('Протектором'),
};

/** What differs between the five cars: four buttons, and a list in their place where a phone's column is too narrow. */
const differHtml = (): string => `<div class="ty-differ">
      <span class="ty-differ-title" id="ty-differ-title">${t('Різняться')}</span>
      <div class="segmented" id="ty-differ" role="group" aria-labelledby="ty-differ-title">${DIFFERS.map((id) => `<button type="button" data-v="${id}" aria-pressed="false">${DIFFER_WORDS[id]()}</button>`).join('')}</div>
      <select id="ty-differ-list" aria-labelledby="ty-differ-title">${DIFFERS.map((id) => `<option value="${id}">${DIFFER_WORDS[id]()}</option>`).join('')}</select>
    </div>`;

export const dashHtml = (): string => `${actionColumnHtml({ id: 'ty-action', label: t('У поворот'), primaryId: 'ty-go', extra: differHtml() })}
    <section class="dash-col ty-chart-col" id="ty-by-weather">
      <h4><b id="ty-chart-title"></b> <span><span class="ty-solid">${t('суцільна лінія — виміряно,')} </span>${t('пунктир — оцінка')}</span></h4>
      <div class="ty-chart-box"><canvas id="ty-chart" role="img"></canvas></div>
    </section>
    <section class="dash-col ty-chart-col" id="ty-by-water" hidden>
      <h4><b>${t('Швидкість залежно від глибини води, км/год')}</b> <span><span class="ty-solid">${t('суцільна лінія — межа повороту,')} </span>${t('пунктир — шина спливає')}</span></h4>
      <div class="ty-chart-box"><canvas id="ty-water" role="img"></canvas></div>
    </section>`;
