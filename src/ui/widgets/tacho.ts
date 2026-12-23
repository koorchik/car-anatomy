// Round tachometer. Scale and red zone come from the engine.

import { t } from '../../i18n/t.ts';

const SVG = 'http://www.w3.org/2000/svg';
const SWEEP_START = -135;
const SWEEP = 270;

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
};

const arc = (cx: number, cy: number, r: number, from: number, to: number): string => {
  const [x0, y0] = polar(cx, cy, r, from);
  const [x1, y1] = polar(cx, cy, r, to);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

export class Tacho {
  readonly element: SVGSVGElement;
  private needle!: SVGGElement;
  private readout!: SVGTextElement;
  private lamp!: SVGCircleElement;
  private maxRpm = 8000;
  private wearArc: SVGPathElement | null = null;
  private breakArc: SVGPathElement | null = null;
  /** Drawn once a car asks for them: every other tachometer stays as it is. */
  private shiftMarks: { up: SVGPathElement; down: SVGPathElement } | null = null;
  private readonly shiftAt = { up: Number.NaN, down: Number.NaN };
  private shown = -100;
  private shownText = '';

  constructor() {
    this.element = document.createElementNS(SVG, 'svg');
    this.element.setAttribute('viewBox', '0 0 200 200');
    this.element.setAttribute('class', 'tacho');
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', t('Тахометр'));
  }

  private add<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    parent.appendChild(el);
    return el;
  }

  configure(redline: number): void {
    const svg = this.element;
    svg.replaceChildren();
    // Scales above 10 000 would crowd the numerals; every engine here stays under that.
    this.maxRpm = Math.ceil((redline * 1.08) / 1000) * 1000;
    const cx = 100;
    const cy = 100;
    this.add(svg, 'circle', { cx, cy, r: 98, class: 'tacho-rim' });
    this.add(svg, 'circle', { cx, cy, r: 91, class: 'tacho-face' });
    const angleOf = (rpm: number): number => SWEEP_START + (rpm / this.maxRpm) * SWEEP;

    this.add(svg, 'path', { d: arc(cx, cy, 80, angleOf(redline), SWEEP_START + SWEEP), class: 'tacho-red' });
    this.wearArc = this.add(svg, 'path', { d: '', class: 'tacho-wear' });
    this.breakArc = this.add(svg, 'path', { d: '', class: 'tacho-break' });
    // Numbered marks stay readable however high the scale goes: every 1000, 2000 or 5000 rpm.
    const majorStep = this.maxRpm > 22000 ? 5000 : this.maxRpm > 11000 ? 2000 : 1000;
    const minorStep = majorStep / 2;
    for (let i = 0; i <= this.maxRpm / minorStep; i++) {
      const rpm = i * minorStep;
      const major = i % 2 === 0;
      const deg = angleOf(rpm);
      const [x0, y0] = polar(cx, cy, 87, deg);
      const [x1, y1] = polar(cx, cy, major ? 74 : 80, deg);
      this.add(svg, 'line', {
        x1: x0,
        y1: y0,
        x2: x1,
        y2: y1,
        class: `${major ? 'tick-major' : 'tick-minor'}${rpm >= redline ? ' tick-red' : ''}`,
      });
      if (major) {
        const [tx, ty] = polar(cx, cy, 62, deg);
        const text = this.add(svg, 'text', { x: tx, y: ty + 6, class: `tacho-num${rpm >= redline ? ' tick-red-text' : ''}`, 'text-anchor': 'middle' });
        text.textContent = String(rpm / 1000);
      }
    }
    this.shiftMarks = null;
    this.readout = this.add(svg, 'text', { x: cx, y: cy + 50, class: 'tacho-rpm', 'text-anchor': 'middle' });
    const unit = this.add(svg, 'text', { x: cx, y: cy + 64, class: 'tacho-unit', 'text-anchor': 'middle' });
    unit.textContent = t('об/хв');
    const scale = this.add(svg, 'text', { x: cx, y: cy - 28, class: 'tacho-unit', 'text-anchor': 'middle' });
    scale.textContent = '× 1000';
    this.lamp = this.add(svg, 'circle', { cx: cx, cy: cy + 74, r: 3.5, class: 'tacho-lamp' });

    this.needle = this.add(svg, 'g', { class: 'tacho-needle' });
    this.add(this.needle, 'path', { d: `M ${cx - 2.6} ${cy + 16} L ${cx - 0.8} ${cy - 84} L ${cx + 0.8} ${cy - 84} L ${cx + 2.6} ${cy + 16} Z`, class: 'needle-blade' });
    this.add(svg, 'circle', { cx, cy, r: 8.5, class: 'needle-hub' });
    // The readout is new, so its text is too: an engine already at rest would otherwise leave it blank.
    this.shown = -100;
    this.shownText = '';
    this.update(0, false);
  }

  /**
   * Adds what the parts can take to the usual dial, whose red zone starts at the rev limit.
   * Wear shows only below that limit, and breakage only where it fits on the scale.
   */
  setZones(safe: number, failure: number, cut: number): void {
    if (!this.wearArc || !this.breakArc) return;
    const angle = (rpm: number): number => SWEEP_START + (Math.min(rpm, this.maxRpm) / this.maxRpm) * SWEEP;
    const wearTo = Math.min(cut, failure);
    this.wearArc.setAttribute('d', safe < wearTo ? arc(100, 100, 80, angle(safe), angle(wearTo)) : '');
    this.breakArc.setAttribute('d', failure < this.maxRpm ? arc(100, 100, 80, angle(failure), angle(this.maxRpm)) : '');
  }

  /** A wedge at the top of the rim, its point to the middle, under the needle. */
  private shiftMark(way: string, half: number, height: number): SVGPathElement {
    const mark = this.add(this.element, 'path', { d: `M 100 ${5 + height} l ${-half} ${-height} h ${2 * half} Z`, class: `tacho-shift-${way}` });
    this.needle.before(mark);
    return mark;
  }

  /** Marks on the rim where the gearbox will shift up and down by itself, rpm; NaN for none. */
  setShift(up: number, down: number): void {
    // No scale yet, no marks on it.
    if (!this.needle || (!this.shiftMarks && Number.isNaN(up) && Number.isNaN(down))) return;
    if (this.shiftMarks && Object.is(up, this.shiftAt.up) && Object.is(down, this.shiftAt.down)) return;
    this.shiftAt.up = up;
    this.shiftAt.down = down;
    const marks = (this.shiftMarks ??= { down: this.shiftMark('down', 4, 12), up: this.shiftMark('up', 7, 17) });
    for (const [mark, rpm] of [[marks.up, up], [marks.down, down]] as const) {
      mark.setAttribute('visibility', Number.isNaN(rpm) ? 'hidden' : 'visible');
      if (!Number.isNaN(rpm)) mark.setAttribute('transform', `rotate(${(SWEEP_START + (Math.min(rpm, this.maxRpm) / this.maxRpm) * SWEEP).toFixed(1)} 100 100)`);
    }
  }

  update(rpm: number, limiter: boolean): void {
    // Small steps are skipped, but an engine at rest has its needle exactly at zero.
    if (Math.abs(rpm - this.shown) > 1 || (rpm === 0 && this.shown !== 0)) {
      const deg = SWEEP_START + (Math.min(rpm, this.maxRpm) / this.maxRpm) * SWEEP;
      this.needle.setAttribute('transform', `rotate(${deg.toFixed(2)} 100 100)`);
      this.shown = rpm;
    }
    const text = String(Math.round(rpm / 10) * 10);
    if (text !== this.shownText) {
      this.readout.textContent = text;
      this.shownText = text;
    }
    this.lamp.classList.toggle('on', limiter);
  }
}
