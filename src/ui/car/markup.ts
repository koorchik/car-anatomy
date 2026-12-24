// What the car overview puts into the shell's slots: the card of the system in focus over the stage, and the panel
// with the article "About the car". Its name, the line under it (summaryLine), its modes and the chips of the systems
// go to the shell's TitleBlock (section.ts, publishTitle).

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarRecord } from '../../vehicle/car.ts';

export const DRIVE: Record<CarRecord['drive'], () => string> = {
  fwd: () => t('Передній привід'),
  rwd: () => t('Задній привід'),
  awd: () => t('Повний привід'),
};

export const LAYOUT: Record<CarRecord['mount']['position'], Record<CarRecord['mount']['axis'], () => string>> = {
  front: { transverse: () => t('двигун поперек спереду'), longitudinal: () => t('двигун уздовж спереду') },
  mid: { transverse: () => t('двигун поперек посередині'), longitudinal: () => t('двигун уздовж посередині') },
  rear: { transverse: () => t('двигун поперек ззаду'), longitudinal: () => t('двигун уздовж ззаду') },
};

/** The drive and where the engine stands: what tells a car's layout from another's. */
export const layoutLine = (car: CarRecord): string => [DRIVE[car.drive](), LAYOUT[car.mount.position][car.mount.axis]()].join(' · ');

/** The drive, where the engine stands and the mass, from the record, joined by middle dots. */
export function summaryLine(car: CarRecord): string {
  return [layoutLine(car), t('{value} кг', { value: Math.round(car.massKg).toLocaleString(numberLocale) })].join(' · ');
}

/** The card of the system in focus, over the stage on the right (a sheet at the bottom on a phone). */
export const focusCardHtml = (): string => `<section class="car-focus" id="car-focus" hidden aria-labelledby="car-focus-name">
    <h2 id="car-focus-name"></h2>
    <p class="car-focus-kind" id="car-focus-kind"></p>
    <p class="car-focus-text" id="car-focus-text"></p>
    <dl class="car-figures" id="car-focus-rows"></dl>
    <p class="car-note" id="car-focus-note"></p>
    <div class="car-focus-actions">
      <a class="btn primary" id="car-focus-open" href="#/">${t('Відкрити розділ')}</a>
      <button class="btn" id="car-focus-back" type="button">${t('Назад до авто')} <kbd>Esc</kbd></button>
    </div>
    <p class="car-note" id="car-focus-where"></p>
  </section>`;

export const panelHtml = (): string => `<div class="panel-scroll car-panel" id="car-panel" data-panel-tab="about" tabindex="0">
    <div class="car-build" id="car-build" hidden></div>
    <div id="car-article"></div>
  </div>`;
