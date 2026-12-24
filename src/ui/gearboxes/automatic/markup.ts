// What the automatic's page puts into the shell's slots. Ids carry the gba- prefix, apart from the dash widgets'
// (#ignition, #pedal), which every page's dash has and which the widgets look up inside their own column. Classes of
// the manual pages (gbx-…) are shared where the piece looks the same.

import { t } from '../../../i18n/t.ts';
import { keyMark } from '../../../shell/key-words.ts';
import { elementColor } from '../../../scene/gearbox/element-colors.ts';
import { gearSelectorHtml } from '../../widgets/gear-selector.ts';
import { pedalHtml } from '../../widgets/pedal.ts';
import { engineColumnHtml } from '../engine-column.ts';
import { showNoteHtml } from '../table-show.ts';
import { SLOW_RPM_DEFAULT } from '../markup.ts';

// The slow mode's revs, beside the speeds (ctx.tools.addSpeed).
export const slowToolHtml = (): string => `<label class="tool tool-slow" id="gba-slow-tool" hidden>
      <span class="tool-label">${t('Оберти: {value} об/хв', { value: `<span id="gba-slow-value">${SLOW_RPM_DEFAULT}</span>` })}</span>
      <input type="range" id="gba-slow-rpm" min="10" max="300" step="5" value="${SLOW_RPM_DEFAULT}" />
    </label>`;

// The page's switch in the shared tool row (ctx.tools.add), after the shell's 'Take apart'.
export const toolsHtml = (): string => `<label class="check" id="gba-glow-tool">
      <input type="checkbox" id="gba-glow" checked />
      ${t('Шлях потужності')}
    </label>`;

/**
 * The torque converter's lab (demonstration 9): readouts and a chart under the step's words in the shell's card
 * (demo-card.ts); converter-lab-ui.ts fills it.
 */
export const labHtml = (): string => `<section class="gbx-demo gba-lab" id="gba-lab" role="group" aria-live="off" aria-label="${t('Лабораторія')}" hidden>
    <div class="gba-lab-chart" id="gba-lab-chart"></div>
    <dl class="gba-lab-figures">
      <div><dt>${t('Двигун і насос')}</dt><dd id="gba-lab-engine"></dd></div>
      <div><dt>${t('Турбінне колесо')}</dt><dd id="gba-lab-turbine"></dd></div>
      <div><dt>${t('Відношення')}</dt><dd id="gba-lab-ratio"></dd></div>
      <div><dt>${t('Реактор')}</dt><dd id="gba-lab-stator"></dd></div>
      <div><dt>${t('Ковзання')}</dt><dd id="gba-lab-slip"></dd></div>
      <div><dt>${t('Автомобіль')}</dt><dd><span id="gba-lab-speed"></span> · <span id="gba-lab-controls"></span></dd></div>
    </dl>
    <p class="gba-lab-legend"><i class="pump"></i>${t('насос')} <i class="turbine"></i>${t('турбіна')} <i class="stator"></i>${t('реактор')} <i class="flow"></i>${t('потік оливи')}</p>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll gbx-article" id="gba-article" data-panel-tab="about" tabindex="0"></div>`;

// 'Performance': what the mode shown does, then the lever diagram and the shift matrix.
export const resultsHtml = (): string => `<p class="gbx-mode-note" id="gba-mode-note"></p>
  <div class="panel-scroll gba-levers" id="gba-levers" tabindex="0">
    <p class="gba-state" id="gba-state"></p>
    <div class="gba-nomogram" id="gba-nomogram"></div>
    <p class="note small">${t('Номограма важелів: кожен ряд — важіль із сонячною (S), водилом (C) і коронною (R) на відстанях, пропорційних кількості зубців. Висота точки — швидкість відносно входу, тож три точки ряду завжди на одній прямій. Однаковий колір — одна деталь, як у моделі.')}</p>
    <h3>${t('Матриця перемикань')}</h3>
    <table class="gba-matrix" id="gba-matrix"></table>
  </div>`;

// The dash: the shared action column, the tachometer, the speed in the car, the pedals, the table's gears on the shared
// gear selector (the lever P R N D with Q ▼ / E ▲ in the car), then the clutches and brakes A–E and the shafts.
export const dashHtml = (elements: readonly string[], gears: number): string => `${engineColumnHtml('gba-action')}
    <section class="tacho-wrap gbx-tacho" id="gba-tacho"></section>
    <section class="gbx-speedo" id="gba-speedo" hidden>
      <p class="gbx-kmh"><b id="gba-kmh">0</b> <span>${t('км/год')}</span></p>
      <p class="gbx-gear-now" aria-live="polite"><span>${t('Селектор')}</span> <b id="gba-gear-now">P</b></p>
    </section>
    <section class="pedal-col gbx-pedal" id="gba-pedal-col">${pedalHtml()}
      <div class="pedal gbx-brake" id="gba-brake" role="slider" tabindex="0" aria-label="${t('Педаль гальма')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden>
        <div class="pedal-fill" id="gba-brake-fill"></div>
        <div class="pedal-text">${t('Гальма')}<small>${keyMark('KeyB')}</small></div>
      </div>
    </section>
    ${gearSelectorHtml({ variant: 'manual', gears, current: '1' }, 'gba-gears')}
    ${gearSelectorHtml({ variant: 'auto', taps: true, current: 'P' }, 'gba-selector').replace('<section ', '<section hidden ')}
    <section class="gbx-gears-col gba-gears-col">
      <h4>${t('Передача')} <span id="gba-gear-text"></span></h4>
      <div class="gba-elements" role="group" aria-label="${t('Муфти й гальма')}" id="gba-elements">
        ${elements.map((id, i) => `<button type="button" data-element="${id}" aria-pressed="false" style="--el:${elementColor(id, i)}">${id}</button>`).join('')}
      </div>
      ${showNoteHtml('gba-show-note')}
      <dl class="gbx-shafts" id="gba-shaft-figures">
        <div><dt>${t('Вхідний вал')}</dt><dd id="gba-input-rpm"></dd></div>
        <div><dt>${t('Вихідний вал')}</dt><dd id="gba-output-rpm"></dd></div>
      </dl>
      <dl class="gbx-shafts" id="gba-car-figures" hidden>
        <div><dt>${t('Швидкість')}</dt><dd id="gba-car-speed"></dd></div>
        <div><dt>${t('Перемикання')}</dt><dd id="gba-car-shift"></dd></div>
        <div><dt>${t('Муфта блокування')}</dt><dd id="gba-car-lockup"></dd></div>
      </dl>
      <p class="gbx-hint" id="gba-hint" aria-live="polite" hidden></p>
      <p class="gbx-gear-note" id="gba-note"></p>
    </section>`;
