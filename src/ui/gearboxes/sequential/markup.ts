// What the sequential page puts into the shell's slots. Ids carry the gbq- prefix, apart from the dash widgets'
// (#ignition, #pedal), which every page's dash has and which the widgets look up inside their own column. Classes of
// the other gearbox pages (gbx-…, gbc-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { ignitionHtml } from '../../widgets/ignition.ts';
import { pedalHtml } from '../../widgets/pedal.ts';
import { SVG_SOUND_ON } from '../markup.ts';

export const titleHtml = (): string => `<div class="gbx-title" id="gbq-title-block">
    <h1 id="gbq-title"></h1>
    <p class="gbx-sub" id="gbq-sub"></p>
    <p class="gbx-mode"><b>${t('Мотоцикл на дорозі')}</b> <span>${t('E — передача вгору, Q — вниз, пробіл — газ')}</span></p>
    <div class="gbx-title-row">
      <button class="btn" id="gbq-chart-toggle" type="button" aria-controls="results-panel">${t('Графік')}</button>
      <button class="btn" id="gbq-demo-open" type="button">${t('Демонстрація')}<span class="gbx-long">: ${t('кулачки й барабан')}</span></button>
    </div>
  </div>`;

export const toolsHtml = (): string => `<label class="tool tool-explode" id="gbq-explode-tool">
      <span class="tool-label">${t('Розібрати')}</span>
      <input type="range" id="gbq-explode" min="0" max="1" step="0.01" value="0" />
    </label>
    <label class="check" id="gbq-glow-tool">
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

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbq-article" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll gbc-results gbq-results" id="gbq-results" tabindex="0">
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

export const dashHtml = (): string => `<section class="control-col gbx-control" id="gbq-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="gbq-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SVG_SOUND_ON}</button>
        <input type="range" id="gbq-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap gbx-tacho" id="gbq-tacho"></section>
    <section class="pedal-col gbx-pedal" id="gbq-pedal-col">${pedalHtml()}</section>
    <section class="gbx-gears-col gbq-col">
      <div class="gbq-lever">
        <button class="btn gbq-tap" id="gbq-down" type="button" aria-label="${t('Передача вниз')}">Q ▼</button>
        <b class="gbq-gear" id="gbq-gear" aria-live="polite">N</b>
        <button class="btn gbq-tap" id="gbq-up" type="button" aria-label="${t('Передача вгору')}">E ▲</button>
      </div>
      <p class="gbq-kmh"><b id="gbq-kmh">0</b> <span>${t('км/год')}</span> <span class="gbq-cut" id="gbq-cut" hidden>${t('відсічка запалювання')}</span><span class="gbq-cut gbq-refused" id="gbq-refused" role="status" hidden></span></p>
      <button class="btn gbq-neutral" id="gbq-neutral" type="button">${t('Нейтраль')} <small>N</small></button>
    </section>`;
