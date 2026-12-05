// What the differential page puts into the shell's slots. Ids carry the gbf- prefix; classes of the other gearbox pages
// (gbx-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';

export const titleHtml = (): string => `<div class="gbx-title" id="gbf-title-block">
    <h1 id="gbf-title"></h1>
    <p class="gbx-sub" id="gbf-sub"></p>
    <div class="gbx-mode-row">
      <div class="segmented gbx-modes" role="group" aria-label="${t('Що показати')}" id="gbf-scenes">
        <button type="button" data-scene="axle" aria-pressed="true">${t('Міст')}</button>
        <button type="button" data-scene="bench" aria-pressed="false">${t('Кардан на стенді')}</button>
      </div>
      <p class="gbx-mode" id="gbf-scene-text"></p>
    </div>
    <div class="gbx-title-row">
      <button class="btn" id="gbf-figures-toggle" type="button" aria-controls="results-panel">${t('Числа')}</button>
      <button class="btn" id="gbf-demo-diff" type="button" title="${t('Демонстрація')}">▶ ${t('Диференціал у повороті')}</button>
      <button class="btn" id="gbf-demo-cardan" type="button" title="${t('Демонстрація')}">▶ ${t('Кардан і ШРУС')}</button>
    </div>
  </div>`;

export const toolsHtml = (): string => `<label class="tool tool-explode" id="gbf-explode-tool">
      <span class="tool-label">${t('Розібрати')}</span>
      <input type="range" id="gbf-explode" min="0" max="1" step="0.01" value="0" />
    </label>`;

export const statusHtml = (): string => `<section class="gbx-demo gbd-demo" id="gbf-demo" role="region" aria-live="polite" aria-label="${t('Демонстрація')}" hidden>
    <header><span id="gbf-demo-count"></span><button class="btn" id="gbf-demo-close" type="button">${t('Закрити')}</button></header>
    <h3 id="gbf-demo-title"></h3>
    <p id="gbf-demo-text"></p>
    <p class="gbx-demo-result" id="gbf-demo-result" hidden></p>
    <footer>
      <button class="btn" id="gbf-demo-again" type="button">${t('Ще раз')}</button>
      <button class="btn" id="gbf-demo-prev" type="button">${t('Назад')}</button>
      <button class="btn" id="gbf-demo-next" type="button">${t('Далі')}</button>
    </footer>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gbf-article" tabindex="0"></div>`;

const choices = (id: string, label: string, items: Array<[string, string]>): string => `<div class="gbd-choices" role="group" aria-label="${label}" id="${id}">
      ${items.map(([value, text]) => `<button type="button" data-value="${value}" aria-pressed="false">${text}</button>`).join('')}
    </div>`;

export const resultsHtml = (): string => `<div class="panel-scroll gbd-figures" id="gbf-figures" tabindex="0">
    <div id="gbf-axle-figures">
      <p class="gbd-state" id="gbf-state"></p>
      <dl class="gbd-table">
        <div><dt>${t('Автомобіль')}</dt><dd id="gbf-fig-car"></dd></div>
        <div><dt>${t('Корпус диференціала')}</dt><dd id="gbf-fig-case"></dd></div>
        <div><dt>${t('Сателіти на осі')}</dt><dd id="gbf-fig-spider"></dd></div>
        <div><dt>${t('Ліве колесо')}</dt><dd id="gbf-fig-left"></dd></div>
        <div><dt>${t('Праве колесо')}</dt><dd id="gbf-fig-right"></dd></div>
        <div><dt>${t('Пристрій')}</dt><dd id="gbf-fig-device"></dd></div>
      </dl>
      <h3>${t('Межовий ухил з одним колесом на льоду')}</h3>
      <p class="note" id="gbf-limit-calc"></p>
      <dl class="gbd-table" id="gbf-limits"></dl>
    </div>
    <div id="gbf-bench-figures" hidden>
      <p class="gbd-state" id="gbf-bench-state"></p>
      <div class="gbd-chart" id="gbf-chart"></div>
      <p class="note" id="gbf-bench-note"></p>
      <h3>${t('Кардан M3 E30')}</h3>
      <p class="note" id="gbf-e30-prop"></p>
    </div>
  </div>`;

export const dashHtml = (): string => `<section class="gbd-col gbd-col-device" id="gbf-dash-device">
      <h4>${t('Пристрій у корпусі')}</h4>
      ${choices('gbf-device', t('Пристрій у корпусі'), [
        ['open', t('Вільний')],
        ['plate', t('Пакетний (заводський)')],
        ['helical', t('Гвинтовий')],
        ['locked', t('Заблокований')],
      ])}
    </section>
    <section class="gbd-col gbd-col-wheels" id="gbf-dash-wheels">
      <h4>${t('Ліве колесо')}</h4>
      ${choices('gbf-left', t('Ліве колесо'), [
        ['dry', t('Асфальт')],
        ['ice', t('Лід')],
        ['air', t('У повітрі')],
      ])}
      <h4>${t('Праве колесо')}</h4>
      ${choices('gbf-right', t('Праве колесо'), [
        ['dry', t('Асфальт')],
        ['ice', t('Лід')],
        ['air', t('У повітрі')],
      ])}
    </section>
    <section class="gbd-col gbd-col-road" id="gbf-dash-road">
      <h4>${t('Дорога')}</h4>
      ${choices('gbf-turn', t('Дорога'), [
        ['straight', t('Прямо')],
        ['turn', t('Поворот R 10 м')],
      ])}
      <label class="gbd-range">
        <span>${t('Ухил: {pct} %', { pct: '<b id="gbf-grade-value">0</b>' })}</span>
        <input type="range" id="gbf-grade" min="0" max="25" step="0.5" value="0" />
      </label>
      <div class="gbd-go-row">
        <button class="btn gbd-go" id="gbf-go" type="button" aria-pressed="false">${t('Їхати')}</button>
        <button class="btn" id="gbf-restart" type="button">${t('Спочатку')}</button>
      </div>
    </section>
    <section class="gbd-col gbd-col-bench" id="gbf-dash-joints" hidden>
      <h4>${t('Шарніри')}</h4>
      ${choices('gbf-joints', t('Шарніри'), [
        ['single', t('Один')],
        ['double', t('Два, вилки в одній площині')],
        ['double-90', t('Два, вилки під 90°')],
        ['cv', t('ШРУС')],
      ])}
    </section>
    <section class="gbd-col gbd-col-bench" id="gbf-dash-angle" hidden>
      <label class="gbd-range">
        <span>${t('Кут між валами β: {deg}°', { deg: '<b id="gbf-beta-value">30</b>' })}</span>
        <input type="range" id="gbf-beta" min="0" max="35" step="1" value="30" />
      </label>
      <label class="gbd-range">
        <span>${t('Вхідний вал: {rpm} об/хв', { rpm: '<b id="gbf-bench-rpm-value">20</b>' })}</span>
        <input type="range" id="gbf-bench-rpm" min="0" max="120" step="1" value="20" />
      </label>
      <p class="gbd-ratio" id="gbf-ratio"></p>
    </section>`;
