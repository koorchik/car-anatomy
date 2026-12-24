// The strip of laps under the stage: a button a lap, its dot the higher the faster the lap, the line through them and
// the dashed one of the lap without heat. Pressing a lap puts the car on it, at the metre it is at now.

import { t } from '../../i18n/t.ts';
import type { Seconds } from '../../shared/units.ts';
import { clockText, markText } from './attack-says.ts';
import type { Strip } from './attack-strip.ts';
import { esc } from './words.ts';

export const stripHtml = (): string => `<section class="dash-col tya-strip-col" id="tya-strip-col">
      <h4><b>${t('Кола')}</b> <span>${t('що вище точка, то швидше')}</span> <span class="tya-line-key" id="tya-line-key"></span></h4>
      <div class="tya-strip" id="tya-strip" role="group" aria-label="${t('Вибір кола')}"></div>
    </section>`;

export class StripView {
  private readonly root: HTMLElement;
  private readonly key: HTMLElement;
  private html = '';
  private shown = -1;

  constructor(root: HTMLElement, key: HTMLElement, pick: (lap: number) => void) {
    this.root = root;
    this.key = key;
    root.addEventListener('click', (event) => {
      const lap = (event.target as HTMLElement).closest<HTMLElement>('button[data-lap]')?.dataset.lap;
      if (lap !== undefined) pick(Number(lap));
    });
  }

  /** Draws the laps that are ready and leaves room for the rest of `total`. */
  draw({ laps, canonical }: Strip, total: number): void {
    const points = laps.map(({ index, at }) => `${index + 0.5},${at}`).join(' ');
    const label = ({ number, mark, time }: Strip['laps'][number]): string =>
      [mark === 'warming' ? t('Коло прогріву {n}', { n: number }) : t('Коло {n}', { n: number }), clockText(time), markText(mark)].filter(Boolean).join(', ');
    const html = `<div class="tya-plot" aria-hidden="true"><svg viewBox="0 0 ${total} 1" preserveAspectRatio="none">${canonical ? `<line class="tya-canonical" x1="0" x2="${total}" y1="${canonical.at}" y2="${canonical.at}" vector-effect="non-scaling-stroke" />` : ''}<polyline points="${points}" vector-effect="non-scaling-stroke" /></svg></div>
${laps.map((lap) => `<button type="button" data-lap="${lap.index}" data-mark="${lap.mark}" aria-pressed="false" aria-label="${esc(label(lap))}"><span class="tya-spot"><i style="top:${(100 * lap.at).toFixed(1)}%"></i></span><b>${lap.mark === 'warming' ? '·' : lap.number}</b><span class="tya-time">${clockText(lap.time)}</span><small>${esc(markText(lap.mark))}</small></button>`).join('')}${Array.from({ length: Math.max(0, total - laps.length) }, () => '<span class="tya-waiting" aria-hidden="true"></span>').join('')}`;
    if (html !== this.html) {
      this.html = html;
      this.root.innerHTML = html;
      this.shown = -1;
    }
    this.line(canonical?.time ?? null);
  }

  private line(canonical: Seconds | null): void {
    const text = canonical === null ? '' : t('без тепла {time}', { time: clockText(canonical) });
    if (this.key.textContent !== text) this.key.textContent = text;
  }

  /** The lap the car is on. */
  select(lap: number): void {
    if (lap === this.shown) return;
    this.shown = lap;
    for (const button of this.root.querySelectorAll<HTMLElement>('button[data-lap]')) {
      const on = Number(button.dataset.lap) === lap;
      button.setAttribute('aria-pressed', String(on));
      // Many laps on a narrow desktop scroll in the strip; on a phone the visitor scrolls the whole dash.
      if (on && this.root.scrollWidth > this.root.clientWidth) this.root.scrollLeft = button.offsetLeft - (this.root.clientWidth - button.offsetWidth) / 2;
    }
  }
}
