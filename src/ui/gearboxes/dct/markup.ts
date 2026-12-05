// What the dual-clutch page puts into the shell's slots. Ids carry the gbd- prefix, apart from the dash widgets'
// (#ignition) and the shared shift-quality lab card's (sq-…). Classes of the other gearbox pages (gbx-…, gba-…, gbc-…)
// are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { shiftLabHtml } from '../../gearbox/shift-quality-lab.ts';
import { ignitionHtml } from '../../widgets/ignition.ts';
import { SVG_SOUND_ON } from '../markup.ts';

/** The runs a visitor picks on the right panel, by the lab's case ids. */
export const SCENES = ['up-2-3', 'kick-ready', 'kick-cold'] as const;
export type Scene = (typeof SCENES)[number];

export const sceneLabel = (scene: Scene): string =>
  scene === 'up-2-3' ? t('Угору 2 → 3') : scene === 'kick-ready' ? t('Кікдаун 4 → 3, третя чекає') : t('Кікдаун 4 → 3, чекає п’ята');

export const titleHtml = (): string => `<div class="gbx-title" id="gbd-title-block">
    <h1 id="gbd-title"></h1>
    <p class="gbx-sub" id="gbd-sub"></p>
    <div id="gbd-nav"></div>
    <p class="gbx-mode"><span>${t('перемикання пораховано моделлю наперед, сторінка його програє')}</span></p>
    <div class="gbx-title-row">
      <button class="btn" id="gbd-chart-toggle" type="button" aria-controls="results-panel">${t('Графік')}</button>
      <button class="btn" id="gbd-demo-open" type="button">${t('Демонстрація')}<span class="gbx-long">: ${t('наступна передача вже крутиться')}</span></button>
      <button class="btn" id="gbd-lab-open" type="button">${t('Якість перемикання')}</button>
    </div>
  </div>`;

export const toolsHtml = (): string => `<label class="tool tool-explode" id="gbd-explode-tool">
      <span class="tool-label">${t('Розібрати')}</span>
      <input type="range" id="gbd-explode" min="0" max="1" step="0.01" value="0" />
    </label>
    <label class="check" id="gbd-glow-tool">
      <input type="checkbox" id="gbd-glow" checked />
      ${t('Шлях потужності')}
    </label>`;

export const statusHtml = (): string => `<section class="gbx-demo gbd-demo" id="gbd-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span id="gbd-demo-count"></span><button class="btn" id="gbd-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbd-demo-title"></h3>
    <p id="gbd-demo-text"></p>
    <footer>
      <button class="btn" id="gbd-demo-back" type="button">${t('Назад')}</button>
      <button class="btn" id="gbd-demo-again" type="button">${t('Ще раз')}</button>
      <button class="btn" id="gbd-demo-next" type="button">${t('Далі')}</button>
    </footer>
  </section>
  ${shiftLabHtml()}`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbd-article" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll gbd-results" id="gbd-results" tabindex="0">
    <div class="gbc-modes gbd-scenes" role="group" aria-label="${t('Що показати')}" id="gbd-scenes">
      ${SCENES.map((s) => `<button type="button" data-scene="${s}" aria-pressed="false">${sceneLabel(s)}</button>`).join('')}
    </div>
    <p class="note small" id="gbd-scene-note"></p>
    <div class="gbd-chart gba-lab-chart sq-chart" id="gbd-chart"></div>
    <p class="gbd-legend"><i class="k1"></i>K1 <i class="k2"></i>K2 <i class="rpm"></i>${t('оберти двигуна')} <i class="sync"></i>${t('оберти старої й нової передачі')}</p>
    <dl class="gbc-figures">
      <div><dt>${t('Тривалість')}</dt><dd id="gbd-duration"></dd></div>
      <div><dt>${t('Найменший момент на виході')}</dt><dd id="gbd-min"></dd></div>
      <div><dt>${t('Тепло в зчепленнях')}</dt><dd id="gbd-heat"></dd></div>
    </dl>
    <p class="note small">${t('Авто в лабораторії — модель KAIST: 1600 кг, шина 0,312 м, без опору руху. Двигун — справжній, з каталогу.')}</p>
  </div>`;

export const dashHtml = (): string => `<section class="control-col gbx-control" id="gbd-control">
      ${ignitionHtml()}
      <div class="volume-row">
        <button class="btn icon-btn" id="gbd-mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SVG_SOUND_ON}</button>
        <input type="range" id="gbd-volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
    </section>
    <section class="tacho-wrap gbx-tacho" id="gbd-tacho"></section>
    <section class="gbx-gears-col gbc-figures-col gbd-gears-col">
      <h4>${t('Передача')} <span id="gbd-gear"></span> <small id="gbd-waiting"></small></h4>
      <div class="gbd-clutches">
        <div class="gbd-clutch odd"><span>K1</span><i><b id="gbd-k1-bar"></b></i><em id="gbd-k1"></em></div>
        <div class="gbd-clutch even"><span>K2</span><i><b id="gbd-k2-bar"></b></i><em id="gbd-k2"></em></div>
      </div>
      <dl class="gbx-shafts">
        <div><dt>${t('Момент на виході')}</dt><dd id="gbd-out"></dd></div>
        <div><dt>${t('Швидкість')}</dt><dd id="gbd-speed"></dd></div>
      </dl>
      <p class="gbx-gear-note" id="gbd-note"></p>
    </section>`;
