// What the CVT's page puts into the shell's slots. Ids carry the gbc- prefix, apart from the dash widgets' (#ignition),
// which every page's dash has and which the widgets look up inside their own column. Classes of the other gearbox
// pages (gbx-…, gba-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { engineColumnHtml } from '../engine-column.ts';

// The page's switch in the shared tool row (ctx.tools.add), after the shell's 'Take apart'.
export const toolsHtml = (): string => `<label class="check" id="gbc-glow-tool">
      <input type="checkbox" id="gbc-glow" checked />
      ${t('Шлях потужності')}
    </label>`;

export const statusHtml = (): string => `<section class="gbx-demo gbc-demo" id="gbc-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span>${t('Ремінь без ступенів')}</span><button class="btn" id="gbc-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbc-demo-title"></h3>
    <p id="gbc-demo-text"></p>
    <footer>
      <button class="btn" id="gbc-demo-again" type="button">${t('Ще раз')}</button>
    </footer>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbc-article" data-panel-tab="about" tabindex="0"></div>`;

// 'Performance': which run plays, the variator's mode, the chart of the run and the variator's figures.
export const resultsHtml = (): string => `<p class="gbx-mode-note"><b id="gbc-run-title">${t('Повний газ з місця')}</b> <span>${t('заїзд пораховано моделлю наперед, сторінка його програє')}</span></p>
  <div class="panel-scroll gbc-results" id="gbc-results" tabindex="0">
    <div class="gbc-modes" role="group" aria-label="${t('Режим варіатора')}" id="gbc-modes">
      <button type="button" data-mode="eco" aria-pressed="false">${t('Економ')}</button>
      <button type="button" data-mode="sport" aria-pressed="true">${t('Спорт')}</button>
      <button type="button" data-mode="steps" aria-pressed="false">${t('7 ступенів')}</button>
    </div>
    <p class="note small" id="gbc-mode-note"></p>
    <div class="gbc-chart" id="gbc-chart"></div>
    <p class="gbc-legend"><i class="rpm"></i>${t('оберти двигуна')} <i class="target"></i>${t('ціль')} <i class="speed"></i>${t('швидкість')}</p>
    <dl class="gbc-figures">
      <div><dt>${t('Шківи, радіуси ланцюга')}</dt><dd id="gbc-radii"></dd></div>
      <div><dt>${t('Хід рухомих щік')}</dt><dd id="gbc-shifts"></dd></div>
      <div><dt>${t('Довжина ланцюга')}</dt><dd id="gbc-length"></dd></div>
      <div><dt>${t('Ковзання гідротрансформатора')}</dt><dd id="gbc-slip"></dd></div>
      <div><dt>${t('Ланцюг несе / тримає')}</dt><dd id="gbc-belt"></dd></div>
    </dl>
    <button class="btn" id="gbc-again" type="button">${t('Ще раз')}</button>
  </div>`;

export const dashHtml = (): string => `${engineColumnHtml('gbc-action')}
    <section class="tacho-wrap gbx-tacho" id="gbc-tacho"></section>
    <section class="gbx-gears-col gbc-figures-col">
      <h4>${t('Число')} <span id="gbc-ratio"></span></h4>
      <dl class="gbx-shafts">
        <div><dt>${t('Швидкість')}</dt><dd id="gbc-speed"></dd></div>
        <div><dt>${t('Час')}</dt><dd id="gbc-time"></dd></div>
      </dl>
      <p class="gbx-gear-note" id="gbc-note"></p>
    </section>`;
