// A small chart of a few speeds over time for a demonstration's card (the dual-mass flywheel's, stage K18a): lines on one
// scale around a centre value, a grid, the time along the bottom and a legend under it. Static SVG, sized by the card;
// the card is light, so the lines are dark and the one that matters is the warm one.

import { numberLocale } from '../../i18n/locale.ts';

export type TraceTone = 'main' | 'second' | 'faint';

export interface TraceLine {
  label: string;
  tone: TraceTone;
  /** Values at the chart's times. */
  values: number[];
}

export interface TraceChart {
  /** Sample times, s. */
  t: number[];
  lines: TraceLine[];
  /** The scale's middle and half its height, in the values' units. */
  centre: number;
  half: number;
  /** Unit of the values, as shown beside the scale, and of the time axis. */
  unit: string;
  timeUnit: string;
  /** A line under the chart: where the numbers come from. */
  note?: string;
}

const W = 400;
const H = 104;
const LEFT = 34;
const RIGHT = 6;
const TOP = 6;
const BOTTOM = 18;

/** A label; a step's rounding just below zero is shown as 0, not −0. */
const fmt = (v: number): string => (Math.abs(v) < 0.5 ? 0 : v).toLocaleString(numberLocale, { maximumFractionDigits: 0 });

/** A round step for an axis over `span`, about `wanted` steps. */
const niceStep = (span: number, wanted: number): number => {
  const raw = span / Math.max(wanted, 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / pow;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * pow;
};

const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function traceChartHtml(c: TraceChart): string {
  const t0 = c.t[0] ?? 0;
  const span = Math.max((c.t.at(-1) ?? 1) - t0, 1e-6);
  const x = (t: number): number => LEFT + ((t - t0) / span) * (W - LEFT - RIGHT);
  const y = (v: number): number => TOP + (1 - (v - (c.centre - c.half)) / (2 * c.half)) * (H - TOP - BOTTOM);
  const parts: string[] = [];
  const yStep = niceStep(2 * c.half, 4);
  for (let v = Math.ceil((c.centre - c.half) / yStep) * yStep; v <= c.centre + c.half + 1e-9; v += yStep) {
    parts.push(`<line class="gbx-trace-grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`);
    parts.push(`<text class="gbx-trace-label" x="${LEFT - 4}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`);
  }
  const ms = span * 1000;
  const xStep = niceStep(ms, 5);
  for (let v = 0; v <= ms + 1e-9; v += xStep) {
    const px = x(t0 + v / 1000);
    parts.push(`<text class="gbx-trace-label" x="${px.toFixed(1)}" y="${H - 4}" text-anchor="middle">${fmt(v)}</text>`);
  }
  // The units in the corners the labels leave free: the scale's under it, the time's after the last tick.
  parts.push(`<text class="gbx-trace-label" x="2" y="${H - 4}">${escape(c.unit)}</text>`);
  parts.push(`<text class="gbx-trace-label" x="${W - RIGHT}" y="${H - 4}" text-anchor="end">${escape(c.timeUnit)}</text>`);
  const lo = c.centre - c.half;
  const hi = c.centre + c.half;
  for (const line of c.lines) {
    const points = line.values.map((v, i) => `${x(c.t[i]!).toFixed(1)},${y(Math.min(hi, Math.max(lo, v))).toFixed(1)}`).join(' ');
    parts.push(`<polyline class="gbx-trace gbx-trace-${line.tone}" points="${points}"/>`);
  }
  const legend = c.lines.map((l) => `<span class="gbx-trace-key gbx-trace-key-${l.tone}">${escape(l.label)}</span>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escape(c.lines.map((l) => l.label).join(', '))}">${parts.join('')}</svg>
    <p class="gbx-trace-legend">${legend}</p>${c.note ? `
    <p class="gbx-trace-note">${escape(c.note)}</p>` : ''}`;
}
