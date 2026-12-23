// The dash of the scene 'Regeneration': the column of the deceleration in its two parts, the motors' below and the pads'
// on it, against the dashed line of what was asked, and the same over the time of the stop, bright up to the moment
// shown. A click, a drag or the arrow keys on it move the moment. The colours are the ones of the balls and the arrows
// over the car (BRAKING_SHARE).

import { t } from '../../i18n/t.ts';
import { BRAKING_SHARE } from '../../scene/palette.ts';
import type { Handover, RegenCurves } from './regen-figures.ts';
import { esc, inG, num } from './words.ts';

/** The drawing's pixels. The column and the chart share their height and their scale, so their tops are level. */
const H = 168;
const BASE = 146;
const TOP = 16;
const GAUGE = { w: 128, left: 8, bar: 46 } as const;
const CHART = { w: 470, left: 38, right: 10 } as const;
const r1 = (v: number): string => String(Math.round(v * 10) / 10);

/** The scale's end, g: a round figure over what is asked. */
export const scaleTop = (askG: number): number => Math.max(0.2, Math.ceil(askG * 1.15 * 10 - 1e-9) / 10);

const inks = `--m:${BRAKING_SHARE.motor};--f:${BRAKING_SHARE.friction}`;

export const regenGaugeHtml = (): string => `<section class="dash-col brk-regen-gauge-col"><svg class="brk-regen-svg" id="brk-regen-gauge" style="${inks}" viewBox="0 0 ${GAUGE.w} ${H}" role="img" aria-label="${esc(t('Скільки сповільнення дають мотори, а скільки колодки'))}">
      <rect class="brk-r-well" x="${GAUGE.left}" y="${TOP}" width="${GAUGE.bar}" height="${BASE - TOP}"/>
      <rect class="brk-r-motor" id="brk-r-motor" x="${GAUGE.left}" width="${GAUGE.bar}"/>
      <rect class="brk-r-friction" id="brk-r-friction" x="${GAUGE.left}" width="${GAUGE.bar}"/>
      <path class="brk-r-asked" id="brk-r-asked"/>
      <text class="brk-r-name" x="${GAUGE.left + GAUGE.bar + 10}" y="${TOP + 22}">${t('колодки')}</text>
      <text class="brk-r-value" id="brk-r-friction-g" x="${GAUGE.left + GAUGE.bar + 10}" y="${TOP + 42}"></text>
      <text class="brk-r-name" x="${GAUGE.left + GAUGE.bar + 10}" y="${BASE - 26}">${t('мотори')}</text>
      <text class="brk-r-value" id="brk-r-motor-g" x="${GAUGE.left + GAUGE.bar + 10}" y="${BASE - 6}"></text>
      <text class="brk-r-name" x="${GAUGE.left}" y="${H - 5}">${t('сповільнення')}</text>
    </svg></section>`;

export const regenChartHtml = (): string => `<section class="dash-col brk-regen-chart-col"><div class="brk-regen-chart"><svg class="brk-regen-svg" id="brk-regen-chart" style="${inks}" viewBox="0 0 ${CHART.w} ${H}" aria-hidden="true">
      <defs><clipPath id="brk-r-past"><rect id="brk-r-past-box" x="0" y="0" width="0" height="${H}"/></clipPath></defs>
      <g id="brk-r-back"></g>
      <g class="brk-r-to-come" id="brk-r-to-come"></g>
      <g clip-path="url(#brk-r-past)" id="brk-r-done"></g>
      <g id="brk-r-front"></g>
      <path class="brk-r-cursor" id="brk-r-cursor"/>
    </svg><input type="range" class="brk-regen-seek" id="brk-r-seek" min="0" max="1" step="0.01" value="0" aria-label="${esc(t('Мить гальмування'))}" /></div></section>`;

export class RegenChart {
  private readonly part: Record<'motor' | 'friction' | 'asked' | 'motorG' | 'frictionG' | 'pastBox' | 'back' | 'toCome' | 'done' | 'front' | 'cursor', SVGElement>;
  private readonly seek: HTMLInputElement;
  private top = 0.3;
  private seconds = 0;

  /** Works the markup of the two inside `root`; `seek` is called with the moment the visitor chose, s. */
  constructor(root: ParentNode, seek: (t: number) => void) {
    const el = (id: string): SVGElement => root.querySelector(`#brk-r-${id}`)!;
    this.part = {
      motor: el('motor'), friction: el('friction'), asked: el('asked'), motorG: el('motor-g'), frictionG: el('friction-g'),
      pastBox: el('past-box'), back: el('back'), toCome: el('to-come'), done: el('done'), front: el('front'), cursor: el('cursor'),
    };
    this.seek = root.querySelector<HTMLInputElement>('#brk-r-seek')!;
    this.seek.addEventListener('input', () => seek(Number(this.seek.value)));
  }

  private y(g: number): number {
    return BASE - (Math.min(g, this.top) / this.top) * (BASE - TOP);
  }

  private x(at: number): number {
    return CHART.left + (at / (this.seconds || 1)) * (CHART.w - CHART.left - CHART.right);
  }

  /** The curves of a record; the parts of two records with one asking stand on one scale. */
  draw(c: RegenCurves, askG: number, handover: Handover | null): void {
    this.top = scaleTop(askG);
    this.seconds = c.seconds;
    this.seek.max = String(c.seconds);
    const line = (values: readonly number[], back = false): string => {
      const points = values.map((v, i) => `${r1(this.x(c.t[i]!))} ${r1(this.y(v))}`);
      return (back ? points.reverse() : points).join('L');
    };
    const sum = c.motor.map((m, i) => m + c.friction[i]!);
    const zero = `L${r1(this.x(c.seconds))} ${BASE}L${CHART.left} ${BASE}Z`;
    const areas = `<path class="brk-r-motor" d="M${line(c.motor)}${zero}"/><path class="brk-r-friction" d="M${line(sum)}L${line(c.motor, true)}Z"/>`;
    this.part.toCome.innerHTML = this.part.done.innerHTML = areas;

    const stepS = [1, 2, 5, 10, 20].find((s) => c.seconds / s <= 8) ?? 30;
    const ticks = Array.from({ length: Math.floor(c.seconds / stepS) + 1 }, (_, i) => i * stepS);
    const half = this.top / 2;
    const band = handover
      ? `<rect class="brk-r-band" x="${r1(this.x(handover.from))}" y="${TOP}" width="${r1(this.x(handover.to) - this.x(handover.from))}" height="${BASE - TOP}"/>`
      : '';
    this.part.back.innerHTML = `${[half, this.top].map((g) => `<path class="brk-r-grid" d="M${CHART.left} ${r1(this.y(g))}H${CHART.w - CHART.right}"/>`).join('')}${band}`;
    // Its name stands left of the band, or right of it in a stop too short for that.
    const bandText = handover ? `<text class="brk-r-name brk-r-halo" x="${r1(Math.max(CHART.left + 4, this.x(handover.from) - 6))}" y="${TOP - 4}" text-anchor="${this.x(handover.from) > 180 ? 'end' : 'start'}">${t('мотори передають роботу')} →</text>` : '';
    this.part.front.innerHTML = `<path class="brk-r-asked" d="M${line(c.asked)}"/>
      <path class="brk-r-axis" d="M${CHART.left} ${TOP}V${BASE}H${CHART.w - CHART.right}"/>
      ${[half, this.top].map((g) => `<text class="brk-r-num" x="${CHART.left - 5}" y="${r1(this.y(g) + 4)}" text-anchor="end">${num(g, g * 10 === Math.round(g * 10) ? 1 : 2)}</text>`).join('')}
      ${ticks.map((s) => `<text class="brk-r-num" x="${r1(this.x(s))}" y="${H - 5}" text-anchor="middle">${s === 0 ? t('0 с') : num(s)}</text>`).join('')}${bandText}`;
  }

  /** The moment shown, s, and the two parts of the braking at it, g; null while nobody brakes yet. */
  move(at: number | null, motorG: number, frictionG: number, askedG: number): void {
    const { part } = this;
    const motor = Math.max(0, motorG);
    const friction = Math.max(0, frictionG);
    const [low, high] = [this.y(motor), this.y(motor + friction)];
    part.motor.setAttribute('y', r1(low));
    part.motor.setAttribute('height', r1(BASE - low));
    part.friction.setAttribute('y', r1(high));
    part.friction.setAttribute('height', r1(low - high));
    const asked = r1(this.y(askedG));
    part.asked.setAttribute('d', `M${GAUGE.left - 6} ${asked}H${GAUGE.left + GAUGE.bar + 6}`);
    write(part.motorG, inG(motor));
    write(part.frictionG, inG(friction));
    const x = r1(this.x(at ?? 0));
    part.pastBox.setAttribute('width', x);
    part.cursor.setAttribute('d', at === null ? '' : `M${x} ${TOP - 4}V${BASE}`);
    const value = (at ?? 0).toFixed(2);
    if (this.seek.value !== value) this.seek.value = value;
  }
}

const write = (el: SVGElement, text: string): void => {
  if (el.textContent !== text) el.textContent = text;
};
