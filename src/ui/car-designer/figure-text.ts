// A figure of a build as the car builder writes it, the same in 'Performance' and in the examples behind «?».

import type { CarMetric } from '../../car-designer/metrics.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';

export const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** A figure as the page writes it, with its unit; a dash where the model has nothing to say. */
export function valueText(m: CarMetric): string {
  if (!Number.isFinite(m.value)) return '—';
  if (m.format === 'percent') return pctText(m);
  const unit = m.unit ? (/^[°%]/.test(m.unit) ? m.unit : ` ${m.unit}`) : '';
  return `${fmt(m.value, m.digits ?? 0)}${unit}`;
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
