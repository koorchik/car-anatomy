// What the CVT's page puts into the shell's slots. Ids carry the gbc- prefix, apart from the dash widgets' (#ignition),
// which every page's dash has and which the widgets look up inside their own column. Classes of the other gearbox
// pages (gbx-…, gba-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { ignitionHtml } from '../../widgets/ignition.ts';
import { SVG_SOUND_ON } from '../markup.ts';

export const titleHtml = (): string => `<div class="gbx-title" id="gbc-title-block">
    <h1 id="gbc-title"></h1>
    <p class="gbx-sub" id="gbc-sub"></p>
    <p class="gbx-mode"><b id="gbc-run-title">${t('Повний газ з місця')}</b> <span>${t('заїзд пораховано моделлю наперед, сторінка його програє')}</span></p>
    <div class="gbx-title-row">
      <button class="btn" id="gbc-chart-toggle" type="button" aria-controls="results-panel">${t('Графік')}</button>
      <button class="btn" id="gbc-demo-open" type="button">${t('Демонстрація')}<span class="gbx-long">: ${t('ремінь без ступенів')}</span></button>
    </div>
  </div>`;

export const toolsHtml = (): string => `<label class="tool tool-explode" id="gbc-explode-tool">
      <span class="tool-label">${t('Розібрати')}</span>
      <input type="range" id="gbc-explode" min="0" max="1" step="0.01" value="0" />
    </label>
    <label class="check" id="gbc-glow-tool">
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

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbc-article" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll gbc-results" id="gbc-results" tabindex="0">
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

export const dashHtml = (): string => `<section class="control-col gbx-control" id="gbc-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="gbc-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SVG_SOUND_ON}</button>
        <input type="range" id="gbc-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap gbx-tacho" id="gbc-tacho"></section>
    <section class="gbx-gears-col gbc-figures-col">
      <h4>${t('Число')} <span id="gbc-ratio"></span></h4>
      <dl class="gbx-shafts">
        <div><dt>${t('Швидкість')}</dt><dd id="gbc-speed"></dd></div>
        <div><dt>${t('Час')}</dt><dd id="gbc-time"></dd></div>
      </dl>
      <p class="gbx-gear-note" id="gbc-note"></p>
    </section>`;
