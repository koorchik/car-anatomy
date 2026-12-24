// A small rev counter with the gear in its middle and a mark where the gearbox will shift up: two of them stand side by
// side for the same pedal in two modes (pedal-pair.ts). SVG, its angles as the big tachometer's (widgets/tacho.ts).

const SVG = 'http://www.w3.org/2000/svg';
const FROM = -135;
const SWEEP = 270;
const C = 50;
const R = 44;

const at = (r: number, deg: number): string => {
  const a = (deg * Math.PI) / 180;
  return `${(C + r * Math.sin(a)).toFixed(2)} ${(C - r * Math.cos(a)).toFixed(2)}`;
};
const arc = (r: number, from: number, to: number): string => `M ${at(r, from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(r, to)}`;

export class ModeGauge {
  readonly element: SVGSVGElement;
  private readonly needle: SVGElement;
  private readonly mark: SVGElement;
  private readonly gearText: SVGElement;
  private readonly rpmText: SVGElement;
  private maxRpm = 8000;
  private shown = { needle: '', mark: '', gear: '', rpm: '' };

  constructor() {
    this.element = document.createElementNS(SVG, 'svg');
    this.element.setAttribute('viewBox', '0 0 100 92');
    this.element.setAttribute('class', 'dmg');
    this.element.setAttribute('aria-hidden', 'true');
    this.element.innerHTML = `<path class="dmg-scale" d="${arc(R, FROM, FROM + SWEEP)}"/><path class="dmg-red"/><g class="dmg-ticks"></g>
      <path class="dmg-mark" d="M ${C} ${C - R - 5} l 4.5 -0 l -4.5 12 l -4.5 -12 Z"/>
      <path class="dmg-needle" d="M ${C - 1.6} ${C - 21} L ${C - 0.7} ${C - R + 2} L ${C + 0.7} ${C - R + 2} L ${C + 1.6} ${C - 21} Z"/>
      <text class="dmg-gear" x="${C}" y="${C + 9}" text-anchor="middle"></text><text class="dmg-rpm" x="${C}" y="${C + 34}" text-anchor="middle"></text>`;
    const part = (name: string): SVGElement => this.element.querySelector<SVGElement>(`.dmg-${name}`)!;
    this.needle = part('needle');
    this.mark = part('mark');
    this.gearText = part('gear');
    this.rpmText = part('rpm');
  }

  private angle(rpm: number): number {
    return FROM + (Math.min(Math.max(rpm, 0), this.maxRpm) / this.maxRpm) * SWEEP;
  }

  /** The scale of an engine whose rev limit is `redline`, rpm. */
  configure(redline: number): void {
    this.maxRpm = Math.ceil((redline * 1.08) / 1000) * 1000;
    this.element.querySelector('.dmg-red')!.setAttribute('d', arc(R, this.angle(redline), FROM + SWEEP));
    let ticks = '';
    for (let rpm = 0; rpm <= this.maxRpm; rpm += 1000) ticks += `<path d="M ${at(R - 6, this.angle(rpm))} L ${at(R, this.angle(rpm))}"/>`;
    this.element.querySelector('.dmg-ticks')!.innerHTML = ticks;
    this.shown = { needle: '', mark: '', gear: '', rpm: '' };
  }

  /** `markRpm`: where the box shifts up out of this gear, NaN for a gear it stays in. */
  update(rpm: number, gear: string, markRpm: number, rpmText: string): void {
    const { shown } = this;
    const needle = `rotate(${this.angle(rpm).toFixed(1)} ${C} ${C})`;
    if (needle !== shown.needle) this.needle.setAttribute('transform', (shown.needle = needle));
    const mark = Number.isNaN(markRpm) ? '' : `rotate(${this.angle(markRpm).toFixed(1)} ${C} ${C})`;
    if (mark !== shown.mark) {
      shown.mark = mark;
      if (mark) this.mark.setAttribute('transform', mark);
    }
    this.mark.toggleAttribute('hidden', !mark);
    if (gear !== shown.gear) this.gearText.textContent = shown.gear = gear;
    if (rpmText !== shown.rpm) this.rpmText.textContent = shown.rpm = rpmText;
  }
}
