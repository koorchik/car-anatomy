// What the pair on the move puts into the shell's slots (motion.ts): the names over the cars, the dash of both scenes,
// what the visitor sets, the table of the moment with the legend, and the article's empty place.

import { carBodyById } from '../../../data/car-bodies.ts';
import { PAIR_CARS } from '../../../data/driveline-pairs.ts';
import { hasK2Car } from '../../../data/k2-car.ts';
import { CORNER_RANGES, type CornerNumber } from '../../../drive-layout/corner.ts';
import { t } from '../../../i18n/t.ts';
import { gainScale, OVERLAY_LEGEND } from '../../../scene/driveline/overlay-legend.ts';
import type { OverlayGain, OverlayLayer } from '../../../scene/driveline/overlays.ts';
import { actionColumnHtml } from '../../widgets/action-column.ts';
import { esc, surfaceName } from '../words.ts';
import { START_SURFACES, type MotionScene } from './motion-race.ts';

/** Marks what belongs to one scene of the page. */
export const SCENE_ATTR = 'data-dly-scene';
const only = (scene: MotionScene): string => `${SCENE_ATTR}="${scene}"`;

/** The layers the scenes draw, in the legend's order. */
export const MOTION_LAYERS: readonly OverlayLayer[] = ['forces', 'slip', 'circles', 'loads'];

export const labelsHtml = (): string => '<div class="dlx-labels" id="dly-labels" aria-hidden="true"><span class="dlx-label" data-kind="name" data-side="a" id="dly-tag-a"></span><span class="dlx-label" data-kind="name" data-side="b" id="dly-tag-b"></span></div>';

const TOOLS: ReadonlyArray<readonly [string, () => string]> = [
  ['forces', () => t('Сили')],
  ['loads', () => t('Вага')],
];
export const toolsHtml = (): string => `<div class="dlx-tools">
    ${TOOLS.map(([key, label]) => `<label class="tool"><span class="tool-label">${label()}</span><input type="checkbox" data-layers="${key}" checked /></label>`).join('')}
  </div>`;

export const dashHtml = (): string => `${actionColumnHtml({ id: 'dly-action', label: t('Поїхали'), primaryId: 'dly-go', more: [{ id: 'dly-pause', label: t('Пауза'), pressed: false }, { id: 'dly-top', label: t('Згори'), pressed: false }] })}
    <section class="dash-col dly-verdict">
      <h4>${t('Що вийшло')}</h4>
      <p id="dly-verdict" aria-live="polite"></p>
      <p class="dl-note" id="dly-now"></p>
    </section>
    <section class="dash-col dl-chart-col dly-strip" ${only('launch')}>
      <h4>${t('Яка вісь зривається й коли')}</h4>
      <canvas id="dly-strip" class="dly-canvas" role="img" aria-label="${t('Ковзання кожної осі обох авто в часі: зелене — колесо котиться, жовте — на межі, червоне — зірвалося. Ромб — муфта тримає половину свого найбільшого моменту')}"></canvas>
      <ul class="dly-strip-key"><li><i data-slip="below" aria-hidden="true"></i>${t('котиться')}</li><li><i data-slip="near" aria-hidden="true"></i>${t('на межі')}</li><li><i data-slip="past" aria-hidden="true"></i>${t('зірвалося')}</li><li><i data-slip="half" aria-hidden="true"></i>${t('муфта тримає половину')}</li></ul>
    </section>
    <section class="dash-col dl-chart-col dly-map" ${only('corner')}>
      <h4>${t('Сліди з однієї точки, згори')}</h4>
      <canvas id="dly-map" class="dly-canvas" role="img" aria-label="${t('Шлях обох авто після газу й коло, яким вони їхали')}"></canvas>
    </section>
    <section class="dash-col dl-chart-col dly-chart" ${only('corner')}>
      <h4>${t('Виносить (+) чи закручує (−), °')}</h4>
      <canvas id="dly-chart" class="dly-canvas" role="img" aria-label="${t('На скільки градусів кожне авто повертає слабше або сильніше, ніж перед газом, залежно від часу')}"></canvas>
    </section>`;

const carSelect = (side: 'a' | 'b', label: string): string => `<div class="dl-ctl">
      <label class="dl-ctl-head" for="dly-car-${side}"><span>${label}</span></label>
      <select id="dly-car-${side}">${PAIR_CARS.filter(hasK2Car).map((id) => `<option value="${id}">${esc(carBodyById(id)!.name)}</option>`).join('')}</select>
    </div>`;

export const CORNER_NUMBERS = Object.keys(CORNER_RANGES) as CornerNumber[];
const LABELS: Record<CornerNumber, () => string> = {
  radiusM: () => t('Радіус кола'),
  speedKmh: () => t('Швидкість перед газом'),
  pedal: () => t('Натискання педалі газу'),
};
const slider = (key: CornerNumber): string => {
  const { min, max, step } = CORNER_RANGES[key];
  return `<div class="dl-ctl">
      <label class="dl-ctl-head" for="dly-${key}"><span>${LABELS[key]()}</span><output id="dly-${key}-value" for="dly-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dly-${key}" min="${min}" max="${max}" step="${step}" /></span>
    </div>`;
};

export const panelHtml = (): string => `<div class="panel-scroll" id="dly-setup" data-panel-tab="settings" tabindex="0">
    ${carSelect('a', t('Авто ліворуч'))}
    ${carSelect('b', t('Авто праворуч'))}
    <div class="dl-ctl" ${only('launch')}>
      <div class="dl-ctl-head"><span>${t('Дорога')}</span></div>
      <div class="segmented dl-surface" id="dly-surface" role="group" aria-label="${t('Дорога')}">${START_SURFACES.map((s) => `<button type="button" data-v="${s}" aria-pressed="false">${surfaceName(s)}</button>`).join('')}</div>
    </div>
    <div ${only('corner')}>${CORNER_NUMBERS.map(slider).join('')}<p class="dl-note" id="dly-turn-note"></p></div>
    <label class="check" id="dly-alike-row"><input type="checkbox" id="dly-alike" /><span id="dly-alike-name"></span></label>
    <p class="dl-note">${t('Дорога, педаль і водій однакові для обох авто.')}</p>
    <p><button type="button" class="btn" id="dly-stock">${t('Початкові умови')}</button></p>
  </div>
  <div class="panel-scroll" id="dly-about" data-panel-tab="about" tabindex="0"></div>`;

const ROWS: ReadonlyArray<readonly [key: string, label: () => string, scene: MotionScene | null]> = [
  ['speed', () => t('Швидкість'), null],
  ['way', () => t('Проїхано'), 'launch'],
  ['offset', () => t('Зсув від кола, плюс — назовні'), 'corner'],
  ['change', () => t('Як газ змінює поворот'), 'corner'],
  ['front', () => t('Тяга передньої осі'), null],
  ['clutch', () => t('Стиснення муфти між осями'), null],
  ['loads', () => t('Вага на осях, спереду й ззаду'), null],
];

export const resultsHtml = (gain: OverlayGain): string => `<div class="panel-scroll dlx-results" id="dly-results" tabindex="0">
    <h3>${t('Зараз')}</h3>
    <table class="dl-table dlx-table">
      <thead><tr><th scope="col"><i class="dly-chip" data-side="a" aria-hidden="true"></i><span id="dly-name-a"></span></th><th scope="col"><i class="dly-chip" data-side="b" aria-hidden="true"></i><span id="dly-name-b"></span></th></tr></thead>
      <tbody>${ROWS.map(([key, label, scene]) => {
        const at = scene ? ` ${only(scene)}` : '';
        return `<tr${at}><th scope="row" colspan="2">${label()}</th></tr><tr class="dlx-values"${at}><td id="dly-${key}-a"></td><td id="dly-${key}-b"></td></tr>`;
      }).join('')}</tbody>
    </table>
    <h3>${t('Що намальовано')}</h3>
    ${OVERLAY_LEGEND.filter(({ layer }) => MOTION_LAYERS.includes(layer))
      .map(({ layer, name, scale, items }) => {
        const own = gainScale(layer, gain) ?? scale;
        return `<p class="dly-layer">${name}${own ? `<small>${own}</small>` : ''}</p><ul class="dlx-key">${items.map(({ color, text }) => `<li><i class="dlx-swatch" style="--c:${color}" aria-hidden="true"></i>${text}</li>`).join('')}</ul>`;
      })
      .join('')}
  </div>`;
