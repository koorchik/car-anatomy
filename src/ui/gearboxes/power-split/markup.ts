// What the power-split page puts into the shell's slots. Ids carry the gbp- prefix, apart from the dash widgets'
// (#ignition, #pedal), which every page's dash has and which the widgets look up inside their own column. Classes of
// the manual pages (gbx-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { POWER_SPLIT_COLORS } from '../../../scene/gearbox/power-split-colors.ts';
import { pedalHtml } from '../../widgets/pedal.ts';
import { engineColumnHtml } from '../engine-column.ts';

/** The table's speed slider reaches the car's limited top speed, km/h. */
export const TABLE_MAX_KMH = 180;

// The page's switch in the shared tool row (ctx.tools.add), after the shell's 'Take apart'.
export const toolsHtml = (): string => `<label class="check" id="gbp-glow-tool">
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

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbp-article" data-panel-tab="about" tabindex="0"></div>`;

const swatch = (color: string): string => `<i class="gbp-swatch" style="background:${color}"></i>`;

// 'Performance': what the mode shown does, then the nomogram and the motors' figures.
export const resultsHtml = (): string => `<p class="gbx-mode-note" id="gbp-mode-note"></p>
  <div class="panel-scroll gbp-levers" id="gbp-levers" tabindex="0">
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

export const dashHtml = (): string => `${engineColumnHtml('gbp-action')}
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
