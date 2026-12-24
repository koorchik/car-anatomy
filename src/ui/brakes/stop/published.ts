// What others measured, beside a lane: the stops made under its very conditions with who made them, or in a word why
// there is none to show. Pure, so the tests read what the page writes.

import type { MeasuredStop } from '../../../brakes/record.ts';
import type { Kmh } from '../../../brakes/units.ts';
import { brakesOf } from '../../../data/brake-records.ts';
import { t } from '../../../i18n/t.ts';
import { sourceLinks } from '../../source-links.ts';
import { esc, num } from '../words.ts';
import { measuredFor, ownTyre, type Lane } from './comparison.ts';
import { tyreName } from './words.ts';
import type { BodyCarId } from '../../../data/ids.ts';

const metres = (m: MeasuredStop): string => t('{m} м', { m: num(m.metres, 1) });

/** What sets the stop apart: the mean of a row is not one stop, and a cold one says so. */
const which = (m: MeasuredStop): string[] => [...(m.stop === 'mean' ? [t('середнє кількох гальмувань')] : m.stop === 'cold' ? [t('холодні гальма')] : []), ...(m.tyres === null ? [t('шини не вказано')] : [])];

/** The tyres the tester drove on, by the site's kind of them and by their own name; the source may keep silent. */
const tyresOfTest = (car: BodyCarId, m: MeasuredStop): string =>
  m.tyres === null ? t('шини не вказано') : t('шини {kind}, {tyres}', { kind: tyreName(m.kind ?? ownTyre(car)).toLowerCase(), tyres: esc(m.tyres) });

const byline = (m: MeasuredStop): string => (m.source ? sourceLinks([m.source]) : esc(m.by ?? ''));

/** The left panel's line, with the sources as links. */
export function publishedHtml(lane: Lane, speedKmh: Kmh): string {
  const found = measuredFor(lane, speedKmh);
  if (found.length) {
    const list = found.map((m) => `${metres(m)} (${[...which(m), byline(m)].filter(Boolean).join(', ')})`).join('; ');
    return t('Замір гальмування: {list}', { list });
  }
  const { measured } = brakesOf(lane.car)!;
  if (!measured.length) return t('без заводської цифри');
  const m = measured[0]!;
  return t('Замір є для інших умов: {m}, {v}–0 км/год на сухому, {tyres} ({by})', { v: num(m.fromKmh), m: metres(m), tyres: tyresOfTest(lane.car, m), by: byline(m) });
}

/** The few words the picture has room for. */
export function publishedShort(lane: Lane, speedKmh: Kmh): string {
  const [m] = measuredFor(lane, speedKmh);
  if (m) return t('замір {m}', { m: metres(m) });
  return brakesOf(lane.car)!.measured.length ? '' : t('без заводської цифри');
}
