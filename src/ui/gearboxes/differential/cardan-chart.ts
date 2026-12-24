// The chart beside the Cardan bench (demonstration 17): the output's speed over the input's through one turn of the
// input, from the same joints' kinematics the 3D turns its shafts by (benchPose), with the intermediate shaft dashed
// where there are two joints, and a dot where the input stands now.

import { benchPose } from '../../../drivetrain/propshaft-pose.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { BenchMode } from '../../../scene/gearbox/cardan-bench-model.ts';
import { Radians } from '../../../shared/units.ts';

const W = 300;
const H = 170;
const PAD = { l: 40, r: 8, t: 10, b: 26 };
const SAMPLES = 120;
const TAU = Math.PI * 2;
const num = (v: number, digits: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Speeds per unit input speed at input angle theta: the output's, and the intermediate shaft's when there is one. */
export function benchSpeeds(mode: BenchMode, beta: number, theta: number): { output: number; middle: number | null } {
  if (mode === 'cv') return { output: 1, middle: null };
  const joints = mode === 'single' ? 1 : 2;
  const pose = benchPose(Radians(beta), joints, Radians(mode === 'double-90' ? Math.PI / 2 : 0), Radians(theta));
  return { output: pose.speeds[joints]!, middle: joints === 2 ? pose.speeds[1]! : null };
}

export function cardanChartSvg(mode: BenchMode, beta: number, theta: number): string {
  const out: number[] = [];
  const mid: number[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const s = benchSpeeds(mode, beta, (i / SAMPLES) * TAU);
    out.push(s.output);
    if (s.middle !== null) mid.push(s.middle);
  }
  const all = [...out, ...mid, 1];
  const spread = Math.max(0.02, ...all.map((v) => Math.abs(v - 1)));
  const lo = 1 - spread * 1.1;
  const hi = 1 + spread * 1.1;
  const x = (i: number) => PAD.l + (i / SAMPLES) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * (H - PAD.t - PAD.b);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const now = ((theta % TAU) + TAU) % TAU;
  const s = benchSpeeds(mode, beta, now);
  const nx = PAD.l + (now / TAU) * (W - PAD.l - PAD.r);
  const ticks = [lo + 0.05 * (hi - lo), 1, hi - 0.05 * (hi - lo)];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Відношення швидкості виходу до швидкості входу за оберт')}">
    <line x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(1)}" y2="${y(1)}" class="gbd-chart-axis" />
    ${ticks.map((v) => `<text x="${PAD.l - 4}" y="${y(v) + 4}" text-anchor="end" class="gbd-chart-tick">${num(v, 3)}</text>`).join('')}
    ${[0, 90, 180, 270, 360].map((d) => `<text x="${PAD.l + (d / 360) * (W - PAD.l - PAD.r)}" y="${H - 8}" text-anchor="middle" class="gbd-chart-tick">${d}°</text>`).join('')}
    ${mid.length ? `<path d="${path(mid)}" class="gbd-chart-mid" />` : ''}
    <path d="${path(out)}" class="gbd-chart-out" />
    <circle cx="${nx.toFixed(1)}" cy="${y(s.output).toFixed(1)}" r="4" class="gbd-chart-dot" />
  </svg>`;
}
