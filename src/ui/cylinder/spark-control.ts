// The page's one control so far: when the spark comes, with a mark at the best moment. The tab 'Setup' has it, and on a
// phone, where that tab is a sheet over the picture, the dash has a second one; both show the same choice.

import { t } from '../../i18n/t.ts';
import { SPARK_FROM, SPARK_TO } from './run.ts';
import { angleText } from './words.ts';

const share = (spark: number): number => (spark - SPARK_FROM) / (SPARK_TO - SPARK_FROM);

export class SparkControl {
  readonly element = document.createElement('div');
  private readonly range: HTMLInputElement;
  private readonly value: HTMLElement;
  private readonly mark: HTMLElement;
  private readonly best: HTMLButtonElement;
  private bestSpark: number | null = null;

  constructor(id: string, onPick: (spark: number) => void) {
    this.element.className = 'cyl-spark';
    this.element.innerHTML = `
      <div class="cyl-spark-head"><label for="${id}">${t('Іскра')}</label><output for="${id}"></output></div>
      <div class="cyl-spark-track"><input type="range" id="${id}" min="${SPARK_FROM}" max="${SPARK_TO}" step="1" /><i class="cyl-spark-mark" hidden></i></div>
      <div class="cyl-spark-ends" aria-hidden="true"><span>${t('раніше')}</span><span>${t('пізніше')}</span></div>
      <button type="button" class="btn cyl-spark-best" disabled>${t('Шукаю найкращу…')}</button>`;
    this.range = this.element.querySelector('input')!;
    this.value = this.element.querySelector('output')!;
    this.mark = this.element.querySelector('.cyl-spark-mark')!;
    this.best = this.element.querySelector('.cyl-spark-best')!;
    this.range.addEventListener('input', () => onPick(Number(this.range.value)));
    this.best.addEventListener('click', () => {
      if (this.bestSpark !== null) onPick(this.bestSpark);
    });
  }

  set(spark: number, best: number | null): void {
    if (Number(this.range.value) !== spark) this.range.value = String(spark);
    const text = angleText(spark);
    this.range.setAttribute('aria-valuetext', text);
    this.value.textContent = text;
    this.bestSpark = best;
    this.mark.hidden = best === null;
    this.best.disabled = best === null || best === spark;
    this.best.textContent = best === null ? t('Шукаю найкращу…') : t('Найкраща: {angle}', { angle: angleText(best) });
    // The thumb's middle does not reach the track's ends: the mark follows it, half a thumb in from each.
    if (best !== null) this.mark.style.left = `calc(8px + (100% - 16px) * ${share(best)})`;
  }
}
