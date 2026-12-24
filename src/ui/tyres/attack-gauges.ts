// The four wheels beside the scene: each tread's temperature on a scale with its type's working window, and the pressure
// in the tyre now. As the car is seen from above, its front up. A phone has the same four in its dash, for its left
// panel is closed; both are drawn from one moment.

import { t } from '../../i18n/t.ts';
import type { BarGauge, Celsius } from '../../shared/units.ts';
import { treadMarks, treadState, type TreadMarks, type TreadState } from '../../tyres/warmth.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { AttackMoment } from './attack-moment.ts';
import { stateText } from './attack-says.ts';
import { num } from './words.ts';

/** The scale shows this much beyond its outer marks, so that a needle past them is still on it, °C. */
const BEYOND = 12;

export const wheelNames = (): readonly string[] => [t('Переднє ліве'), t('Переднє праве'), t('Заднє ліве'), t('Заднє праве')];

export const gaugesHtml = (): string => `<div class="tya-wheels">${wheelNames()
  .map((name, wheel) => `<div class="tya-wheel" data-wheel="${wheel}" role="group" aria-label="${name}"><span class="tya-name">${name}</span><b class="tya-tread"></b><small class="tya-state"></small><span class="tya-scale" aria-hidden="true"><i class="tya-window"></i><i class="tya-needle"></i></span><span class="tya-bar"></span></div>`)
  .join('')}</div>`;

interface Wheel {
  readonly el: HTMLElement;
  readonly tread: HTMLElement;
  readonly state: HTMLElement;
  readonly needle: HTMLElement;
  readonly bar: HTMLElement;
}

export class WheelGauges {
  private readonly root: HTMLElement;
  private readonly wheels: readonly Wheel[];
  private marks: TreadMarks | null = null;
  private type: TyreId | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.wheels = [0, 1, 2, 3].map((wheel) => {
      const el = root.querySelector<HTMLElement>(`[data-wheel="${wheel}"]`)!;
      const part = (name: string): HTMLElement => el.querySelector<HTMLElement>(`.tya-${name}`)!;
      return { el, tread: part('tread'), state: part('state'), needle: part('needle'), bar: part('bar') };
    });
  }

  private place(at: Celsius): string {
    const { cold, overheated } = this.marks!;
    const share = (at - cold + BEYOND) / (overheated - cold + 2 * BEYOND);
    return `${(100 * Math.min(1, Math.max(0, share))).toFixed(1)}%`;
  }

  /** The type whose window the scale shows. */
  scale(type: TyreId): void {
    if (type === this.type) return;
    this.type = type;
    this.marks = treadMarks(type);
    this.root.style.setProperty('--from', this.place(this.marks.from));
    this.root.style.setProperty('--to', this.place(this.marks.to));
  }

  draw({ tread, pressure }: AttackMoment, cold: readonly [BarGauge, BarGauge]): void {
    const { type } = this;
    if (type === null) return;
    const put = (el: HTMLElement, text: string): void => {
      if (el.textContent !== text) el.textContent = text;
    };
    this.wheels.forEach((wheel, w) => {
      const state: TreadState = treadState(type, tread[w]!);
      wheel.el.dataset.state = state;
      wheel.needle.style.left = this.place(tread[w]!);
      put(wheel.tread, t('{n} °C', { n: num(tread[w]!) }));
      put(wheel.state, stateText(state));
      put(wheel.bar, t('{n} бар', { n: num(pressure[w]!, 2) }));
      wheel.bar.title = t('Холодною було {n} бар', { n: num(cold[w < 2 ? 0 : 1], 2) });
    });
  }
}
