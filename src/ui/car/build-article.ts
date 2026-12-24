// The build on the road beside the car it is made of, over the donor's article: both columns are the car builder's
// models, so they compare; the maker's own figures stand in the article below.

import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { HP_PER_KW } from '../../shared/units.ts';
import { lapText } from '../car-designer/title.ts';
import { escapeHtml } from './article.ts';
import { buildUnits } from './build-title.ts';

type Figures = Pick<CarPerformance, 'donor' | 'engine' | 'gearboxKind' | 'massKg' | 'zeroTo100S' | 'vmaxKmh' | 'lapTimeS' | 'build'>;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

const ROWS: ReadonlyArray<readonly [string, () => string, (p: Figures) => string]> = [
  ['power', () => t('Потужність'), (p) => t('{hp} к. с.', { hp: num(p.engine.peakKw * HP_PER_KW) })],
  ['torque', () => t('Момент'), (p) => t('{value} Н·м', { value: num(p.engine.peakNm) })],
  ['mass', () => t('Маса з водієм'), (p) => t('{value} кг', { value: num(p.massKg) })],
  ['to100', () => t('0–100 км/год'), (p) => (p.zeroTo100S === null ? '—' : t('{value} с', { value: num(p.zeroTo100S, 1) }))],
  ['vmax', () => t('Максимальна швидкість'), (p) => t('{value} км/год', { value: num(p.vmaxKmh) })],
  ['lap', () => t('Час кола'), (p) => lapText(p.lapTimeS)],
];

/** `factory` is the donor as made by the same models; null while they still count it. */
export function buildArticleHtml(p: Figures, factory: Figures | null): string {
  return `<h3>${t('Збірка й заводське авто')}</h3>
    <p class="note">${escapeHtml(buildUnits(p))}</p>
    <table class="car-build-table">
      <thead><tr><td></td><th scope="col">${t('Моя збірка')}</th><th scope="col">${t('Заводське')}</th></tr></thead>
      <tbody>${ROWS.map(([id, label, value]) => `<tr data-figure="${id}"><th scope="row">${label()}</th><td>${value(p)}</td><td>${factory ? value(factory) : '…'}</td></tr>`).join('')}</tbody>
    </table>
    <p class="note">${t('Цифри в обох стовпчиках рахує модель сайту, тож їх можна порівнювати. Нижче — стаття про заводське авто з цифрами виробника.')}</p>`;
}
