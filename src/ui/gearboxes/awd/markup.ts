// What the four-wheel-drive page puts into the shell's slots. Ids carry the gbw- prefix; classes of the other gearbox
// pages (gbx-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';

export const titleHtml = (): string => `<div class="gbx-title" id="gbw-title-block">
    <h1 id="gbw-title"></h1>
    <p class="gbx-sub" id="gbw-sub"></p>
    <nav class="gba-cars" aria-label="${t('Автомобіль')}" id="gbw-cars"></nav>
    <div class="gbx-title-row">
      <button class="btn" id="gbw-figures-toggle" type="button" aria-controls="results-panel">${t('Числа')}</button>
      <button class="btn" id="gbw-demo-ice" type="button" title="${t('Демонстрація')}">▶ ${t('Повний привід на льоду')}</button>
    </div>
  </div>`;

export const toolsHtml = (): string => `<label class="tool tool-explode" id="gbw-explode-tool">
      <span class="tool-label">${t('Розібрати')}</span>
      <input type="range" id="gbw-explode" min="0" max="1" step="0.01" value="0" />
    </label>`;

export const statusHtml = (): string => `<section class="gbx-demo gba-demo" id="gbw-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span id="gbw-demo-count"></span><button class="btn" id="gbw-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbw-demo-title"></h3>
    <p id="gbw-demo-text"></p>
    <p class="gbx-demo-result" id="gbw-demo-result" hidden></p>
    <footer>
      <button class="btn" id="gbw-demo-again" type="button">${t('Ще раз')}</button>
      <button class="btn" id="gbw-demo-prev" type="button">${t('Назад')}</button>
      <button class="btn" id="gbw-demo-next" type="button">${t('Далі')}</button>
    </footer>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbw-article" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll gba-figures" id="gbw-figures" tabindex="0">
    <p class="gba-state" id="gbw-state"></p>
    <dl class="gba-table">
      <div><dt>${t('Автомобіль')}</dt><dd id="gbw-fig-car"></dd></div>
      <div><dt>${t('Вал до передньої осі')}</dt><dd id="gbw-fig-front"></dd></div>
      <div><dt>${t('Вал до задньої осі')}</dt><dd id="gbw-fig-rear"></dd></div>
      <div><dt>${t('Міжосьовий')}</dt><dd id="gbw-fig-centre"></dd></div>
      <div id="gbw-fig-range-row"><dt>${t('Роздавальна коробка')}</dt><dd id="gbw-fig-range"></dd></div>
    </dl>
    <h3>${t('Колеса')}</h3>
    <dl class="gba-table" id="gbw-wheels"></dl>
    <h3>${t('Межовий ухил з передньою віссю на льоду')}</h3>
    <dl class="gba-table" id="gbw-limits"></dl>
    <p class="note" id="gbw-limit-note"></p>
    <div id="gbw-range-block">
      <h3>${t('Сила на колесах на першій, повний газ')}</h3>
      <dl class="gba-table" id="gbw-range-forces"></dl>
    </div>
  </div>`;

const wheelButton = (slot: number, label: string): string =>
  `<button type="button" class="gba-wheel" data-slot="${slot}" aria-label="${label}"><span class="gba-wheel-name">${label}</span><span class="gba-wheel-ground" id="gbw-wheel-${slot}"></span></button>`;

export const dashHtml = (): string => `<section class="gba-col gba-col-centre" id="gbw-dash-centre">
      <h4>${t('Міжосьовий')}</h4>
      <div class="gba-choices" role="group" aria-label="${t('Міжосьовий')}" id="gbw-mode"></div>
      <div id="gbw-range-col">
        <h4>${t('Роздавальна коробка')}</h4>
        <div class="gba-choices" role="group" aria-label="${t('Роздавальна коробка')}" id="gbw-range">
          <button type="button" data-value="high" aria-pressed="true">${t('Пряма')}</button>
          <button type="button" data-value="low" aria-pressed="false">${t('Знижена')}</button>
        </div>
      </div>
    </section>
    <section class="gba-col gba-col-wheels" id="gbw-dash-wheels">
      <h4>${t('Під колесами')} <span class="gba-hint">${t('(натисніть колесо)')}</span></h4>
      <div class="gba-wheels">
        ${wheelButton(0, t('Переднє ліве'))}${wheelButton(1, t('Переднє праве'))}
        ${wheelButton(2, t('Заднє ліве'))}${wheelButton(3, t('Заднє праве'))}
      </div>
      <div class="gba-choices gba-presets" role="group" aria-label="${t('Готові варіанти')}" id="gbw-presets">
        <button type="button" data-value="dry">${t('Сухо')}</button>
        <button type="button" data-value="front-ice">${t('Перед на льоду')}</button>
        <button type="button" data-value="diagonal">${t('Діагональ')}</button>
      </div>
    </section>
    <section class="gba-col gba-col-road" id="gbw-dash-road">
      <h4>${t('Дорога')}</h4>
      <label class="gba-range-input">
        <span>${t('Ухил: {pct} %', { pct: '<b id="gbw-grade-value">0</b>' })}</span>
        <input type="range" id="gbw-grade" min="0" max="40" step="0.5" value="0" />
      </label>
      <div class="gba-go-row">
        <button class="btn gba-go" id="gbw-go" type="button" aria-pressed="false">${t('Їхати')}</button>
        <button class="btn" id="gbw-restart" type="button">${t('Спочатку')}</button>
      </div>
    </section>`;
