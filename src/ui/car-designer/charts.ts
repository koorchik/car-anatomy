// The car builder's own chart, as an SVG string: the speed over the canonical lap against the distance, with the
// pinned build (A) pale under it, so the visitor sees where on the lap a change wins or loses. The traction chart is
// the gearbox designer's (src/ui/gearbox-designer/charts.ts), fed with the build's gearbox model.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { KMH_PER_MPS } from '../../shared/units.ts';
import type { LapTrace } from '../../vehicle/lap.ts';

const W = 320;
const H = 170;
const PAD = { l: 34, r: 10, t: 10, b: 24 };
/** Points of a line: a lap has thousands of samples, a 300 px wide line needs a few hundred. */
const POINTS = 400;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

const niceStep = (span: number, wanted: number): number => {
  const raw = span / Math.max(wanted, 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / pow;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * pow;
};

/** The speed line of a lap, km/h over km, thinned to POINTS samples. */
function line(lap: LapTrace, x: (km: number) => number, y: (kmh: number) => number): string {
  const n = lap.track.n;
  const every = Math.max(1, Math.floor(n / POINTS));
  let d = '';
  for (let i = 0; i < n; i += every) d += `${i ? 'L' : 'M'}${x((i * lap.track.ds) / 1000).toFixed(1)} ${y(lap.v[i]! * KMH_PER_MPS).toFixed(1)}`;
  return d;
}

/** Speed over the lap; `pinned` pale under it. */
export function lapSpeedSvg(now: LapTrace, pinned: LapTrace | null): string {
  const laps = [now, ...(pinned ? [pinned] : [])];
  const xMax = Math.max(...laps.map((l) => l.track.length / 1000));
  const vMax = Math.max(...laps.map((l) => l.v.reduce((m, v) => Math.max(m, v), 0) * KMH_PER_MPS)) * 1.05;
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const x = (km: number): number => PAD.l + (km / xMax) * plotW;
  const y = (kmh: number): number => PAD.t + plotH - (kmh / vMax) * plotH;
  const parts: string[] = [];
  const xs = niceStep(xMax, 5);
  const xDigits = xs < 1 ? 1 : 0;
  for (let v = 0; v <= xMax + 1e-9; v += xs) {
    parts.push(`<line class="grid-dash" x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${PAD.t}" y2="${y(0).toFixed(1)}" />`);
    parts.push(`<text class="chart-label" x="${x(v).toFixed(1)}" y="${H - 8}" text-anchor="middle">${num(v, xDigits)}</text>`);
  }
  const ys = niceStep(vMax, 4);
  for (let v = ys; v <= vMax + 1e-9; v += ys) {
    parts.push(`<line class="grid-dash" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" />`);
    parts.push(`<text class="chart-label" x="${PAD.l - 4}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${num(v)}</text>`);
  }
  parts.push(`<line class="axis" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" />`);
  parts.push(`<text class="chart-label" x="${W - PAD.r}" y="${PAD.t + 10}" text-anchor="end">${t('км/год')}</text>`);
  parts.push(`<text class="chart-label" x="${W - PAD.r}" y="${(y(0) - 4).toFixed(1)}" text-anchor="end">${t('км')}</text>`);
  const ghost = pinned ? `<path class="cd-lap-ghost" d="${line(pinned, x, y)}" />` : '';
  return `<svg viewBox="0 0 ${W} ${H}" class="cd-chart" role="img" aria-label="${t('Як змінюється швидкість на колі з відстанню від старту')}">${parts.join('')}${ghost}<path class="cd-lap-line" d="${line(now, x, y)}" /></svg>`;
}
