// What the gearbox pages put into the shell's slots. Ids carry the gbx- prefix, apart from the dash widgets'
// (#ignition, #pedal), which every page's dash has and which the widgets look up inside their own column.

import { t } from '../../i18n/t.ts';
import { ignitionHtml } from '../widgets/ignition.ts';
import { pedalHtml } from '../widgets/pedal.ts';
import { wheelRoadHtml } from './wheel-road.ts';

export const SLOW_RPM_DEFAULT = 60;

export const SVG_SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6c1.5 1.6 1.5 4.4 0 6M14.2 3.8c2.8 3 2.8 7.4 0 10.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
export const SVG_SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6.5l4 5M16 6.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

// The page's switches in the shared tool row (ctx.tools.add), after the shell's 'Take apart'.
export const toolsHtml = (): string => `<label class="check" id="gbx-engine-tool" hidden>
      <input type="checkbox" id="gbx-with-engine" />
      ${t('З двигуном')}
    </label>
    <label class="check" id="gbx-glow-tool">
      <input type="checkbox" id="gbx-glow" checked />
      ${t('Шлях потужності')}
    </label>`;

// The slow mode's revs, beside the speeds (ctx.tools.addSpeed).
export const slowToolHtml = (): string => `<label class="tool tool-slow" id="gbx-slow-tool" hidden>
      <span class="tool-label">${t('Оберти: {value} об/хв', { value: `<span id="gbx-slow-value">${SLOW_RPM_DEFAULT}</span>` })}</span>
      <input type="range" id="gbx-slow-rpm" min="10" max="300" step="5" value="${SLOW_RPM_DEFAULT}" />
    </label>`;

export const statusHtml = (): string => `${wheelRoadHtml()}
  <section class="gbx-demo" id="gbx-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span id="gbx-demo-count"></span><button class="btn" id="gbx-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbx-demo-title"></h3>
    <p id="gbx-demo-text"></p>
    <div class="gbx-demo-chart" id="gbx-demo-chart" hidden></div>
    <p class="gbx-demo-result" id="gbx-demo-result" hidden></p>
    <footer>
      <button class="btn" id="gbx-demo-again" type="button" hidden>${t('Ще раз')}</button>
      <button class="btn" id="gbx-demo-prev" type="button">${t('Назад')}</button>
      <button class="btn" id="gbx-demo-next" type="button">${t('Далі')}</button>
    </footer>
  </section>
  <section class="gbx-demo gbx-lab" id="gbx-lab" role="region" aria-live="polite" aria-label="${t('Лабораторія')}" hidden></section>`;

// The right panel: 'About the transmission' and 'Setup' as the shared frame's tabs (page-frame.ts), and the designer's
// parameters (#/gearboxes/designer) beside them; the designer hides the catalogue's two with data-gbx-off, which the
// frame's tabs, writing `hidden`, leave alone.
export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbx-article" data-panel-tab="about" tabindex="0"></div>
  <div class="panel-scroll gbx-setup" id="gbx-setup" data-panel-tab="settings" tabindex="0"></div>
  <div class="panel-scroll gbd-panel" id="gbx-designer-params" tabindex="0" hidden></div>`;

// The left panel, 'Performance': what the mode shown does, then the gears' road speeds and the revs after each shift on
// the table, the road and the charts in the car (drive-panel.ts fills it when the car mode loads), and the designer's
// results beside them.
export const resultsHtml = (): string => `<p class="gbx-mode-note" id="gbx-mode-note"></p>
  <div class="panel-scroll gbx-figures" id="gbx-figures" tabindex="0"></div>
  <div class="panel-scroll gbx-drive" id="gbx-drive" tabindex="0" hidden></div>
  <div class="panel-scroll gbd-panel" id="gbx-designer-results" tabindex="0" hidden></div>`;

export const dashHtml = (): string => `<section class="control-col gbx-control" id="gbx-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="gbx-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SVG_SOUND_ON}</button>
        <input type="range" id="gbx-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap gbx-tacho" id="gbx-tacho"></section>
    <section class="gbx-speedo" id="gbx-speedo" hidden>
      <p class="gbx-kmh"><b id="gbx-kmh">0</b> <span>${t('км/год')}</span></p>
      <p class="gbx-gear-now" aria-live="polite"><span>${t('Передача')}</span> <b id="gbx-gear-now">N</b></p>
    </section>
    <section class="pedal-col gbx-pedal" id="gbx-pedal-col">${pedalHtml()}
      <div class="pedal gbx-clutch" id="gbx-clutch" role="slider" tabindex="0" aria-label="${t('Педаль зчеплення')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden>
        <div class="pedal-fill" id="gbx-clutch-fill"></div>
        <div class="pedal-text">${t('Зчеплення')}<small id="gbx-clutch-key">C</small></div>
      </div>
      <div class="pedal gbx-brake" id="gbx-brake" role="slider" tabindex="0" aria-label="${t('Педаль гальма')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden>
        <div class="pedal-fill" id="gbx-brake-fill"></div>
        <div class="pedal-text">${t('Гальма')}<small>B</small></div>
      </div>
    </section>
    <section class="gbx-gears-col">
      <h4>${t('Передача')} <span id="gbx-gear-text"></span></h4>
      <div class="gbx-gears" role="group" aria-label="${t('Передача')}" id="gbx-gears"></div>
      <div class="gbx-gate" id="gbx-gate" hidden></div>
      <dl class="gbx-shafts" id="gbx-table-figures">
        <div><dt>${t('Первинний вал')}</dt><dd id="gbx-input-rpm"></dd></div>
        <div><dt>${t('Вторинний вал')}</dt><dd id="gbx-output-rpm"></dd></div>
        <div id="gbx-diff-row" hidden><dt>${t('Диференціал')}</dt><dd id="gbx-diff-rpm"></dd></div>
      </dl>
      <dl class="gbx-shafts" id="gbx-car-figures" hidden>
        <div><dt>${t('Швидкість')}</dt><dd id="gbx-car-speed"></dd></div>
        <div><dt>${t('Зчеплення')}</dt><dd id="gbx-car-clutch"></dd></div>
        <div><dt>${t('Диск')}</dt><dd id="gbx-car-disc"></dd></div>
      </dl>
      <p class="gbx-hint" id="gbx-hint" aria-live="polite" hidden></p>
      <p class="gbx-gear-note" id="gbx-gear-note"></p>
    </section>`;
