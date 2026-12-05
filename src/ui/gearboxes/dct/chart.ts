// The dual-clutch page's chart of one run: the torque on K1 and K2 (the odd side blue, the even amber) over the
// engine's speed with the speeds the old and the new gear would give it, the torque and inertia phases and the
// sleeves' work shaded, and a cursor at the time shown. The page draws it once per run and moves only the cursor.

import type { DctLabResult } from '../../../drivetrain/lab/dct-shift.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';

type Run = DctLabResult['run'];

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const W = 340;
const PANEL_H = 70;
const GAP = 20;
const PAD = { l: 44, r: 10, t: 16, b: 22 };
const H = PAD.t + 2 * PANEL_H + GAP + PAD.b;

/** The part of the run the page plays and draws, s: a little before the request to a little after the end. */
export function runWindow(run: Run): [number, number] {
  const end = Number.isNaN(run.endS) ? run.durationS : run.endS;
  return [Math.max(0, run.requestS - 0.15), Math.min(run.durationS, end + 0.3)];
}

/** The cursor's x for run time `at`, SVG units: the page moves the cursor (#gbd-cursor) each frame, not the chart. */
export function cursorX(run: Run, at: number): number {
  const [x0, x1] = runWindow(run);
  return PAD.l + ((Math.max(x0, Math.min(x1, at)) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
}

export function chartSvg(run: Run, at: number): string {
  const [x0, x1] = runWindow(run);
  const sx = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const from = Math.round(x0 / run.frameS);
  const to = Math.min(run.frames - 1, Math.round(x1 / run.frameS));
  const panel = (k: number, series: Array<{ values: Float32Array; cls: string }>, label: string, zero: boolean): string => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const { values } of series) {
      for (let i = from; i <= to; i++) {
        lo = Math.min(lo, values[i]!);
        hi = Math.max(hi, values[i]!);
      }
    }
    if (zero) lo = 0;
    const span = Math.max(hi - lo, 1e-6);
    if (!zero) lo -= 0.08 * span;
    hi += 0.08 * span;
    const top = PAD.t + k * (PANEL_H + GAP);
    const sy = (v: number) => top + PANEL_H - ((v - lo) / (hi - lo)) * PANEL_H;
    const paths = series.map(({ values, cls }) => {
      const d: string[] = [];
      for (let i = from; i <= to; i++) d.push(`${d.length ? 'L' : 'M'}${sx(i * run.frameS).toFixed(1)} ${sy(values[i]!).toFixed(1)}`);
      return `<path class="${cls}" d="${d.join('')}"/>`;
    });
    return `<rect class="sq-frame" x="${PAD.l}" y="${top}" width="${W - PAD.l - PAD.r}" height="${PANEL_H}"/>
      <text class="gba-lab-tick" x="${PAD.l - 4}" y="${(top + 9).toFixed(1)}" text-anchor="end">${num(hi > 100 ? Math.round(hi / 10) * 10 : hi)}</text>
      <text class="gba-lab-tick" x="${PAD.l - 4}" y="${(top + PANEL_H).toFixed(1)}" text-anchor="end">${num(lo > 100 ? Math.round(lo / 10) * 10 : lo)}</text>
      <text class="gba-lab-key" x="${PAD.l}" y="${(top - 4).toFixed(1)}">${label}</text>
      ${paths.join('')}`;
  };
  const shade = (span: [number, number] | null, cls: string) =>
    span ? `<rect class="${cls}" x="${sx(Math.max(x0, span[0])).toFixed(1)}" y="${PAD.t}" width="${Math.max(1, sx(Math.min(x1, span[1])) - sx(Math.max(x0, span[0]))).toFixed(1)}" height="${H - PAD.b - PAD.t}"/>` : '';
  const ticks: string[] = [];
  for (let v = Math.ceil(x0 * 10) / 10; v <= x1 + 1e-9; v += 0.1) ticks.push(`<text class="gba-lab-tick" x="${sx(v).toFixed(1)}" y="${H - PAD.b + 13}" text-anchor="middle">${num(v, 1)}</text>`);
  const x = cursorX(run, at).toFixed(1);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Моменти зчеплень і оберти двигуна під час перемикання')}">
    ${shade(run.selectPhase, 'gbd-select')}
    ${shade(run.torquePhase, 'sq-torque')}
    ${shade(run.inertiaPhase, 'sq-inertia')}
    ${panel(0, [{ values: run.clutchNm[0], cls: 'gbd-k1' }, { values: run.clutchNm[1], cls: 'gbd-k2' }], t('момент зчеплень, Н·м'), true)}
    ${panel(1, [{ values: run.oldSyncRpm, cls: 'gbd-sync' }, { values: run.newSyncRpm, cls: 'gbd-sync' }, { values: run.engineRpm, cls: 'gbd-rpm' }], t('оберти, об/хв'), false)}
    ${ticks.join('')}
    <text class="gba-lab-tick" x="${W - PAD.r}" y="${H - 2}" text-anchor="end">${t('с')}</text>
    <line class="sq-cursor" id="gbd-cursor" x1="${x}" x2="${x}" y1="${PAD.t}" y2="${H - PAD.b}"/>
  </svg>`;
}
