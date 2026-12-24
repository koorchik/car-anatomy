// The chart of the water (water-view.ts) with the curves it draws, which it works out anew only for other tyres: what
// the comparison fetches the first time it sets anything but the types side by side, and shows no chart of before. The
// words that say why those lanes came out so come with it (lane-reason.ts).

import type { Millimetres, MetresPerS } from '../../shared/units.ts';
import { t } from '../../i18n/t.ts';
import type { Comparison } from './compare.ts';
import { roadOf } from './lanes.ts';
import { laneName, limitText } from './says.ts';
import type { CompareState } from './state.ts';
import { floatTests, waterCurves, waterKey, type WaterCurve } from './water-chart.ts';
import { WaterView } from './water-view.ts';

export { reason } from './lane-reason.ts';

export class WaterPanel {
  private readonly canvas: HTMLCanvasElement;
  private readonly view: WaterView;
  private known: { key: string; curves: readonly WaterCurve[] } | null = null;
  private said = '';

  constructor(canvas: HTMLCanvasElement, moved: (water: Millimetres) => void) {
    this.canvas = canvas;
    this.view = new WaterView(canvas, moved);
  }

  resize(): void {
    this.view.resize();
  }

  draw(state: CompareState, { lanes, speed }: Pick<Comparison, 'lanes'> & { speed: MetresPerS }): void {
    const key = waterKey(state);
    if (this.known?.key !== key) this.known = { key, curves: waterCurves(state) };
    this.view.draw({
      curves: this.known.curves,
      names: lanes.map((lane) => laneName(lane, state.differ)),
      water: state.surface === 'wet' ? roadOf(state).water : null,
      speed,
      tests: floatTests(state.types[0]!),
    });
    const says = t('Найбільша швидкість у повороті й швидкість спливання залежно від глибини води: {list}', {
      list: lanes.map((lane) => `${laneName(lane, state.differ)} ${limitText(lane, state.differ)}`).join(', '),
    });
    if (says !== this.said) this.canvas.setAttribute('aria-label', (this.said = says));
  }
}
