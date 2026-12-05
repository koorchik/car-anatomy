// The run's chart: engine revs and the control's target (left scale, rpm) and road speed (right scale, km/h) against
// time, with a cursor at the moment shown. Plain SVG built from the samples computed so far.

import type { CvtSample } from '../../../drivetrain/cvt-runs.ts';
import { t } from '../../../i18n/t.ts';

const W = 320;
const H = 170;
const PAD = { l: 30, r: 30, t: 20, b: 22 };
export const CHART_RPM_MAX = 7000;
export const CHART_KMH_MAX = 200;


/** The chart for `samples` over a run of `seconds`, with the cursor at time `at`. */
export function chartSvg(samples: readonly CvtSample[], seconds: number, at: number): string {
  const x = (time: number) => PAD.l + ((time + 0) / seconds) * (W - PAD.l - PAD.r);
  const yRpm = (rpm: number) => H - PAD.b - (Math.min(rpm, CHART_RPM_MAX) / CHART_RPM_MAX) * (H - PAD.t - PAD.b);
  const yKmh = (kmh: number) => H - PAD.b - (Math.min(kmh, CHART_KMH_MAX) / CHART_KMH_MAX) * (H - PAD.t - PAD.b);
  const shown = samples.filter((s) => s.t >= 0);
  const line = (f: (s: CvtSample) => string) => shown.map((s, i) => `${i ? 'L' : 'M'}${x(s.t).toFixed(1)},${f(s)}`).join('');
  const grid: string[] = [];
  for (let r = 0; r <= CHART_RPM_MAX; r += 1000) grid.push(`<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${yRpm(r)}" y2="${yRpm(r)}" class="grid"/><text x="${PAD.l - 4}" y="${yRpm(r) + 3}" class="axis l">${r / 1000}</text>`);
  for (let k = 0; k <= CHART_KMH_MAX; k += 50) grid.push(`<text x="${W - PAD.r + 4}" y="${yKmh(k) + 3}" class="axis r">${k}</text>`);
  for (let s = 0; s <= seconds; s += 5) grid.push(`<text x="${x(s)}" y="${H - 6}" class="axis c">${s}</text>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Оберти й швидкість у часі')}">
    ${grid.join('')}
    <text x="2" y="10" class="axis unit">${t('×1000 об/хв')}</text>
    <text x="${W - 2}" y="10" class="axis unit r2">${t('км/год')}</text>
    <path d="${line((s) => yRpm(s.targetRpm).toFixed(1))}" class="target"/>
    <path d="${line((s) => yRpm(s.rpm).toFixed(1))}" class="rpm"/>
    <path d="${line((s) => yKmh(s.kmh).toFixed(1))}" class="speed"/>
    <line x1="${x(Math.max(0, at))}" x2="${x(Math.max(0, at))}" y1="${PAD.t}" y2="${H - PAD.b}" class="cursor"/>
  </svg>`;
}
