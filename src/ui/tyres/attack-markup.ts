// What the page of the laps against the clock puts into the shell's slots: the left panel with the four wheels and what
// the run came to, the panel's 'Setup' and 'About', and the dash with the button, the speeds, the strip and the map.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_GHOST } from '../../scene/palette.ts';
import { Celsius } from '../../shared/units.ts';
import { WIDTH_CHANGE } from '../../tyres/widths.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import type { Compared } from './attack-compare.ts';
import { gaugesHtml } from './attack-gauges.ts';
import type { SetRun } from './attack-chain.ts';
import type { GhostGap } from './attack-ghosts.ts';
import { ATTACK_CARS, LAPS, MOST_GHOSTS, type AttackState } from './attack-state.ts';
import { stripHtml } from './attack-strip-view.ts';
import { AIR, PRESSURE, TEMPERATURE } from './state-code.ts';
import { clockText, differenceText, gapFigure, gapText, paceText } from './attack-says.ts';
import { esc, inSentence, num, signed } from './words.ts';

export type SliderKey = Extract<keyof AttackState, 'wideFront' | 'wideRear' | 'front' | 'rear' | 'air' | 'road' | 'laps'>;
export const SLIDERS: readonly SliderKey[] = ['wideFront', 'wideRear', 'front', 'rear', 'air', 'road', 'laps'];

const slider = (key: SliderKey, label: string, { min, max, step }: { min: number; max: number; step: number }): string => `<div class="ty-ctl">
      <label class="ty-ctl-head" for="tya-${key}"><span>${label}</span><output id="tya-${key}-value" for="tya-${key}"></output></label>
      <input type="range" id="tya-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="ty-note" id="tya-${key}-note"></p>
    </div>`;

const typesHtml = (): string => TYRE_IDS.map((id) => `<option value="${id}">${TYRE_NAMES[id]}</option>`).join('');
/** The colour a ghost has on the road, in the strip and in the words. */
export const swatch = (seat: number): string => `<i class="tya-swatch" style="background:${TYRE_GHOST[seat]}"></i>`;

/** The day on which the first lap is dearest, beside the types it costs most and least. */
export const COLD_DAY = { air: Celsius(5), road: Celsius(5), tyre: 'semi', ghosts: ['slick', 'street'], laps: 8, pace: 'flat-out' } as const satisfies Partial<AttackState>;

export const settingsHtml = (): string => `<div class="panel-scroll tya-settings" id="tya-settings" data-panel-tab="settings" tabindex="0">
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="tya-car"><span>${t('Авто на колі')}</span></label>
      <select id="tya-car">${ATTACK_CARS.map(({ id, name }) => `<option value="${id}">${esc(name)}</option>`).join('')}</select>
      <p class="ty-note" id="tya-car-note"></p>
    </div>
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="tya-tyre"><span>${t('Тип шин')}</span></label>
      <select id="tya-tyre">${typesHtml()}</select>
      <p class="ty-note" id="tya-tyre-note"></p>
    </div>
    <div class="ty-ctl" role="group" aria-labelledby="tya-ghosts-title">
      <span class="ty-ctl-head"><span id="tya-ghosts-title">${t('Привиди поруч')}</span></span>
      ${Array.from({ length: MOST_GHOSTS }, (_, seat) => `<div class="tya-seat">${swatch(seat)}<select id="tya-ghost-${seat}" aria-label="${t('Привид {n}', { n: seat + 1 })}"><option value="">${t('без привида')}</option>${typesHtml()}</select></div>`).join('')}
      <p class="ty-note">${t('Те саме авто того самого дня на інших шинах. Їхні кола рахуємо після твоїх.')}</p>
      <button type="button" class="btn" id="tya-cold-day">${t('Холодний день: 5 °C')}</button>
    </div>
    ${slider('wideFront', t('Ширина спереду'), WIDTH_CHANGE)}
    ${slider('wideRear', t('Ширина ззаду'), WIDTH_CHANGE)}
    ${slider('front', t('Холодний тиск спереду'), PRESSURE)}
    ${slider('rear', t('Холодний тиск ззаду'), PRESSURE)}
    ${slider('air', t('Температура повітря'), AIR)}
    ${slider('road', t('Температура дороги'), TEMPERATURE)}
    ${slider('laps', t('Скільки кіл на час'), LAPS)}
    <div class="ty-ctl">
      <span class="ty-ctl-head"><span id="tya-pace-title">${t('Темп')}</span></span>
      <div class="segmented" id="tya-pace" role="group" aria-labelledby="tya-pace-title">${(['flat-out', 'warm'] as const).map((pace) => `<button type="button" data-v="${pace}" aria-pressed="false">${paceText(pace)}</button>`).join('')}</div>
      <p class="ty-note" id="tya-pace-note"></p>
    </div>
    <button type="button" class="btn" id="tya-reset">${t('Скинути')}</button>
  </div>
  <div class="panel-scroll" id="tya-about" data-panel-tab="about" tabindex="0"></div>`;

export const resultsHtml = (): string => `<div class="panel-scroll" id="tya-results" tabindex="0">
    <h3>${t('Шини зараз')}</h3>
    <div id="tya-gauges">${gaugesHtml()}</div>
    <p class="ty-note" id="tya-window"></p>
    <section id="tya-rivals-box" hidden>
      <h3>${t('Привиди поруч')}</h3>
      <table class="tya-table"><thead><tr><th scope="col">${t('Шини')}</th><th scope="col">${t('Це коло')}</th><th scope="col">${t('Усі кола')}</th></tr></thead><tbody id="tya-rivals-rows"></tbody></table>
      <p class="ty-note">${t('На кожному колі привиди стартують поруч із тобою. Розрив — різниця часу на тому самому метрі.')}</p>
      <p id="tya-first-lap"></p>
    </section>
    <h3>${t('Що вийшло')}</h3>
    <p id="tya-says"></p>
    <p id="tya-overheat"></p>
    <p class="ty-note" id="tya-wear"></p>
    <h3>${t('Порівняння A і B')}</h3>
    <div id="tya-ab"></div>
    <button type="button" class="btn" id="tya-keep"></button>
    <h3 id="tya-links-title">${t('Те саме місце кола')}</h3>
    <ul class="tya-links">
      <li><a id="tya-car-link" href="#/car">${t('Авто цілком: крен, підвіска й олива')}</a></li>
      <li><a id="tya-oil-link" href="#/sump">${t('Олива на треку')}</a></li>
    </ul>
    <p class="ty-note" id="tya-links-note"></p>
    <p class="ty-note" id="tya-box-note"></p>
  </div>`;

export interface RivalShown {
  readonly tyre: TyreId;
  readonly seat: number;
  readonly failed: boolean;
  /** Null until the ghost has driven this lap. */
  readonly gap: GhostGap | null;
}

/** The figure and its unit in one line. */
const whole = (text: string): string => text.replace(/ (?=\S+$)/, '\u00a0');

export const rivalRowHtml = ({ tyre, seat, failed, gap }: RivalShown): string =>
  `<tr><th scope="row">${swatch(seat)}${TYRE_NAMES[tyre]}</th>${gap ? `<td>${whole(gapText(gap.lap))}</td><td>${whole(gapText(gap.total))}</td>` : `<td colspan="2">${failed ? t('не вдалося порахувати') : t('рахую…')}</td>`}</tr>`;

export const rivalKeyHtml = ({ tyre, seat, gap }: RivalShown): string =>
  `<li${gap ? ` title="${gapText(gap.lap)}"` : ''}>${swatch(seat)}${inSentence(tyre)} <b>${gap ? t('{n} с', { n: gapFigure(gap.lap) }) : '…'}</b></li>`;

/** The run set aside as A, and lap by lap what the one now costs against it. */
export function comparedHtml(a: SetRun | null, now: SetRun | null, compared: Compared | null): string {
  if (!a) return `<p class="ty-note">${t('Запам’ятай цей заїзд, зміни щось у панелі й подивись коло за колом, скільки це коштувало.')}</p>`;
  if (!now || !compared) return `<p class="ty-note">${t('Рахую кола…')}</p>`;
  if (!compared.differs.length) return `<p class="ty-note">${t('Зараз їде той самий заїзд, що й A. Зміни щось у панелі «Налаштувати».')}</p>`;
  const row = (name: string, was: string, is: string, change: number): string =>
    `<tr><th scope="row">${name}</th><td>${was}</td><td>${is}</td><td>${signed(change, 2)}</td></tr>`;
  const { laps, total } = compared;
  return `<ul class="tya-differs">${compared.differs.map((key) => `<li>${esc(differenceText(key, a.settings, now.settings))}</li>`).join('')}</ul>
    <table class="tya-table tya-numbers"><thead><tr><th scope="col">${t('Коло')}</th><th scope="col">A</th><th scope="col">${t('Тепер')}</th><th scope="col">${t('Різниця, с')}</th></tr></thead>
    <tbody>${laps.map((lap) => row(num(lap.number), clockText(lap.a), clockText(lap.now), lap.now - lap.a)).join('')}</tbody>
    <tfoot>${row(t('Разом'), '', '', total)}</tfoot></table>`;
}

const speedsHtml = (): string => `<div class="tya-play">
      <div class="segmented" id="tya-speed" role="group" aria-label="${t('Швидкість програвання')}"><button type="button" data-v="1" aria-pressed="true">×1</button><button type="button" data-v="4" aria-pressed="false">×4</button></div>
      <button type="button" class="btn" id="tya-restart">${t('З початку')}</button>
    </div>`;

export const dashHtml = (volume: number): string => `${actionColumnHtml({ id: 'tya-action', label: t('Поїхали'), primaryId: 'tya-go', sound: true, volume, extra: speedsHtml() })}
    <section class="dash-col tya-wheels-col" id="tya-wheels-col"><h4>${t('Шини зараз')}</h4><div id="tya-gauges-small">${gaugesHtml()}</div></section>
    ${stripHtml()}
    <section class="dash-col tya-map-col" id="tya-map-col"><h4>${t('Коло')} <span id="tya-pace-now"></span></h4><div class="tya-map" id="tya-map"></div></section>`;
