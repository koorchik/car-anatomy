// What the sequential page puts into the shell's slots. Ids carry the gbq- prefix, apart from the dash widgets'
// (#ignition, #pedal), which every page's dash has and which the widgets look up inside their own column. Classes of
// the other gearbox pages (gbx-…, gbc-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { gearSelectorHtml } from '../../widgets/gear-selector.ts';
import { pedalHtml } from '../../widgets/pedal.ts';
import { engineColumnHtml } from '../engine-column.ts';

// The page's switch in the shared tool row (ctx.tools.add), after the shell's 'Take apart'.
export const toolsHtml = (): string => `<label class="check" id="gbq-glow-tool">
      <input type="checkbox" id="gbq-glow" checked />
      ${t('Шлях потужності')}
    </label>`;

export const statusHtml = (): string => `<section class="gbx-demo gbq-demo" id="gbq-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span>${t('Кулачки й барабан')}</span><button class="btn" id="gbq-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbq-demo-title"></h3>
    <p id="gbq-demo-text"></p>
    <footer>
      <button class="btn" id="gbq-demo-again" type="button">${t('Ще раз')}</button> <span class="gbq-chip" id="gbq-demo-speed"></span>
    </footer>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbq-article" data-panel-tab="about" tabindex="0"></div>`;

// 'Performance': what the page shows, the run with the cuts, its chart and the drum's figures.
export const resultsHtml = (): string => `<p class="gbx-mode-note"><b>${t('Мотоцикл на дорозі')}</b> <span>${t('E — передача вгору, Q — вниз, пробіл — газ')}</span></p>
  <div class="panel-scroll gbc-results gbq-results" id="gbq-results" tabindex="0">
    <div class="gbq-actions">
      <button class="btn" id="gbq-run" type="button">${t('Розгін з відсічками')}</button>
      <button class="btn" id="gbq-reset" type="button">${t('Зупинити мотоцикл')}</button>
    </div>
    <p class="note small" id="gbq-run-note">${t('Повний газ із місця, перемикання вгору на {rpm} об/хв без зчеплення: відсічка запалювання на кожному.', { rpm: '<span id="gbq-shift-rpm"></span>' })}</p>
    <div class="gbc-chart gbq-chart" id="gbq-chart"></div>
    <p class="gbc-legend"><i class="rpm"></i>${t('оберти двигуна')} <i class="speed"></i>${t('швидкість')} <i class="cut"></i>${t('відсічка запалювання')}</p>
    <dl class="gbc-figures">
      <div><dt>${t('Барабан')}</dt><dd id="gbq-drum"></dd></div>
      <div><dt>${t('Зчеплення')}</dt><dd id="gbq-clutch"></dd></div>
      <div><dt>${t('Останній стук кулачків')}</dt><dd id="gbq-knock"></dd></div>
      <div><dt>${t('Останнє перемикання вгору')}</dt><dd id="gbq-shift"></dd></div>
    </dl>
  </div>`;

// The dash: the shared action column, the tachometer, the gas, the shared lever Q ▼ / E ▲ with the gear between, then
// the speed, the cut and neutral.
export const dashHtml = (): string => `${engineColumnHtml('gbq-action')}
    <section class="tacho-wrap gbx-tacho" id="gbq-tacho"></section>
    <section class="pedal-col gbx-pedal" id="gbq-pedal-col">${pedalHtml()}</section>
    ${gearSelectorHtml({ variant: 'sequential', current: 'N' }, 'gbq-lever')}
    <section class="gbx-gears-col gbq-col">
      <p class="gbq-kmh"><b id="gbq-kmh">0</b> <span>${t('км/год')}</span> <span class="gbq-cut" id="gbq-cut" hidden>${t('відсічка запалювання')}</span><span class="gbq-cut gbq-refused" id="gbq-refused" role="status" hidden></span></p>
      <button class="btn gbq-neutral" id="gbq-neutral" type="button">${t('Нейтраль')} <small>N</small></button>
    </section>`;
