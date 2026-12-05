// What the engine pages put into the shell's slots. The page's name, its neighbours, its variants and its modes are the
// shell's TitleBlock (title.ts says what goes in it); the switches of the tool row, the status cards and the right
// panel's tab 'Setup' are the section's.

import { t } from '../../i18n/t.ts';
import { legendHtml } from '../firing-diagram.ts';
import { ignitionHtml } from '../widgets/ignition.ts';
import { pedalHtml } from '../widgets/pedal.ts';
import type { LayerKey } from './keys.ts';

export const SLOW_RPM_DEFAULT = 40;

export const SVG_SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6c1.5 1.6 1.5 4.4 0 6M14.2 3.8c2.8 3 2.8 7.4 0 10.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
export const SVG_SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor"/><path d="M12 6.5l4 5M16 6.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

export const badgeHtml = (): string => '<div class="badge" id="badge" aria-hidden="true"></div>';

/** The revs of the slow mode, beside the speeds (ctx.tools.addSpeed). */
export const slowToolHtml = (): string => `<label class="tool tool-slow" id="slow-tool" hidden>
      <span class="tool-label">${t('Оберти: {value} об/хв', { value: `<span id="slow-value">${SLOW_RPM_DEFAULT}</span>` })}</span>
      <input type="range" id="slow-rpm" min="10" max="300" step="5" value="${SLOW_RPM_DEFAULT}" />
    </label>`;

export const toolsHtml = (): string => `<div class="tool tool-systems" id="systems-tool"></div>
    <label class="check tool-shake">
      <input type="checkbox" id="shake" />
      ${t('Перебільшити вібрації')}
    </label>
  `;

/** The systems' readout, inside its status card (ctx.status.card('systems')). */
export const systemsReadoutHtml = (): string => '<div class="systems-readout" id="systems-readout"></div>';

/** The layers' switches in the tab 'Setup', in the order of their keys 4 to 7. */
const SETTINGS_LAYERS: ReadonlyArray<{ id: LayerKey; label: () => string; key: string }> = [
  { id: 'oil', label: () => t('Олива'), key: '4' },
  { id: 'coolant', label: () => t('Охолодження'), key: '5' },
  { id: 'fuel', label: () => t('Паливо'), key: '6' },
  { id: 'air', label: () => t('Повітря'), key: '7' },
];

/**
 * The right panel: the article under 'About the engine', the switches the page already has under 'Setup' (the dyno, the
 * layers, the forces and the vibrations, the way to the designer), and the designer's and the oil page's own bodies.
 */
export const panelHtml = (): string => `<div class="panel-scroll" id="article" data-panel-tab="about" tabindex="0"></div>
    <div class="panel-scroll engine-settings" id="engine-settings" data-panel-tab="settings" tabindex="0" hidden>
      <section class="settings-group">
        <h3>${t('Режим')}</h3>
        <div class="settings-dyno" id="settings-dyno"></div>
      </section>
      <section class="settings-group">
        <h3>${t('Шари систем у рентгені')}</h3>
        ${SETTINGS_LAYERS.map((l) => `<label class="check"><input type="checkbox" data-settings-layer="${l.id}" /> ${l.label()} <kbd>${l.key}</kbd></label>`).join('\n        ')}
      </section>
      <section class="settings-group">
        <h3>${t('Сили й вібрації')}</h3>
        <label class="check"><input type="checkbox" id="settings-forces" /> ${t('Сили інерції')}</label>
        <label class="check"><input type="checkbox" id="settings-shake" /> ${t('Перебільшити вібрації')}</label>
      </section>
      <a class="btn link" id="settings-designer" href="#/designer">${t('✎ Змінити в конструкторі')}</a>
    </div>
    <div class="panel-scroll" id="designer-host" tabindex="0" hidden></div>
    <div class="panel-scroll" id="sump-host" tabindex="0" hidden></div>
  `;

export const resultsHtml = (): string => `<div class="panel-scroll" id="results-host" tabindex="0"></div>
  `;

export const dashHtml = (): string => `
    <section class="control-col">
      ${ignitionHtml()}
      <div class="health" id="health" role="meter" aria-label="${t('Стан двигуна')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" hidden>
        <span>${t('Стан')}</span><i><u id="health-bar"></u></i><b id="health-value">100%</b>
      </div>
      <div class="volume-row">
        <button class="btn icon-btn" id="mute" type="button" aria-label="${t('Вимкнути звук')}" aria-pressed="false">${SVG_SOUND_ON}</button>
        <input type="range" id="volume" min="0" max="1" step="0.01" value="0.8" aria-label="${t('Гучність')}" />
      </div>
      <div class="listen-select" role="group" aria-label="${t('Звідки слухати')}" id="listen">
        <button type="button" data-v="exhaust" aria-pressed="true">${t('Біля вихлопу')}</button>
        <button type="button" data-v="bay" aria-pressed="false">${t('Під капотом')}</button>
        <button type="button" data-v="cabin" aria-pressed="false">${t('У салоні')}</button>
      </div>
    </section>
    <section class="tacho-wrap" id="tacho-wrap"></section>
    <section class="pedal-col">${pedalHtml()}</section>
    <section class="chart-col firing-col">
      <h4>${t('Цикл у порядку спалахів')} <span id="firing-text"></span></h4>
      <div class="chart-body" id="firing-body"></div>
      <div class="legend">${legendHtml()}</div>
    </section>
    <section class="chart-col spectrum-col">
      <h4>${t('Спектр звуку')} <span id="spectrum-text"></span></h4>
      <div class="chart-body" id="spectrum-body"></div>
    </section>
  `;

export const afterDashHtml = (): string => `<footer class="sump-dash" id="sump-dash" hidden></footer>
  <div class="sump-summary" id="sump-summary" hidden></div>

  `;

