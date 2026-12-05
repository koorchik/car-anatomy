// The ride's chart: engine revs (left scale, rpm) and road speed (right scale, km/h) over the last seconds, with the
// ignition cuts shaded and each gear's number where it began. Plain SVG built from the page's recent samples.

import type { BikeSample } from '../../../drivetrain/bike-runs.ts';
import { t } from '../../../i18n/t.ts';

const W = 320;
const H = 170;
/** The top pad holds two rows: the scales' units, and below them the gear numbers. */
const PAD = { l: 30, r: 30, t: 30, b: 22 };
export const SEQ_CHART_KMH_MAX = 120;

/** The chart of `samples` (oldest first) over the `seconds` up to the last one; revs to `rpmMax`. */
export function rideChartSvg(samples: readonly BikeSample[], seconds: number, rpmMax: number): string {
  const end = samples.length ? samples[samples.length - 1]!.t : 0;
  const start = Math.max(0, end - seconds);
  const span = Math.max(seconds, 1e-6);
  const x = (time: number) => PAD.l + ((time - start) / span) * (W - PAD.l - PAD.r);
  const yRpm = (rpm: number) => H - PAD.b - (Math.min(rpm, rpmMax) / rpmMax) * (H - PAD.t - PAD.b);
  const yKmh = (kmh: number) => H - PAD.b - (Math.min(kmh, SEQ_CHART_KMH_MAX) / SEQ_CHART_KMH_MAX) * (H - PAD.t - PAD.b);
  const shown = samples.filter((s) => s.t >= start);
  const line = (f: (s: BikeSample) => number) => shown.map((s, i) => `${i ? 'L' : 'M'}${x(s.t).toFixed(1)},${f(s).toFixed(1)}`).join('');
  const parts: string[] = [];
  for (let r = 0; r <= rpmMax; r += 2000) parts.push(`<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${yRpm(r)}" y2="${yRpm(r)}" class="grid"/><text x="${PAD.l - 4}" y="${yRpm(r) + 3}" class="axis l">${r / 1000}</text>`);
  for (let k = 0; k <= SEQ_CHART_KMH_MAX; k += 40) parts.push(`<text x="${W - PAD.r + 4}" y="${yKmh(k) + 3}" class="axis r">${k}</text>`);
  // Cut bands and gear labels.
  let cutFrom: number | null = null;
  let gear = '';
  for (const s of shown) {
    if (s.cut && cutFrom === null) cutFrom = s.t;
    if (!s.cut && cutFrom !== null) {
      parts.push(`<rect x="${x(cutFrom).toFixed(1)}" y="${PAD.t}" width="${Math.max(1.5, x(s.t) - x(cutFrom)).toFixed(1)}" height="${H - PAD.t - PAD.b}" class="cut"/>`);
      cutFrom = null;
    }
    if (s.gear !== gear && s.gear !== 'N') parts.push(`<text x="${(x(s.t) + 2).toFixed(1)}" y="${PAD.t - 5}" class="axis gear">${s.gear}</text>`);
    gear = s.gear;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Оберти й швидкість у часі')}">
    ${parts.join('')}
    <text x="2" y="10" class="axis unit">${t('×1000 об/хв')}</text>
    <text x="${W - 2}" y="10" class="axis unit r2">${t('км/год')}</text>
    <path d="${line((s) => yRpm(s.rpm))}" class="rpm"/>
    <path d="${line((s) => yKmh(s.kmh))}" class="speed"/>
  </svg>`;
}
