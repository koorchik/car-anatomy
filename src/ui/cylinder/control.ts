// A control of the page as the panel and a phone's dash have it: a slider with its value, its marks and its note, or a list
// of fuels. Both places show the same setup, so the page sets every copy after each change.

import { t } from '../../i18n/t.ts';
import type { PageControl, PageRun } from './kind.ts';
import type { CylinderRun } from './run.ts';
import { angleText } from './words.ts';

/** The thumb's middle does not reach the track's ends: marks follow it, half a thumb in from each. */
const along = (share: number): string => `calc(8px + (100% - 16px) * ${Math.min(1, Math.max(0, share)).toFixed(4)})`;

export class Control {
  readonly element = document.createElement('div');
  readonly spec: PageControl;
  /** null where two buttons stand for the two values. */
  private readonly input: HTMLInputElement | HTMLSelectElement | null;
  private readonly pair: readonly HTMLButtonElement[];
  private readonly value: HTMLElement | null;
  private readonly mark: HTMLElement | null;
  private readonly loud: HTMLElement | null;
  private readonly best: HTMLButtonElement | null;
  private readonly note: HTMLElement;

  /** `best` is asked for by the spark's button: the page goes on finding it itself. */
  constructor(spec: PageControl, id: string, onPick: (value: number) => void, onBest: () => void) {
    this.spec = spec;
    this.element.className = 'cyl-control';
    this.element.dataset.control = spec.key;
    const pair = spec.options?.length === 2;
    const field = pair
      ? `<div class="segmented cyl-control-pair" role="group" aria-labelledby="${id}">${spec.options!.map((name, i) => `<button type="button" data-v="${i}">${name}</button>`).join('')}</div>`
      : spec.options
      ? `<select id="${id}">${spec.options.map((name, i) => `<option value="${i}">${name}</option>`).join('')}</select>`
      : `<div class="cyl-control-track"><i class="cyl-control-loud" hidden></i><input type="range" id="${id}" /><i class="cyl-control-mark" hidden></i></div>`;
    this.element.innerHTML = `
      <div class="cyl-control-head">${pair ? `<span id="${id}">${spec.label}</span>` : `<label for="${id}">${spec.label}</label>`}${spec.options ? '' : `<output for="${id}"></output>`}</div>
      ${field}
      ${spec.ends ? `<div class="cyl-control-ends" aria-hidden="true"><span>${spec.ends[0]}</span><span>${spec.ends[1]}</span></div>` : ''}
      <p class="cyl-control-note" hidden></p>
      ${spec.key === 'spark' ? '<button type="button" class="btn cyl-control-best"></button>' : ''}`;
    this.input = this.element.querySelector<HTMLInputElement | HTMLSelectElement>('input, select');
    this.pair = [...this.element.querySelectorAll<HTMLButtonElement>('.cyl-control-pair button')];
    this.value = this.element.querySelector('output');
    this.mark = this.element.querySelector('.cyl-control-mark');
    this.loud = this.element.querySelector('.cyl-control-loud');
    this.best = this.element.querySelector('.cyl-control-best');
    this.note = this.element.querySelector('.cyl-control-note')!;
    const { input } = this;
    input?.addEventListener('input', () => onPick(Number(input.value)));
    this.pair.forEach((button, value) => button.addEventListener('click', () => onPick(value)));
    this.best?.addEventListener('click', onBest);
  }

  /** `picked` is a value the visitor has set and the run has not taken up yet. */
  set(run: PageRun, picked: number | null): void {
    const { spec, input } = this;
    const { from, to, step } = spec.range(run);
    if (input instanceof HTMLInputElement) {
      input.min = String(from);
      input.max = String(to);
      input.step = String(step);
    }
    const value = picked ?? spec.value(run);
    this.pair.forEach((button, i) => button.setAttribute('aria-pressed', String(i === value)));
    if (input && Number(input.value) !== value) input.value = String(value);
    const text = spec.text(value, run);
    if (this.value) {
      input?.setAttribute('aria-valuetext', text);
      this.value.textContent = text;
    }
    const note = spec.note(run);
    this.note.hidden = note === null;
    this.note.textContent = note ?? '';
    const share = (v: number): number => (v - from) / (to - from);
    const mark = spec.mark(run);
    if (this.mark) {
      this.mark.hidden = mark === null;
      if (mark !== null) this.mark.style.left = along(share(mark));
      this.mark.title = spec.key === 'spark' ? t('Найкраща без стуку') : spec.key === 'start' ? t('Займеться коло ВМТ') : t('Як із заводу');
    }
    if (spec.key !== 'spark' || !this.loud || !this.best) return;
    const { sparks, setup } = run as CylinderRun;
    // The sparks before the limit knock: that part of the track is red.
    const { limit = null, loud = null } = sparks ?? {};
    this.loud.hidden = limit === null || loud === null;
    if (limit !== null && loud !== null) {
      const left = loud === from ? '0px' : along(share(loud));
      this.loud.style.left = left;
      this.loud.style.width = `calc(${along(share(limit))} - ${left})`;
    }
    this.best.disabled = sparks === null || sparks.hopeless || setup.spark === 'best';
    this.best.textContent = sparks === null ? t('Шукаю найкращу…') : sparks.hopeless ? t('Без стуку не вийде') : t('Найкраща без стуку: {angle}', { angle: angleText(sparks.best) });
  }
}
