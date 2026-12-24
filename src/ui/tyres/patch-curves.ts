// The curves of the scene «Patch», folded away under «Curves» for whoever wants them: side force against slip angle at four
// loads, force along against slip, the friction ellipse and the moment that straightens the wheel, with what camber does
// in the model's numbers. All of them of the tyre as it is set, straight from the Magic Formula (src/vehicle/tyre-curves.ts).
// They came from the suspensions' scene «Tyre» with stage T3b.

import { t } from '../../i18n/t.ts';
import { type Degrees, degToRad, Newtons, SlipRatio } from '../../shared/units.ts';
import { aligningCurve, aligningPeak, camberNumbers, frictionEnvelope, lateralCurve, lateralPeak, longitudinalCurve, span, tyrePoint } from '../../vehicle/tyre-curves.ts';
import { Chart, type Series } from '../widgets/line-chart.ts';
import { forceCamber, type Reading } from './patch-reading.ts';
import type { WheelSettings } from './state-code.ts';
import { num, signed } from './words.ts';

const LOADS = [2000, 4000, 6000, 8000] as const;
const LOAD_COLOURS = ['#7fb3d5', '#93c47d', '#ffd966', '#f6a04d'] as const;
const INK = '#f1efe6';
const ALONG = '#7fd3ff';
const MOMENT = '#c39bd3';
const ALPHAS = span(0, 15, 91);
const KAPPAS = span(-0.3, 0.3, 91);

const kn = (values: readonly number[]): number[] => values.map((v) => v / 1000);

/** A few round ticks from 0, or from −top, to `top`. */
export function ticks(top: number, both = false): number[] {
  // Under a tenth are only the frictions of summer tyres on ice.
  const step = top < 0.1 ? 0.02 : [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => top / s <= 4) ?? 500;
  const out: number[] = [];
  for (let v = both ? -Math.floor(top / step) * step : 0; v <= top + 1e-9; v += step) out.push(Number(v.toFixed(3)));
  return out;
}

const chart = (id: string, title: string, label: string, note = ''): string => `<h4>${title}</h4>
      <canvas class="ty-curve" id="${id}" role="img" aria-label="${label}"></canvas>${note}`;

export const curvesHtml = (): string => `<details class="ty-curves" id="typ-curves">
      <summary>${t('Криві')}</summary>
      ${chart('typ-lateral', t('Бічна сила залежно від кута відведення'), t('Бічна сила залежно від кута відведення за чотирьох навантажень'),
        `<p class="ty-curve-key">${LOADS.map((load, i) => `<span style="--c:${LOAD_COLOURS[i]}">${t('{n} кН', { n: num(load / 1000) })}</span>`).join('')}<span style="--c:${INK}">${t('зараз')}</span></p>`)}
      ${chart('typ-along', t('Поздовжня сила залежно від ковзання'), t('Поздовжня сила залежно від ковзання'))}
      ${chart('typ-ellipse', t('Еліпс тертя'), t('Еліпс тертя: найбільша сила в кожному напрямку й поточна точка'), `<p class="ty-note">${t('Що більше шина тягне вздовж, то менше їй лишається вбік.')}</p>`)}
      ${chart('typ-moment', t('Момент, що вирівнює колесо'), t('Стабілізувальний момент залежно від кута відведення'), '<p class="ty-note" id="typ-moment-note"></p>')}
      <h4>${t('Розвал у числах')}</h4>
      <p class="ty-note" id="typ-camber-note"></p>
    </details>`;

export class PatchCurves {
  private readonly box: HTMLDetailsElement;
  private readonly charts: Readonly<Record<'lateral' | 'along' | 'ellipse' | 'moment', Chart>>;
  private readonly put: (id: string, text: string) => void;
  private stale = true;
  private unsized = true;

  constructor(box: HTMLDetailsElement, put: (id: string, text: string) => void, opened: () => void) {
    this.box = box;
    this.put = put;
    const at = (id: string): Chart => new Chart(box.querySelector<HTMLCanvasElement>(`#typ-${id}`)!);
    this.charts = { lateral: at('lateral'), along: at('along'), ellipse: at('ellipse'), moment: at('moment') };
    box.addEventListener('toggle', () => {
      this.unsized = true;
      opened();
    });
  }

  resize(): void {
    this.unsized = true;
  }

  change(): void {
    this.stale = true;
  }

  /** Folded, they are neither worked out nor drawn. */
  draw(reading: Reading, wheel: WheelSettings): void {
    if (!this.box.open || (!this.stale && !this.unsized)) return;
    if (this.unsized) for (const one of Object.values(this.charts)) one.resize();
    this.unsized = this.stale = false;
    const { tyre: { set }, load, along, across, moment } = reading;
    const alpha = degToRad(wheel.slip);
    const kappa = wheel.along / 100;
    const camber = degToRad(forceCamber(wheel.camber));

    const four: Series[] = LOADS.map((fz, i) => ({ xs: ALPHAS, ys: kn(lateralCurve(set, Newtons(fz), camber, ALPHAS as Degrees[])), color: LOAD_COLOURS[i]!, width: 1.6 }));
    const now: Series = { xs: ALPHAS, ys: kn(lateralCurve(set, load, camber, ALPHAS as Degrees[], kappa)), color: INK, width: 2.2 };
    const most = Math.max(2, 1.08 * Math.max(...[...four, now].flatMap(({ ys }) => [...ys])));
    this.charts.lateral.draw({
      x: [0, 15], y: [0, most], xTicks: [0, 5, 10, 15], yTicks: ticks(most), xTitle: t('кут, °'), yTitle: t('кН'),
      series: [...four, now], marks: [{ kind: 'dot', x: wheel.slip, y: across / 1000, color: INK }],
    });

    const pulls = kn(longitudinalCurve(set, load, camber, KAPPAS as SlipRatio[], alpha));
    const pull = 1.1 * Math.max(...pulls.map(Math.abs));
    this.charts.along.draw({
      x: [-30, 30], y: [-pull, pull], xTicks: [-30, -15, 0, 15, 30], yTicks: ticks(pull, true), xTitle: t('ковзання, %'), yTitle: t('кН'),
      series: [{ xs: KAPPAS.map((k) => 100 * k), ys: pulls, color: ALONG, width: 2 }], marks: [{ kind: 'dot', x: wheel.along, y: along / 1000, color: INK }],
    });

    const edge = frictionEnvelope(set, load, camber, 48);
    const loop = [...edge, edge[0]!];
    const reach = (1.1 * Math.max(...edge.flat().map(Math.abs))) / 1000;
    this.charts.ellipse.draw({
      x: [-reach, reach], y: [-reach, reach], xTicks: ticks(reach, true), yTicks: ticks(reach, true), xTitle: t('вздовж, кН'), yTitle: t('вбік, кН'),
      series: [{ xs: loop.map(([x]) => x / 1000), ys: loop.map(([, y]) => y / 1000), color: LOAD_COLOURS[2], width: 2 }],
      marks: [{ kind: 'dot', x: along / 1000, y: across / 1000, color: INK }], centred: true, square: true,
    });

    // The lesson of the moment is the cornering wheel's: with slip along the side force has no peak to quote.
    const moments = aligningCurve(set, load, camber, ALPHAS as Degrees[]);
    const top = Math.max(10, 1.15 * Math.max(...moments));
    const [first, last] = [aligningPeak(set, load, camber), lateralPeak(set, load, camber)];
    this.charts.moment.draw({
      x: [0, 15], y: [Math.min(0, 1.1 * Math.min(...moments)), top], xTicks: [0, 5, 10, 15], yTicks: ticks(top), xTitle: t('кут, °'), yTitle: t('Н·м'),
      series: [{ xs: ALPHAS, ys: moments, color: MOMENT, width: 2 }],
      marks: [
        { kind: 'vline', x: first.alphaDeg, y: 0, color: MOMENT, label: t('пік моменту'), row: 0 },
        { kind: 'vline', x: Math.min(15, last.alphaDeg), y: 0, color: INK, label: t('пік сили'), row: 1 },
        { kind: 'dot', x: wheel.slip, y: kappa === 0 ? moment : tyrePoint(set, load, alpha, SlipRatio(0), camber).mz, color: INK },
      ],
    });
    this.put('typ-moment-note', t('Момент найбільший за кута {mz}°, а бічна сила — лише за {fy}°. Після піку момент падає, і кермо легшає ще до того, як шина зірветься: так водій відчуває межу.', { mz: num(first.alphaDeg, 1), fy: num(last.alphaDeg, 1) }));
    const lean = camberNumbers(set, load, 2);
    this.put('typ-camber-note', t('1° розвалу дає стільки ж бічної сили, скільки {slip}° кута відведення. Нахил на 2° у бік сили, як у зовнішнього колеса на повороті, змінює найбільшу силу на {gain} %, а в протилежний бік — на {loss} %. Це число нашого набору кривих: опублікованих даних, за якого розвалу бічна сила дорожньої шини найбільша, ми не знайшли.', {
      slip: num(lean.slipPerCamber, 2), gain: signed(lean.gainPct, 1), loss: signed(lean.lossPct, 1),
    }));
  }
}

/** Whether the picture leans further than the curves go. */
export const pastCurves = (camber: Degrees): boolean => forceCamber(camber) !== camber;
