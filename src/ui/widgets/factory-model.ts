// The widget «factory · model»: one figure of a car as its maker publishes it (or a road test measured it) and as the
// site's model gives it, and under them one line that says why they differ. Every page that has both figures writes
// them with it, so a visitor meets the same words, the same digits and the same reason everywhere. What is published
// and which reason belongs to it comes from src/data/published-figures.ts; the words are here.
//
// Two forms: a list of rows (factoryModelHtml) for a panel, an article or a card, and the published figure alone in a
// line (publishedText) for a dash or a headline that shows the model's figure already. A page that has no model of its own
// at hand leaves the row waiting and calls fillSiteFigures, which asks the shared worker.

import { CLOSE, compareFigure, FIGURE_DIGITS, publishedFigures, type FigureId, type PublishedFigure, type ReasonId } from '../../data/published-figures.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { KMH_PER_MPH } from '../../shared/units.ts';
import type { CarBody } from '../../vehicle/car.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { SITE_FIGURES } from './site-figures.ts';
import './factory-model.css';

const num = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const UNITS: Record<FigureId, (value: string) => string> = {
  zeroTo100: (value) => t('{value} с', { value }),
  stop: (value) => t('{value} м', { value }),
  vmax: (value) => t('{value} км/год', { value }),
};

const REASONS: Record<ReasonId, () => string> = {
  'careful-start': () => t('Водій моделі рушає обережно, без контролю старту й на типових шинах свого класу.'),
  'careful-start-shifts': () => t('Водій моделі рушає обережно, на типових шинах свого класу, і витрачає на кожне перемикання 0,25 с.'),
  'clean-start': () => t('Дорога в моделі рівна й суха, вітру немає, а водій не помиляється на старті.'),
  'tyre-grip': () => t('Типові шини моделі тримають під час гальмування менше, ніж шини у випробуванні.'),
  'clean-stop': () => t('Дорога в моделі рівна, а датчики коліс не помиляються, тож ABS тримає шини ближче до межі, ніж у випробуванні.'),
  'repeated-stops': () => t('Виміряне — середнє з кількох зупинок поспіль, а модель гальмує один раз, холодними гальмами.'),
  'careful-stop': () => t('Водій «Їзди» гальмує обережно, з тим самим зчепленням шин, з яким рушає; у випробуванні шини тримають більше.'),
  'load-epa': () => t('Опір руху взято з вимірів EPA, а не підібрано під цю швидкість.'),
  'load-fitted': () => t('Опір руху підібрано саме під заводську швидкість, тож вони сходяться.'),
  'load-brochure': () => t('Опір руху пораховано за Cd і площею авто з брошури, а не за заїздами.'),
  'speed-limiter': () => t('Заводську швидкість обмежує електроніка, а в моделі цього обмеження немає.'),
};

/** On which side of the published figure the model stands, and by how much. A stop has a span of tests to stand beside. */
function sideText({ figure, range: [lo, hi] }: PublishedFigure, at: 'above' | 'below', by: string): string {
  if (figure === 'zeroTo100') return at === 'above' ? t('Модель повільніша на {by}.', { by }) : t('Модель швидша на {by}.', { by });
  if (figure === 'vmax') return at === 'above' ? t('Модель швидша на {by}.', { by }) : t('Модель повільніша на {by}.', { by });
  if (lo === hi) return at === 'above' ? t('У моделі шлях довший на {by}.', { by }) : t('У моделі шлях коротший на {by}.', { by });
  return at === 'above' ? t('У моделі шлях на {by} довший за найдовший виміряний.', { by }) : t('У моделі шлях на {by} коротший за найкоротший виміряний.', { by });
}

/** The line under the two figures: that they agree and within what, or on which side the model stands, by how much and why. */
export function verdictText(p: PublishedFigure, model: number): string {
  const v = compareFigure(p, model);
  // What the road load was fitted to is why they agree.
  if (v.at === 'close') return p.reason === 'load-fitted' ? REASONS['load-fitted']() : t('Модель сходиться з опублікованою цифрою: різниця не більша за {n} %.', { n: String(Math.round(CLOSE * 100)) });
  if (v.at === 'within') return t('Модель потрапляє в межі виміряного.');
  const side = sideText(p, v.at, figureText(p.figure, v.by));
  return v.reason ? `${side} ${REASONS[v.reason]()}` : side;
}

/** What the figure is. A stop names the speed it is from, in miles too where the test was run in them. */
export function figureName(p: Pick<PublishedFigure, 'figure' | 'fromKmh'>): string {
  if (p.figure === 'zeroTo100') return t('Розгін 0–100 км/год');
  if (p.figure === 'vmax') return t('Максимальна швидкість');
  const from = p.fromKmh!;
  return Number.isInteger(from) ? t('Гальмівний шлях {from}–0 км/год', { from: num(from, 0) }) : t('Гальмівний шлях {from}–0 км/год ({mph} миль/год)', { from: num(from, 0), mph: num(from / KMH_PER_MPH, 0) });
}

/** A figure with its unit, in the digits every page gives it. */
export const figureText = (figure: FigureId, value: number): string => UNITS[figure](num(value, FIGURE_DIGITS[figure]));

function rangeText({ figure, range: [lo, hi] }: PublishedFigure): string {
  const unit = UNITS[figure];
  const digits = FIGURE_DIGITS[figure];
  return unit(lo === hi ? num(lo, digits) : `${num(lo, digits)}–${num(hi, digits)}`);
}

const whose = (p: PublishedFigure): string => (p.by === 'maker' ? t('завод') : t('виміряно'));

/** The published figure alone, with whose it is («factory 5.7 s»), for a place that shows the model's figure itself. */
export const publishedText = (p: PublishedFigure): string => `${whose(p)} ${rangeText(p)}`;

/** The published figure of a car, or undefined; a stop only from 100 km/h, the one the models of a car give. */
export const publishedOf = (car: CarBody, figure: FigureId): PublishedFigure | undefined => publishedFigures(car).find((p) => p.figure === figure && (p.fromKmh ?? 100) === 100);

export interface FigureRow {
  published: PublishedFigure;
  /** The model's figure; null when it has none; undefined while it is worked out, or until `waits` happens. */
  model: number | null | undefined;
  /** The visitor's own run gave the model's figure, not the quick estimate. */
  driven?: boolean;
  /** What the model's figure waits for, in place of the dots («after the run»). */
  waits?: string;
}

const pair = (cls: string, who: string, value: string): string => `<span class="${cls}"><small>${esc(who)}</small> <b>${esc(value)}</b></span>`;

export function figureRowHtml({ published: p, model, driven, waits }: FigureRow): string {
  const maker = p.checked ? rangeText(p) : t('{value} (не звірено)', { value: rangeText(p) });
  const own = model === null ? '' : ` ${pair('fm-model', driven ? t('заїзд') : t('модель'), model === undefined ? (waits ?? '…') : figureText(p.figure, model))}`;
  // The reason stands from the start where the figure waits for the visitor; it goes when the two turn out to agree.
  const why = model === null ? '' : model === undefined ? REASONS[p.reason]() : verdictText(p, model);
  const waiting = model === undefined && !waits ? ' aria-busy="true"' : '';
  return `<div class="fm-row" data-fm="${p.figure}"${p.fromKmh === undefined ? '' : ` data-fm-from="${p.fromKmh}"`}${waiting}><dt>${esc(figureName(p))}</dt><dd class="fm-pair">${pair('fm-published', whose(p), maker)}${own}</dd>${why ? `<dd class="fm-why">${esc(why)}</dd>` : ''}</div>`;
}

/** The rows as one list; empty without any. */
export const factoryModelHtml = (rows: readonly FigureRow[]): string => (rows.length ? `<dl class="fm">${rows.map(figureRowHtml).join('')}</dl>` : '');

/** The published figures of a car with the site's own still to come: fillSiteFigures writes them. */
export const siteFigureRows = (car: CarBody, figures: readonly FigureId[]): FigureRow[] =>
  publishedFigures(car).filter((p) => figures.includes(p.figure)).map((published) => ({ published, model: undefined }));

/** Asks the shared worker for every figure under `root` that waits, and writes each as it comes; a stop on `tyre`, by default the car's own. */
export function fillSiteFigures(root: ParentNode, car: CarBody, tyre?: TyreId): void {
  const published = publishedFigures(car);
  for (const row of root.querySelectorAll<HTMLElement>('.fm-row[aria-busy]')) {
    const p = published.find((x) => x.figure === row.dataset.fm && (x.fromKmh === undefined || String(x.fromKmh) === row.dataset.fmFrom));
    if (!p) continue;
    const write = (model: number | null): void => {
      // The page may have gone on to another car while the figure was worked out.
      if (row.isConnected) row.outerHTML = figureRowHtml({ published: p, model });
    };
    const request = p.figure === 'stop' ? { car: car.id, figure: p.figure, fromKmh: p.fromKmh!, tyre } : { car: car.id, figure: p.figure };
    SITE_FIGURES.get(request).then(write, (error: unknown) => {
      console.error(error);
      write(null);
    });
  }
}
