// What the comparison of tyres puts into the shell's slots: the bend over the stage with its verdict, the panel's
// 'Setup' and 'About the tyres', the left panel's figures and the dash with the button and the chart.

import { TYRE_LANE } from '../../scene/palette.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import { ROAD_SURFACE_IDS } from '../../vehicle/surface.ts';
import { TYRE_IDS } from '../../vehicle/vehicle.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { COMPARE_CARS, SPEED, TEMPERATURE } from './state.ts';
import { esc, surfaceName } from './words.ts';

const chip = (lane: number): string => `<i class="ty-chip" style="--lane:${TYRE_LANE[lane]}" aria-hidden="true"></i>`;

export const bendHtml = (): string => `<div class="ty-bend" id="ty-bend">
    <div class="ty-picture">
      <canvas id="ty-canvas" role="img"></canvas>
      <p class="ty-legend">
        <span><i class="ty-key ty-key-circle" aria-hidden="true"></i>${t('скільки тримає колесо')}</span>
        <span><i class="ty-key ty-key-arrow" aria-hidden="true"></i>${t('скільки просить поворот')}</span>
        <span><i class="ty-key ty-key-over" aria-hidden="true"></i>${t('просить більше, ніж є')}</span>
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
    ${slider('ty-temperature', t('Температура дороги'), TEMPERATURE)}
    <div class="ty-ctl">
      <span class="ty-ctl-head"><span>${t('Дорога')}</span></span>
      <div class="segmented" id="ty-surface" role="group" aria-label="${t('Дорога')}">${ROAD_SURFACE_IDS.map((s) => `<button type="button" data-v="${s}" aria-pressed="false">${surfaceName(s)}</button>`).join('')}</div>
    </div>
    ${slider('ty-speed', t('Швидкість у повороті'), SPEED)}
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="ty-car"><span>${t('Яке авто')}</span></label>
      <select id="ty-car">${COMPARE_CARS.map((car) => `<option value="${car.id}">${esc(car.name)}</option>`).join('')}</select>
      <p class="ty-note" id="ty-car-note"></p>
    </div>
    <fieldset class="ty-ctl ty-types">
      <legend>${t('Які шини, від зовнішньої доріжки')}</legend>
      ${TYRE_LANE.map((_, lane) => `<label>${chip(lane)}<span class="visually-hidden">${t('Доріжка {n}', { n: lane + 1 })}</span><select data-lane="${lane}">${TYRE_IDS.map((id) => `<option value="${id}">${TYRE_NAMES[id]}</option>`).join('')}</select></label>`).join('')}
    </fieldset>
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
      <thead><tr>${heads.map((head) => `<th scope="col">${head}</th>`).join('')}</tr></thead>
      <tbody>${TYRE_LANE.map((_, lane) => row(lane, cells)).join('')}</tbody>
    </table>`;

/** The left panel: what the five cars come from. */
export const resultsHtml = (): string => `<div class="panel-scroll ty-results" id="ty-results" tabindex="0">
    <h3>${t('Хто тримає поворот')}</h3>
    <p class="ty-note" id="ty-asked"></p>
    ${table('ty-grip', [t('Шини'), t('Тертя'), t('Межа, км/год')], ['friction', 'speed'])}
    <p class="ty-note">${t('Тертя з графіка внизу, «≈» — оцінка. «Межа» — найбільша швидкість усього авто в цьому повороті.')}</p>
    <h3>${t('Переднє зовнішнє колесо')}</h3>
    ${table('ty-wheel', [t('Шини'), t('Просить'), t('Може')], ['asked', 'holds'])}
    <p class="ty-note" id="ty-wheel-note"></p>
  </div>`;

export const dashHtml = (): string => `${actionColumnHtml({ id: 'ty-action', label: t('У поворот'), primaryId: 'ty-go' })}
    <section class="dash-col ty-chart-col">
      <h4><b id="ty-chart-title"></b> <span><span class="ty-solid">${t('суцільна лінія — виміряно,')} </span>${t('пунктир — оцінка')}</span></h4>
      <div class="ty-chart-box"><canvas id="ty-chart" role="img"></canvas></div>
    </section>`;
