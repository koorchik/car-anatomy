// The figures of a design as the brake designer writes them (stage B8c): the rows of the table, the changes under a
// control and their colour. The changes themselves are the model's (src/brake-designer/sensitivity.ts), told in the words
// every designer shares. Pure.

import type { BrakePerformance } from '../../../brake-designer/evaluate.ts';
import { brakeMetrics, METRIC_IDS, type MetricId } from '../../../brake-designer/sensitivity.ts';
import { compareMetrics, type Effect, type Metric } from '../../../shared/sensitivity-core.ts';
import { esc } from '../words.ts';
import { METRIC_WORDS, METRICS, metricText, noMetric } from './words.ts';

export const metricsOf = (p: BrakePerformance): Metric[] => brakeMetrics(p, METRIC_WORDS);

/** Good, bad or neither, for the colour of a figure that went from one value to another. */
export function tone(id: MetricId, from: number, to: number): 'better' | 'worse' | null {
  const { more } = METRICS[id];
  // A design whose rear never locks first has no such point, which is the best there is.
  if (id === 'critical' && Number.isNaN(from) !== Number.isNaN(to)) return Number.isNaN(to) ? 'better' : 'worse';
  return more === null || from === to || Number.isNaN(from) || Number.isNaN(to) ? null : to > from === more ? 'better' : 'worse';
}

const toneAttr = (id: MetricId, before: readonly Metric[], after: readonly Metric[]): string => {
  const at = (list: readonly Metric[]): number => list.find((m) => m.id === id)?.value ?? Number.NaN;
  return tone(id, at(before), at(after)) ?? '';
};

/** The changes a control made, biggest first: markup. */
export const effectsHtml = (effects: readonly Effect[], before: readonly Metric[], after: readonly Metric[] | null, limit = 5): string =>
  `<ul class="bkd-effects">${effects
    .slice(0, limit)
    .map((e) => `<li><span>${esc(e.name)}</span> <b data-tone="${after ? toneAttr(e.id as MetricId, before, after) : ''}">${esc(e.text)}</b></li>`)
    .join('')}</ul>`;

export interface FigureRow {
  id: MetricId;
  name: string;
  now: string;
  /** The compared design's; null without one. */
  was: string | null;
  tone: 'better' | 'worse' | null;
  main: boolean;
}

/** The table's rows, every figure of the model in its order. */
export function figureRows(now: readonly Metric[], was: readonly Metric[] | null): FigureRow[] {
  const text = (id: MetricId, list: readonly Metric[]): string => {
    const value = shownValue(id, list);
    return Number.isNaN(value) ? noMetric(id) : metricText(id, value);
  };
  const moved = new Set(was ? compareMetrics([...was], [...now]).map((e) => e.id) : []);
  return METRIC_IDS.map((id) => {
    const [a, b] = [shownValue(id, now), was ? shownValue(id, was) : Number.NaN];
    const differs = was !== null && (moved.has(id) || Number.isNaN(a) !== Number.isNaN(b));
    return { id, name: METRICS[id].name(), now: text(id, now), was: was && text(id, was), tone: differs ? tone(id, b, a) : null, main: METRICS[id].main === true };
  });
}

const shownValue = (id: MetricId, list: readonly Metric[]): number => list.find((m) => m.id === id)!.value;
