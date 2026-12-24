// A figure of a build as the car builder writes it, the same in 'Performance', in the examples behind «?» and in the
// list of what a change did.

import type { CarMetric } from '../../car-designer/metrics.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { compareMetrics, type Effect } from '../../shared/sensitivity-core.ts';

export const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** A figure as the page writes it, with its unit; a dash where the model has nothing to say. */
export function valueText(m: CarMetric): string {
  if (!Number.isFinite(m.value)) return m.id === 'rearFirst' ? t('ніколи') : m.id === 'brakePedal' ? t('не дотисне') : '—';
  if (m.format === 'percent') return pctText(m);
  const unit = m.unit ? (/^(°(?!C)|%)/.test(m.unit) ? m.unit : ` ${m.unit}`) : '';
  return `${fmt(m.value, m.digits ?? 0)}${unit}`;
}

/**
 * What a change did, the biggest first. The comparison passes over a figure that only one side has, but a car that no
 * longer reaches 100 km/h within the minute the model gives a standing start (gearbox-designer/evaluate.ts) is the first
 * thing to say.
 */
export function changesOf(before: CarMetric[], after: CarMetric[]): Effect[] {
  const was = before.find((m) => m.id === 'zeroTo100');
  const now = after.find((m) => m.id === 'zeroTo100');
  const effects = compareMetrics(before, after);
  if (!was || !now || Number.isFinite(was.value) === Number.isFinite(now.value)) return effects;
  const text = (m: CarMetric): string => (Number.isFinite(m.value) ? valueText(m) : t('понад хвилину'));
  return [{ id: now.id, name: now.name, text: `${text(was)}→${text(now)}`, size: Infinity }, ...effects];
}

/** The figures carMetrics marks 'percent' are compared in percent, but each is shown in its own unit. */
function pctText(m: CarMetric): string {
  switch (m.id) {
    case 'braking':
      return t('{value} м', { value: fmt(m.value, 1) });
    case 'skidpad':
      return t('{value} g', { value: fmt(m.value, 2) });
    case 'rideF':
    case 'rideR':
      return t('{value} Гц', { value: fmt(m.value, 2) });
    case 'comfort':
      return t('{value} м/с²', { value: fmt(m.value, 2) });
    case 'gearboxLoad':
      return `${fmt(m.value * 100, 0)}%`;
    default:
      return fmt(m.value, 2);
  }
}
