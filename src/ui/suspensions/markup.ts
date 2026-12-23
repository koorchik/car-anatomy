// What the suspension page puts into the shell's slots (its name, cars, neighbours and scenes are the shell's
// TitleBlock, page-title.ts): the travel slider, the roll scene's tools and the switches under the stage; the bump scene's dash (its
// event, strip chart and numbers), the travel scene's (travel-scene.ts), the rough road's and the shaker's
// (road-scene.ts, shaker-scene.ts) and the roll scene's (roll-scene.ts); and the panel in two tabs: the scene's controls
// and the setup under 'Setup', the scenes' articles and the page's, which the section fills for the page shown, under
// 'About the suspension'.

import { t } from '../../i18n/t.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { BUMP_SPEED_KMH, OBSTACLE_IDS, WHEEL_IDS, type ObstacleId, type WheelId } from '../../suspension/bump.ts';
import { rideArticleHtml } from './ride-article.ts';
import { roadDashHtml, roadPanelHtml, rideWheelHtml } from './road-scene.ts';
import { shakerDashHtml, shakerPanelHtml } from './shaker-scene.ts';
import { springsDashHtml, springsPanelHtml } from './springs-scene.ts';
import { activeDashHtml, activePanelHtml } from './active-scene.ts';
import { springsArticleHtml } from './springs-article.ts';
import { setupPanelHtml } from './setup-panel.ts';
import { stripLegendHtml } from './strip-chart.ts';
import { thirdSpringHtml } from './third-spring-panel.ts';
import { travelControlsHtml } from './travel-scene.ts';
import { rollAboutHtml, rollPanelHtml, rollToolsHtml } from './roll-scene.ts';
import { pitchPanelHtml, pitchToolsHtml } from './pitch-scene.ts';
import { tyreAboutHtml, tyrePanelHtml } from './tyre-scene.ts';
import { beamPanelHtml } from './beam-scene.ts';
import { lapAboutHtml, lapPanelHtml } from './lap-scene.ts';
import { solidPanelHtml, solidToolsHtml } from './solid-scene.ts';
import { handlingAboutHtml, handlingPanelHtml, handlingToolsHtml } from './handling-scene.ts';
import { steeringAboutHtml, steeringPanelHtml, steeringToolsHtml } from './steering-scene.ts';

/** The scenes' own switches for the shell's ToolRow, after its 'Take apart' (ctx.tools.add): the travel slider (the
 *  travel scene's), the whole car's sliders and cameras, and the corner's overlays. Each shows in its scene only
 *  (suspensions.css); the scenes are the TitleBlock's modes (page-title.ts). Travel in mm. */
export const toolsHtml = (minMm: number, maxMm: number): string => `<div class="susp-tools" id="susp-tools">
    <label class="tool susp-travel-tool susp-only-travel" for="susp-travel">
      <span class="tool-label">${t('Хід колеса')}: <output id="susp-travel-value" for="susp-travel">0</output></span>
      <input type="range" id="susp-travel" min="${minMm}" max="${maxMm}" step="1" value="0" />
    </label>
    ${rollToolsHtml()}
    ${pitchToolsHtml()}
    ${solidToolsHtml()}
    ${handlingToolsHtml()}
    ${steeringToolsHtml()}
    <div class="susp-checks susp-not-tyre">
      <label class="check"><input type="checkbox" id="susp-forces" checked /> ${t('Сили')}</label>
      <label class="check"><input type="checkbox" id="susp-laser" checked /> ${t('Лазери')}</label>
    </div>
    </div>`;

/** The bump scene's dash: drive again or pause, the strip chart, the numbers of the last run; then the dashes of the
 *  rough road and the shaker. */
export const dashHtml = (): string => `<footer class="susp-dash" id="susp-dash" hidden>
      ${actionColumnHtml({ id: 'susp-bump-action', label: t('Наїхати'), primaryId: 'susp-go', more: [{ id: 'susp-pause', label: t('Пауза'), pressed: false }] })}
      <p class="susp-dash-what" id="susp-what" hidden></p>
      <section class="susp-dash-chart">
        ${stripLegendHtml()}
        <canvas id="susp-strip" aria-label="${t('Стрічка за останні 2 с: дорога, центр колеса, кузов і сила в плямі контакту')}" role="img"></canvas>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-live" aria-live="polite"></p>
    </footer>
    ${roadDashHtml()}
    ${shakerDashHtml()}
    ${springsDashHtml()}
    ${activeDashHtml()}`;

export const obstacleLabel = (id: ObstacleId): string =>
  ({
    bump: t('Горб 50 мм'),
    hump: t('Лежачий поліцейський'),
    pothole: t('Яма'),
    kerb: t('Бордюр 100 мм'),
    'kerb-hard': t('Бордюр 120 мм'),
  })[id];

/** What the obstacle is, for the line under the buttons. */
export const obstacleSize = (id: ObstacleId): string =>
  ({
    bump: t('горб 50 мм × 0,5 м'),
    hump: t('лежачий поліцейський 70 мм × 1 м'),
    pothole: t('яма 60 мм × 0,4 м'),
    kerb: t('край бордюру 100 мм'),
    'kerb-hard': t('край бордюру 120 мм'),
  })[id];

const wheelLabel = (id: WheelId): string => ({ steel: t('Сталеві'), cast: t('Литі'), forged: t('Ковані') })[id];

const row = (id: string, label: string): string => `<dt>${label}</dt><dd id="${id}"></dd>`;

/** The right panel in the shared frame's two tabs (panels.ts): what the scene and the setup change under 'Setup', the
 *  articles under 'About the suspension'. Both bodies stay in one scrolling box, so its controls keep their ids. */
export const panelHtml = (): string => `<div class="panel-scroll susp-panel" id="susp-panel" tabindex="0">
      <div class="susp-settings" data-panel-tab="settings">
      <section class="susp-bump-controls susp-only-bump">
        <h3>${t('Перешкода')}</h3>
        <div class="segmented susp-obstacle" role="group" aria-label="${t('Перешкода')}" id="susp-obstacle">
          ${OBSTACLE_IDS.filter((o) => o !== 'kerb-hard').map((o) => `<button type="button" data-v="${o}" aria-pressed="false">${obstacleLabel(o)}</button>`).join('')}
        </div>
        <label class="susp-ctl" for="susp-speed">
          <span class="susp-ctl-head"><span>${t('Швидкість')}</span><output id="susp-speed-value" for="susp-speed"></output></span>
          <input type="range" id="susp-speed" min="${BUMP_SPEED_KMH[0]}" max="${BUMP_SPEED_KMH[1]}" step="1" />
        </label>
        <div class="susp-ctl">
          <span class="susp-ctl-head"><span>${t('Колеса')}</span></span>
          <div class="segmented" role="group" aria-label="${t('Колеса')}" id="susp-wheel">
            ${WHEEL_IDS.map((w) => `<button type="button" data-v="${w}" aria-pressed="false">${wheelLabel(w)}</button>`).join('')}
          </div>
        </div>
        <button type="button" class="btn" id="susp-punch">${t('Пробити: бордюр 120 мм на 40 км/год')}</button>
        <p class="susp-caption" id="susp-caption"></p>
      </section>
      <section class="susp-only-travel">
        <p>${t('Рухай повзунок «Хід колеса»: колесо пройде від повного відбою до стиснутого відбійника, а цифри нижче покажуть, як при цьому змінюються розвал, сходження й пружина.')}</p>
        <h3>${t('На цьому ході')}</h3>
        <dl class="susp-readout">
          ${row('susp-r-travel', t('Хід колеса'))}
          ${row('susp-r-camber', t('Розвал'))}
          ${row('susp-r-toe', t('Сходження'))}
          ${row('susp-r-spring-len', t('Довжина пружини'))}
          ${row('susp-r-spring', t('Зусилля пружини'))}
        </dl>
        <p class="susp-note">${t('Хід рахується від проєктної висоти кузова, плюс — колесо вгору. Розвал від’ємний, коли верх колеса нахилений до кузова; сходження додатне, коли перед колеса повернутий до середини авто.')}</p>
        ${travelControlsHtml()}
      </section>
      ${beamPanelHtml()}
      ${roadPanelHtml()}
      ${shakerPanelHtml()}
      ${springsPanelHtml()}
      ${activePanelHtml()}
      ${rideWheelHtml()}
      ${thirdSpringHtml()}
      ${rollPanelHtml()}
      ${pitchPanelHtml()}
      ${lapPanelHtml()}
      ${tyrePanelHtml()}
      ${solidPanelHtml()}
      ${handlingPanelHtml()}
      ${steeringPanelHtml()}
      <div class="susp-not-tyre">
      ${setupPanelHtml()}
      </div>
      </div>
      <div class="susp-about" data-panel-tab="about">
      ${tyreAboutHtml()}
      ${rollAboutHtml()}
      ${handlingAboutHtml()}
      ${lapAboutHtml()}
      ${steeringAboutHtml()}
      <div class="susp-not-tyre">
      ${rideArticleHtml()}
      ${springsArticleHtml()}
      <div id="susp-article"></div>
      <p class="susp-note">${t('«Рентген» робить шину, диск і корпус амортизатора скляними, «Механізм» лишає самі ланки й шарніри. Клацни будь-яку деталь, щоб дізнатися, що вона робить.')}</p>
      </div>
      </div>
    </div>
  `;
