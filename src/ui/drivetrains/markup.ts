// What the drivetrains section puts into the shell's slots: the race over the stage with its legend, the panel's 'Setup'
// (the car, the road and the figures of the car) and 'About the drive', the left panel's figures and the dash with
// the button, the lanes and the chart.

import { DRIVE_LAYOUTS } from '../../data/drive-layouts.ts';
import { carById } from '../../data/cars.ts';
import { LAUNCH_LANES } from '../../drive-layout/launch-bound.ts';
import { LAUNCH_RANGES, type LaunchNumber } from '../../drive-layout/launch-car.ts';
import { t } from '../../i18n/t.ts';
import { ROAD_SURFACE_IDS } from '../../vehicle/surface.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { shoeSelectHtml } from '../widgets/shoe.ts';
import { closedFormNote, esc, surfaceName } from './words.ts';

const chip = (lane: string): string => `<i class="dl-chip" data-lane="${lane}" aria-hidden="true"></i>`;

export const raceHtml = (): string => `<div class="dl-race" id="dl-race">
    <canvas id="dl-canvas" role="img"></canvas>
    <p class="dl-model" id="dl-model" role="status"></p>
    <p class="dl-legend" id="dl-legend">
      <span><i class="dl-key dl-key-arrow" aria-hidden="true"></i>${t('тяга осі')}</span>
      <span><i class="dl-key dl-key-cap" aria-hidden="true"></i>${t('скільки тримають її шини')}</span>
      <span><i class="dl-key dl-key-limit" aria-hidden="true"></i>${t('межа')}</span>
      <span><i class="dl-key dl-key-bar" aria-hidden="true"></i>${t('вага на осі; риска — у спокої')}</span>
      <span class="dl-legend-scale" id="dl-scale"></span>
    </p>
  </div>`;

const slider = (key: LaunchNumber, label: string): string => {
  const { min, max, step } = LAUNCH_RANGES[key];
  const mark = key === 'splitFront' ? '<i class="dl-mark" id="dl-split-mark" aria-hidden="true"></i>' : '';
  return `<div class="dl-ctl">
      <label class="dl-ctl-head" for="dl-${key}"><span>${label}</span><output id="dl-${key}-value" for="dl-${key}"></output></label>
      <span class="dl-track">${mark}<input type="range" id="dl-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="dl-${key}-note"></p>
    </div>`;
};

/** The panel's 'Setup'. */
export const settingsHtml = (): string => `<div class="panel-scroll dl-settings" id="dl-settings" data-panel-tab="settings" tabindex="0">
    <div class="dl-ctl">
      <label class="dl-ctl-head" for="dl-car"><span>${t('Яке авто')}</span></label>
      <select id="dl-car">${DRIVE_LAYOUTS.map((r) => `<option value="${r.car}">${esc(carById(r.car)!.name)}</option>`).join('')}</select>
      <p class="dl-note" id="dl-car-note"></p>
    </div>
    <div class="dl-ctl">
      <span class="dl-ctl-head"><span>${t('Дорога')}</span></span>
      <div class="segmented dl-surface" id="dl-surface" role="group" aria-label="${t('Дорога')}">${ROAD_SURFACE_IDS.map((s) => `<button type="button" data-v="${s}" aria-pressed="false">${surfaceName(s)}</button>`).join('')}</div>
    </div>
    <div class="dl-ctl">
      <label class="dl-ctl-head" for="dl-tyre"><span>${t('Шини')}</span></label>
      ${shoeSelectHtml('dl-tyre')}
      <p class="dl-note"><span id="dl-tyre-note"></span> <a id="dl-tyre-link" href="#/" hidden>${t('Порівняти шини')}</a></p>
    </div>
    ${slider('cgHeightM', t('Висота центра мас'))}
    ${slider('frontShare', t('Вага на передній осі'))}
    ${slider('splitFront', t('Поділ повного приводу'))}
    ${slider('massKg', t('Маса з водієм'))}
    <button type="button" class="btn" id="dl-factory">${t('Як із заводу')}</button>
  </div>
  <div class="panel-scroll" id="dl-about" data-panel-tab="about" tabindex="0"></div>`;

/** The left panel: what the race comes from. */
export const resultsHtml = (): string => `<div class="panel-scroll dl-results" id="dl-results" tabindex="0">
    <table class="dl-table">
      <thead><tr><th scope="col">${t('Привід')}</th><th scope="col">${t('Межа')}</th><th scope="col">${t('0–100')}</th></tr></thead>
      <tbody>${LAUNCH_LANES.map((lane) => `<tr data-lane="${lane}"><th scope="row">${chip(lane)}<span data-cell="name"></span><small data-cell="by"></small></th><td data-cell="limit"></td><td><span data-cell="time"></span><small data-cell="when"></small></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note" id="dl-time-note"></p>
    <h3>${t('Привід чи шини')}</h3>
    <table class="dl-table dl-shod">
      <thead><tr><th scope="col" id="dl-shod-road"></th><th scope="col">${t('Рушає')}</th><th scope="col">${t('У повороті')}</th></tr></thead>
      <tbody>${(['four', 'two'] as const).map((side) => `<tr><th scope="row"><i class="dl-chip" id="dl-shod-${side}-chip" aria-hidden="true"></i><button type="button" class="dl-watch" id="dl-shod-${side}" title="${t('Показати цей заїзд')}"></button></th><td id="dl-shod-${side}-pull"></td><td id="dl-shod-${side}-bend"></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note" id="dl-shod-note"></p>
    <h3>${t('Найкращий поділ')}</h3>
    <p class="dl-big"><b id="dl-ideal"></b> <span>${t('вперед : назад')}</span></p>
    <p id="dl-ideal-note"></p>
    <h3>${t('Доки веде повний')}</h3>
    <p class="dl-note">${closedFormNote()}</p>
    <dl class="dl-speeds">
      <div><dt>${t('повний виходить на межу потужності')}</dt><dd id="dl-v-awd"></dd></div>
      <div><dt>${t('власний привід виходить на неї, і перевага зникає')}</dt><dd id="dl-v-own"></dd></div>
    </dl>
    <p class="dl-note" id="dl-v-note"></p>
  </div>`;

export const dashHtml = (): string => `${actionColumnHtml({ id: 'dl-action', label: t('Старт'), primaryId: 'dl-start', more: [{ id: 'dl-pause', label: t('Пауза'), pressed: false }] })}
    <section class="dash-col dl-now" id="dl-now">
      <h4>${t('Зараз')}<span class="dl-now-unit">${t('км/год')}</span></h4>
      <table class="dl-now-table"><tbody>${LAUNCH_LANES.map((lane) => `<tr data-lane="${lane}"><th scope="row">${chip(lane)}<span data-cell="name"></span></th><td><b data-cell="v">0</b><span class="dl-row-unit"> ${t('км/год')}</span></td><td data-cell="gap"></td></tr>`).join('')}</tbody></table>
    </section>
    <section class="dash-col dl-chart-col">
      <h4 id="dl-chart-title"></h4>
      <canvas id="dl-chart" role="img"></canvas>
    </section>`;
