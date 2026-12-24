// What the page of the laps against the clock puts into the shell's slots: the left panel with the four wheels and what
// the run came to, the panel's 'Setup' and 'About', and the dash with the button, the speeds, the strip and the map.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_IDS } from '../../vehicle/vehicle.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { gaugesHtml } from './attack-gauges.ts';
import { LAPS, type AttackState } from './attack-state.ts';
import { stripHtml } from './attack-strip-view.ts';
import { AIR, PRESSURE, TEMPERATURE } from './state-code.ts';
import { paceText } from './attack-says.ts';

export type SliderKey = Extract<keyof AttackState, 'front' | 'rear' | 'air' | 'road' | 'laps'>;
export const SLIDERS: readonly SliderKey[] = ['front', 'rear', 'air', 'road', 'laps'];

const slider = (key: SliderKey, label: string, { min, max, step }: { min: number; max: number; step: number }): string => `<div class="ty-ctl">
      <label class="ty-ctl-head" for="tya-${key}"><span>${label}</span><output id="tya-${key}-value" for="tya-${key}"></output></label>
      <input type="range" id="tya-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="ty-note" id="tya-${key}-note"></p>
    </div>`;

export const settingsHtml = (): string => `<div class="panel-scroll tya-settings" id="tya-settings" data-panel-tab="settings" tabindex="0">
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="tya-tyre"><span>${t('Тип шин')}</span></label>
      <select id="tya-tyre">${TYRE_IDS.map((id) => `<option value="${id}">${TYRE_NAMES[id]}</option>`).join('')}</select>
      <p class="ty-note" id="tya-tyre-note"></p>
    </div>
    ${slider('front', t('Холодний тиск спереду'), PRESSURE)}
    ${slider('rear', t('Холодний тиск ззаду'), PRESSURE)}
    ${slider('air', t('Температура повітря'), AIR)}
    ${slider('road', t('Температура дороги'), TEMPERATURE)}
    ${slider('laps', t('Скільки кіл на час'), LAPS)}
    <div class="ty-ctl">
      <span class="ty-ctl-head"><span id="tya-pace-title">${t('Темп')}</span></span>
      <div class="segmented" id="tya-pace" role="group" aria-labelledby="tya-pace-title">${(['flat-out', 'warm'] as const).map((pace) => `<button type="button" data-v="${pace}" aria-pressed="false">${paceText(pace)}</button>`).join('')}</div>
      <p class="ty-note" id="tya-pace-note"></p>
    </div>
    <button type="button" class="btn" id="tya-reset">${t('Скинути')}</button>
  </div>
  <div class="panel-scroll" id="tya-about" data-panel-tab="about" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll" id="tya-results" tabindex="0">
    <h3>${t('Шини зараз')}</h3>
    <div id="tya-gauges">${gaugesHtml()}</div>
    <p class="ty-note" id="tya-window"></p>
    <h3>${t('Що вийшло')}</h3>
    <p id="tya-says"></p>
    <p class="ty-note" id="tya-wear"></p>
    <h3>${t('Те саме місце кола')}</h3>
    <ul class="tya-links">
      <li><a id="tya-car-link" href="#/car">${t('Авто цілком: крен, підвіска й олива')}</a></li>
      <li><a id="tya-oil-link" href="#/sump">${t('Олива на треку')}</a></li>
    </ul>
    <p class="ty-note" id="tya-links-note"></p>
  </div>`;

const speedsHtml = (): string => `<div class="tya-play">
      <div class="segmented" id="tya-speed" role="group" aria-label="${t('Швидкість програвання')}"><button type="button" data-v="1" aria-pressed="true">×1</button><button type="button" data-v="4" aria-pressed="false">×4</button></div>
      <button type="button" class="btn" id="tya-restart">${t('З початку')}</button>
    </div>`;

export const dashHtml = (volume: number): string => `${actionColumnHtml({ id: 'tya-action', label: t('Поїхали'), primaryId: 'tya-go', sound: true, volume, extra: speedsHtml() })}
    <section class="dash-col tya-wheels-col" id="tya-wheels-col"><h4>${t('Шини зараз')}</h4><div id="tya-gauges-small">${gaugesHtml()}</div></section>
    ${stripHtml()}
    <section class="dash-col tya-map-col" id="tya-map-col"><h4>${t('Коло')} <span id="tya-pace-now"></span></h4><div class="tya-map" id="tya-map"></div></section>`;
