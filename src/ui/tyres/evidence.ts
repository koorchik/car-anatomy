// A test behind a point of the chart, in words: what was measured, on what and where to read it. The card of a tapped
// point and the list under «About the tyres» say it alike.

import { TYRE_SOURCES, type TyreTest } from '../../data/tyre-tests.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import type { ChartPoint, FrictionCurve } from './friction-chart.ts';
import { degrees, esc, num } from './words.ts';

const span = (low: number, high: number, digits: number): string => (num(low, digits) === num(high, digits) ? num(low, digits) : `${num(low, digits)}–${num(high, digits)}`);

export const frictionText = ({ low, high }: ChartPoint): string => t('тертя {mu}', { mu: span(low, high, 2) });

/** What the test itself published; empty where that is the friction already said. */
function publishedText({ figure }: TyreTest): string {
  if (figure.kind === 'stop') return t('гальмування з {v} км/год за {m} м', { v: num(figure.fromKmh), m: span(figure.metres[0], figure.metres[1], 1) });
  return figure.kind === 'skidpad' ? t('{g} g на скідпеді', { g: span(figure.g[0], figure.g[1], 2) }) : '';
}

/** The car, the size and the road, as far as the test names them. */
function conditions({ car, size, road }: TyreTest): string {
  const at = road ? (road[0] === road[1] ? degrees(road[0]) : t('{from}…{to} °C', { from: num(road[0]), to: num(road[1]) })) : t('температури не вказано');
  return [car, size, at].filter(Boolean).join(', ');
}

export function sourceHtml({ source }: Pick<TyreTest, 'source'>): string {
  const { title, url } = TYRE_SOURCES[source] as { title: string; url: string | null };
  return url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(title)}</a>` : esc(title);
}

const linesHtml = (point: ChartPoint): string =>
  `${esc([frictionText(point), publishedText(point.test), conditions(point.test)].filter(Boolean).join('; '))}. ${sourceHtml(point.test)}`;

export const pointCardHtml = (point: ChartPoint): string => `<h3>${esc(TYRE_NAMES[point.test.type])}</h3><p>${linesHtml(point)}</p>`;

const pointItemHtml = (point: ChartPoint): string => `<li>${linesHtml(point)}</li>`;

/** The tests of the five types on this road, a list a type, for whoever does not reach a point of the chart with a pointer. */
export const testsHtml = (curves: readonly FrictionCurve[]): string =>
  curves
    .map(({ type, points }) => `<h4>${esc(TYRE_NAMES[type])}</h4>${points.length ? `<ul>${points.map(pointItemHtml).join('')}</ul>` : `<p class="ty-note">${t('Тестів із цифрами для цієї дороги не знайшлося: уся крива — оцінка.')}</p>`}`)
    .join('');
