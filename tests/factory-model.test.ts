// «Factory · model» (stage X15): the published figure of a car beside the model's, with one line that says why they
// differ. The line comes from a short list by the figure, so the test holds each reason to what it claims: a careful
// start is a slower one, a tyre that holds less a longer stop, a fitted road load the same top speed.

import { describe, expect, it } from 'vitest';
import { DONORS, factoryBuild } from '../src/car-designer/build.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { carById } from '../src/data/cars.ts';
import { CLOSE, publishedFigures, reasonOf, type PublishedFigure, type ReasonId } from '../src/data/published-figures.ts';
import { siteFigure } from '../src/data/site-figures.ts';
import { roadLoadRule } from '../src/vehicle/road-load.ts';
import { pageIndex } from '../src/vehicle/links.ts';
import { carArticleHtml } from '../src/ui/car/article.ts';
import { headlineHtml } from '../src/ui/car-designer/title.ts';
import { factoryModelHtml, figureRowHtml, publishedOf, publishedText } from '../src/ui/widgets/factory-model.ts';

const CIVIC = carById('civic-type-r-fk8')!;
const GT4 = carById('porsche-718-cayman-gt4')!;

const modelOf = (car: string, p: PublishedFigure): number | null => siteFigure(p.figure === 'stop' ? { car, figure: 'stop', fromKmh: p.fromKmh! } : { car, figure: p.figure });

describe('the reasons', () => {
  const cars = [...new Set([...DONORS.map((c) => c.id), ...BRAKE_RECORDS.map((r) => r.car)])];
  const brakes = (id: string) => BRAKE_RECORDS.some((r) => r.car === id);
  const donor = (id: string) => DONORS.some((c) => c.id === id);
  const cases = cars.flatMap((id) => publishedFigures(carBodyById(id)!).filter((p) => (p.figure === 'stop' ? brakes(id) : donor(id))).map((p): [string, PublishedFigure] => [id, p]));

  it.each(cases.map(([id, p]): [string, string, PublishedFigure] => [id, p.figure, p]))('%s, %s: the reason shown says what the figures do', (id, _figure, p) => {
    const model = modelOf(id, p)!;
    const [lo, hi] = p.range;
    const holds: Record<ReasonId, () => boolean> = {
      'careful-start': () => model > hi,
      'careful-start-shifts': () => model > hi,
      'tyre-grip': () => model > hi,
      'repeated-stops': () => model < lo,
      'load-epa': () => roadLoadRule(carBodyById(id)!) === 'epa',
      'load-fitted': () => Math.abs(model / hi - 1) <= CLOSE,
      'load-brochure': () => roadLoadRule(carBodyById(id)!) === 'brochure',
      'speed-limiter': () => model > hi,
      close: () => model >= lo * (1 - CLOSE) && model <= hi * (1 + CLOSE),
    };
    expect(holds[reasonOf(p, model)](), `${id} ${p.figure} ${model} against ${p.range.join('–')}`).toBe(true);
  });

  it('gives the shifts no blame on a box that shifts under full load', () => {
    expect(publishedOf(GT4, 'zeroTo100')!.reason).toBe('careful-start');
    expect(publishedOf(CIVIC, 'zeroTo100')!.reason).toBe('careful-start-shifts');
  });
});

describe('the widget', () => {
  it('writes the figure, both values and the reason', () => {
    const html = figureRowHtml({ published: publishedOf(CIVIC, 'zeroTo100')!, model: 6.87 });
    expect(html).toContain('<dt>Розгін 0–100 км/год</dt>');
    expect(html).toContain('<small>завод</small> <b>5,7 с</b>');
    expect(html).toContain('<small>модель</small> <b>6,9 с</b>');
    expect(html).toContain('class="fm-why">Водій моделі рушає обережно');
  });

  it('calls a road test’s stops measured, as a range, and a figure nobody checked unverified', () => {
    expect(publishedText(publishedOf(GT4, 'stop')!)).toBe('виміряно 32,2–34,4 м');
    expect(figureRowHtml({ published: publishedOf(GT4, 'vmax')!, model: 303.9 })).toContain('302 км/год (не звірено)');
  });

  it('waits for the worker, or for the visitor’s run', () => {
    const published = publishedOf(GT4, 'stop')!;
    expect(figureRowHtml({ published, model: undefined })).toContain('aria-busy="true"');
    const waits = figureRowHtml({ published, model: undefined, waits: 'після заїзду' });
    expect(waits).toContain('<b>після заїзду</b>');
    expect(waits).not.toContain('aria-busy');
  });

  it('leaves the model out where the site has none, and the list where nothing is published', () => {
    expect(figureRowHtml({ published: publishedOf(GT4, 'vmax')!, model: null })).not.toMatch(/модель|fm-why/);
    expect(factoryModelHtml([])).toBe('');
  });
});

describe('the pages that show it', () => {
  it('the car’s article: the published figures once, the model’s to come beside them', () => {
    const html = carArticleHtml(CIVIC, pageIndex({}));
    expect(html.match(/Розгін 0–100 км\/год/g)).toHaveLength(1);
    expect(html.match(/Максимальна швидкість/g)).toHaveLength(1);
    expect(html.match(/aria-busy/g)).toHaveLength(2);
  });

  it('the car builder’s headline: the maker’s figure for a car as made only', () => {
    expect(headlineHtml(evaluateBuild(factoryBuild(CIVIC.id)), [])).toContain('(завод 5,7 с)');
    expect(headlineHtml(evaluateBuild(resolveBuild({ donor: CIVIC.id, tyre: { id: 'semi', size: CIVIC.tyre.size } })), [])).not.toContain('завод');
  });
});
