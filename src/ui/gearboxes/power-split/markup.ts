// What the power-split page puts into the shell's slots. Ids carry the gbp- prefix, apart from the dash widgets'
// (#ignition, #pedal), which every page's dash has and which the widgets look up inside their own column. Classes of
// the manual pages (gbx-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { POWER_SPLIT_COLORS } from '../../../scene/gearbox/power-split-colors.ts';
import { ignitionHtml } from '../../widgets/ignition.ts';
import { pedalHtml } from '../../widgets/pedal.ts';
import { SVG_SOUND_ON } from '../markup.ts';

/** The table's speed slider reaches the car's limited top speed, km/h. */
export const TABLE_MAX_KMH = 180;

export const titleHtml = (): string => `<div class="gbx-title" id="gbp-title-block">
    <h1 id="gbp-title"></h1>
    <p class="gbx-sub" id="gbp-sub"></p>
    <div class="gbx-mode-row">
      <div class="segmented gbx-modes" role="group" aria-label="${t('Режим')}" id="gbp-modes">
        <button type="button" data-mode="table" aria-pressed="true">${t('На столі')}</button>
        <button type="button" data-mode="drive" aria-pressed="false">${t('В авто')}</button>
      </div>
      <p class="gbx-mode" id="gbp-mode-text"></p>
    </div>
    <div class="gbx-title-row">
      <button class="btn" id="gbp-levers-toggle" type="button" aria-controls="results-panel">${t('Номограма')}</button>
      <button class="btn" id="gbp-demo-open" type="button">${t('Демонстрація')}<span class="gbx-long">: ${t('двигун, який не залежить від швидкості')}</span></button>
    </div>
  </div>`;

export const toolsHtml = (): string => `<label class="tool tool-explode" id="gbp-explode-tool">
      <span class="tool-label">${t('Розібрати')}</span>
      <input type="range" id="gbp-explode" min="0" max="1" step="0.01" value="0" />
    </label>
    <label class="check" id="gbp-glow-tool">
      <input type="checkbox" id="gbp-glow" checked />
      ${t('Шлях потужності')}
    </label>`;

export const statusHtml = (): string => `<section class="gbx-demo" id="gbp-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span id="gbp-demo-count"></span><button class="btn" id="gbp-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbp-demo-title"></h3>
    <p id="gbp-demo-text"></p>
    <p class="gbx-demo-result" id="gbp-demo-result" hidden></p>
    <footer>
      <button class="btn" id="gbp-demo-again" type="button">${t('Ще раз')}</button>
      <button class="btn" id="gbp-demo-prev" type="button">${t('Назад')}</button>
      <button class="btn" id="gbp-demo-next" type="button">${t('Далі')}</button>
    </footer>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbp-article" tabindex="0"></div>`;

const swatch = (color: string): string => `<i class="gbp-swatch" style="background:${color}"></i>`;

export const resultsHtml = (): string => `<div class="panel-scroll gbp-levers" id="gbp-levers" tabindex="0">
    <p class="gbp-state" id="gbp-state"></p>
    <div class="gbp-nomogram" id="gbp-nomogram"></div>
    <p class="note small">${t('Номограма: три осі ряду розподілу (MG1 на сонячній, двигун на водилі, коронна до коліс) на відстанях, пропорційних зубцям 30 і 78, і праворуч редукторний ряд MG2, водило якого стоїть на картері, тож MG2 крутиться в інший бік, ніж коронна. Висота точки — оберти, тож точки кожного ряду завжди на одній прямій. Порожня точка лежить за межами шкали, риски на осі MG1 — межа його обертів. Стрілки — моменти моторів і двигуна: угору — у бік додатних обертів. Стрілка від нуля в бік точки означає, що деталь розганяє інших (мотор), до нуля — що її гальмують (генератор).')}</p>
    <dl class="gbp-figures" id="gbp-figures">
      <div><dt>${swatch(POWER_SPLIT_COLORS.mg1)}MG1</dt><dd id="gbp-fig-mg1"></dd></div>
      <div><dt>${swatch(POWER_SPLIT_COLORS.engine)}${t('Двигун')}</dt><dd id="gbp-fig-engine"></dd></div>
      <div><dt>${swatch(POWER_SPLIT_COLORS.ring)}${t('Коронна')}</dt><dd id="gbp-fig-ring"></dd></div>
      <div><dt>${swatch(POWER_SPLIT_COLORS.mg2)}MG2</dt><dd id="gbp-fig-mg2"></dd></div>
      <div id="gbp-fig-battery-row" hidden><dt>${t('Батарея')}</dt><dd id="gbp-fig-battery"></dd></div>
    </dl>
    <p class="note" id="gbp-still"></p>
  </div>`;

export const dashHtml = (): string => `<section class="control-col gbx-control" id="gbp-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="gbp-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SVG_SOUND_ON}</button>
        <input type="range" id="gbp-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap gbx-tacho" id="gbp-tacho"></section>
    <section class="pedal-col gbx-pedal gbp-pedals" id="gbp-pedal-col">${pedalHtml()}
      <div class="pedal gbx-brake" id="gbp-brake" role="slider" tabindex="0" aria-label="${t('Педаль гальма')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden>
        <div class="pedal-fill" id="gbp-brake-fill"></div>
        <div class="pedal-text">${t('Гальма')}<small>B</small></div>
      </div>
    </section>
    <section class="gbx-gears-col gbp-col">
      <label class="gbp-speed" id="gbp-speed-tool">
        <span>${t('Швидкість авто: {kmh} км/год', { kmh: '<b id="gbp-speed-value">0</b>' })}</span>
        <input type="range" id="gbp-speed" min="0" max="${TABLE_MAX_KMH}" step="1" value="30" />
      </label>
      <p class="gbp-kmh" id="gbp-kmh-row" hidden><b id="gbp-kmh">0</b> <span>${t('км/год')}</span> <span class="gbp-mode-chip" id="gbp-mode"></span></p>
      <dl class="gbx-shafts">
        <div><dt>MG1</dt><dd id="gbp-mg1"></dd></div>
        <div><dt>MG2</dt><dd id="gbp-mg2"></dd></div>
        <div id="gbp-battery-row" hidden><dt>${t('Батарея')}</dt><dd id="gbp-battery"></dd></div>
      </dl>
      <p class="gbx-gear-note" id="gbp-note"></p>
    </section>`;
