// What the scene of two cars puts into the shell's slots: the captions over the stage, the dash, the lists of cars and the
// left panel with its table and the legend.

import { carBodyById } from '../../../data/car-bodies.ts';
import { PAIR_CARS } from '../../../data/driveline-pairs.ts';
import { PAIR_RANGES, PAIR_ROADS, type PairRoad } from '../../../drive-layout/pair-rig.ts';
import { t } from '../../../i18n/t.ts';
import { DRIVE_OVERLAY, PAIR_ENGINE, PAIR_LOAD, POWER, TORQUE_WAY } from '../../../scene/palette.ts';
import { actionColumnHtml } from '../../widgets/action-column.ts';
import { esc } from '../words.ts';
import { modesHtml } from './modes.ts';

export const labelsHtml = (): string => '<div class="dlx-labels" id="dlx-labels" aria-hidden="true"></div>';

export const toolsHtml = (): string => `<div class="dlx-tools">
    <label class="tool"><span class="tool-label">${t('Розміри')}</span><input type="checkbox" data-layer="sizes" checked /></label>
    <label class="tool"><span class="tool-label">${t('Вага')}</span><input type="checkbox" data-layer="loads" checked /></label>
  </div>`;

const roadName = (road: PairRoad): string => ({ dry: () => t('Сухо'), 'ice-front': () => t('Лід під передніми'), 'ice-rear': () => t('Лід під задніми') })[road]();

const slider = (key: 'throttle' | 'grade', label: string): string => {
  const { min, max, step } = PAIR_RANGES[key];
  return `<div><label class="dl-ctl-head" for="dlx-${key}"><span>${label}</span><output id="dlx-${key}-value" for="dlx-${key}"></output></label>
      <input type="range" id="dlx-${key}" min="${min}" max="${max}" step="${step}" /></div>`;
};

const swatch = (color: string, text: string): string => `<li><i class="dlx-swatch" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

export const dashHtml = (): string => `${actionColumnHtml({ id: 'dlx-action', label: t('Їхати'), primaryId: 'dlx-go', more: [{ id: 'dlx-restart', label: t('Спочатку') }] })}
    ${modesHtml()}
    <section class="dash-col dlx-sliders">
      ${slider('throttle', t('Газ'))}
      ${slider('grade', t('Ухил'))}
      <p class="dl-note">${t('Однаково для обох авто')}</p>
    </section>
    <section class="dash-col dlx-road">
      <h4>${t('Дорога')}</h4>
      <div class="dlx-roads" id="dlx-road" role="group" aria-label="${t('Дорога')}">${PAIR_ROADS.map((r) => `<button type="button" class="chip" data-v="${r}" aria-pressed="false">${roadName(r)}</button>`).join('')}</div>
      <label class="check dlx-lever" id="dlx-lever-row" hidden><input type="checkbox" id="dlx-lever" /><span id="dlx-lever-name"></span></label>
    </section>
    <section class="dash-col dlx-way">
      <h4>${t('Шлях моменту')}</h4>
      <div class="dlx-way-keys">
        <button type="button" class="btn icon-btn" id="dlx-way-back" aria-label="${t('Попередній крок шляху')}">‹</button>
        <button type="button" class="btn" id="dlx-way" aria-pressed="false">${t('Показати шлях')}</button>
        <button type="button" class="btn icon-btn" id="dlx-way-next" aria-label="${t('Наступний крок шляху')}">›</button>
      </div>
      <ul class="dlx-key">
        ${swatch(TORQUE_WAY.always, t('момент приходить завжди'))}
        ${swatch(TORQUE_WAY.sometimes, t('лише коли муфта тримає'))}
      </ul>
      <div class="dlx-caption" id="dlx-caption" aria-live="polite" hidden>
        <strong id="dlx-caption-title"></strong>
        <p id="dlx-caption-text"></p>
      </div>
    </section>`;

const carSelect = (side: 'a' | 'b', label: string): string => `<div class="dl-ctl">
      <label class="dl-ctl-head" for="dlx-car-${side}"><span>${label}</span></label>
      <select id="dlx-car-${side}">${PAIR_CARS.map((id) => `<option value="${id}">${esc(carBodyById(id)!.name)}</option>`).join('')}</select>
    </div>`;

export const panelHtml = (): string => `<div class="panel-scroll" id="dlx-setup" data-panel-tab="settings" tabindex="0">
    ${carSelect('a', t('Авто ліворуч'))}
    ${carSelect('b', t('Авто праворуч'))}
    <p class="dl-note">${t('Поруч можна поставити будь-які два авто розділу, електричне теж.')}</p>
  </div>
  <div class="panel-scroll" id="dlx-about" data-panel-tab="about" tabindex="0"></div>`;

const ROWS = [
  ['front', () => t('Тяга передньої осі')],
  ['prop', () => t('Вал уздовж авто')],
  ['losses', () => t('Втрати в приводі')],
  ['speed', () => t('Швидкість')],
] as const;

export const resultsHtml = (): string => `<div class="panel-scroll dlx-results" id="dlx-results" tabindex="0">
    <h3>${t('Зараз')}</h3>
    <table class="dl-table dlx-table">
      <thead><tr><th scope="col" id="dlx-name-a"></th><th scope="col" id="dlx-name-b"></th></tr></thead>
      <tbody>${ROWS.map(([key, label]) => `<tr><th scope="row" colspan="2">${label()}</th></tr><tr class="dlx-values"><td id="dlx-${key}-a"></td><td id="dlx-${key}-b"></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note">${t('Частка тяги, яка через піввісі доходить до передніх коліс. Втрати — між входом коробки й колесами.')}</p>
    <h3>${t('Що намальовано')}</h3>
    <ul class="dlx-key">
      ${swatch(DRIVE_OVERLAY.sum, t('лінія через обидві передні осі'))}
      ${swatch(PAIR_ENGINE, t('двигун і скільки він виступає за передню вісь'))}
      ${swatch(DRIVE_OVERLAY.across, t('довжина піввісей'))}
      ${swatch(PAIR_LOAD.axle, t('частка ваги на осі в спокої'))}
      ${swatch(POWER, t('вал передає момент: що більший, то яскравіше'))}
    </ul>
  </div>`;
