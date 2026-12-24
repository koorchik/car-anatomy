// «Factory · model» (stage X15): the published figure of a car beside the model's, with one line that says why they
// differ. The line comes from a short list by the figure, so the test holds each reason to what it claims: a careful
// start is a slower one, a tyre that holds less a longer stop, a fitted road load the same top speed.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { DONORS, factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { brakePage, BRAKE_PAGES } from '../src/data/brakes.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { Kmh } from '../src/brakes/units.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { carById } from '../src/data/cars.ts';
import { CLOSE, compareFigure, publishedFigures, stopInDrive, type PublishedFigure, type ReasonId } from '../src/data/published-figures.ts';
import { siteFigure } from '../src/data/site-figures.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { roadLoadRule } from '../src/vehicle/road-load.ts';
import { pageIndex } from '../src/vehicle/links.ts';
import { carArticleHtml } from '../src/ui/car/article.ts';
import { ownTyre } from '../src/ui/brakes/stop/comparison.ts';
import { figuresHtml } from '../src/shell/title-block.ts';
import { headlineFigures } from '../src/ui/car-designer/title.ts';
import { factoryModelHtml, figureRowHtml, publishedOf, publishedText, verdictText } from '../src/ui/widgets/factory-model.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const CIVIC = carById('civic-type-r-fk8')!;
const GT4 = carById('porsche-718-cayman-gt4')!;

const modelOf = (car: BodyCarId, p: PublishedFigure): number | null => siteFigure(p.figure === 'stop' ? { car, figure: 'stop', fromKmh: p.fromKmh! } : { car, figure: p.figure });

describe('the reasons', () => {
  const cars = [...new Set([...DONORS.map((c) => c.id), ...BRAKE_RECORDS.map((r) => r.car)])];
  const brakes = (id: string) => BRAKE_RECORDS.some((r) => r.car === id);
  const donor = (id: string) => DONORS.some((c) => c.id === id);
  const cases = cars.flatMap((id) => publishedFigures(carBodyById(id)!).filter((p) => (p.figure === 'stop' ? brakes(id) : donor(id))).map((p): [BodyCarId, PublishedFigure] => [id, p]));

  it.each(cases.map(([id, p]): [BodyCarId, string, PublishedFigure] => [id, p.figure, p]))('%s, %s: the reason shown says what the figures do', (id, _figure, p) => {
    const model = modelOf(id, p)!;
    const [lo, hi] = p.range;
    const holds: Record<ReasonId, () => boolean> = {
      'careful-start': () => model > hi,
      'careful-start-shifts': () => model > hi,
      'clean-start': () => model < lo,
      'tyre-grip': () => model > hi,
      'clean-stop': () => model < lo,
      'repeated-stops': () => model < lo,
      // Of the live drive: below.
      'careful-stop': () => false,
      'load-epa': () => roadLoadRule(carBodyById(id)!) === 'epa',
      'load-fitted': () => Math.abs(model / hi - 1) <= CLOSE,
      'load-brochure': () => roadLoadRule(carBodyById(id)!) === 'brochure',
      'speed-limiter': () => model > hi,
    };
    const verdict = compareFigure(p, model);
    if (verdict.at === 'within') expect(model > lo - 0.05 && model < hi + 0.05, id).toBe(true);
    else if (verdict.at === 'close') expect(Math.abs(model / hi - 1), id).toBeLessThan(CLOSE + 0.01);
    else expect(verdict.reason && holds[verdict.reason](), `${id} ${p.figure} ${model} against ${p.range.join('–')}`).toBe(true);
  });

  it.each(['porsche-718-cayman-gt4', 'bmw-m3-e30'] as const)('%s: the drive stops longest and says so, and the car builder within 5 % of the brakes’ own run', (id) => {
    const published = publishedOf(carById(id)!, 'stop')!;
    const drive = driveOf(factoryBuild(id));
    const sim = new EngineSim(synthConfig(drive.engine).sim);
    const load = new VehicleLoad(structuredClone(drive.spec));
    sim.attach(new LoadedCrank(drive.map, load));
    sim.startImmediately();
    const dt = Math.min(1 / 3000, load.maxStepS());
    const run = (s: number): void => {
      for (let time = 0; time < s; time += dt) sim.step(Seconds(dt));
    };
    run(1);
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    for (let time = 0; time < 30 && load.frame().launch !== 'off'; time += 0.25) run(0.25);
    const live = load.frame().straight!.stopM!;
    const own = modelOf(id, published)!;
    const builder = evaluateBuild(factoryBuild(id)).chassis!.brakingM;
    expect(compareFigure(stopInDrive(published), live)).toMatchObject({ at: 'above', reason: 'careful-stop' });
    expect(live).toBeGreaterThan(published.range[1]);
    expect(live).toBeGreaterThan(own);
    expect(Math.abs(builder / own - 1)).toBeLessThan(0.05);
  }, 60_000);

  // One car, one distance: the article of a brakes' page writes the metres its scene «ABS» and the page of distances show.
  it('stops a car in the article of its brakes on the tyres of that page', () => {
    for (const { car, balance } of BRAKE_PAGES) {
      const shown = stopRunOf({ car, tyre: ownTyre(car), fromKmh: Kmh(100) }).finish().result.brakingM;
      expect(siteFigure({ car, figure: 'stop', fromKmh: 100, tyre: balance?.tyre }), car).toBe(shown);
    }
    // The magazines drove the GT4 on the semi-slicks its page stands on: there the model stops it 3 % shorter than the best of them.
    const published = publishedOf(GT4, 'stop')!;
    expect(compareFigure(published, siteFigure({ car: GT4.id, figure: 'stop', fromKmh: 100, tyre: brakePage('fixed')!.balance!.tyre })!)).toMatchObject({ at: 'below', reason: 'clean-stop' });
  }, 60_000);

  it('gives the shifts no blame on a box that shifts under full load', () => {
    expect(publishedOf(GT4, 'zeroTo100')!.reason).toBe('careful-start');
    expect(publishedOf(CIVIC, 'zeroTo100')!.reason).toBe('careful-start-shifts');
  });
});

describe('which side the model stands on', () => {
  const stop = publishedOf(GT4, 'stop')!;
  const run = publishedOf(GT4, 'zeroTo100')!;

  it('agrees with a span only inside it, and says how far out it is and why', () => {
    expect(verdictText(stop, 33)).toBe('Модель потрапляє в межі виміряного.');
    expect(verdictText(stop, 31.7)).toMatch(/^У моделі шлях на 0,5 м коротший за найкоротший виміряний\. Дорога в моделі рівна/);
    expect(verdictText(stopInDrive(stop), 35.06)).toMatch(/^У моделі шлях на 0,7 м довший за найдовший виміряний\. Водій «Їзди»/);
  });

  it('agrees with a single figure within the share it names', () => {
    expect(verdictText(run, 3.93)).toBe('Модель сходиться з опублікованою цифрою: різниця не більша за 2 %.');
    expect(verdictText(run, 3.8)).toMatch(/^Модель швидша на 0,1 с\. .*вітру немає/);
    expect(verdictText(publishedOf(CIVIC, 'zeroTo100')!, 6.12)).toMatch(/^Модель повільніша на 0,4 с\. Водій моделі рушає обережно/);
  });

  it('gives no reason that explains the other side', () => {
    expect(compareFigure({ ...publishedOf(GT4, 'vmax')!, reason: 'speed-limiter' }, 280)).toEqual({ at: 'below', by: 22, reason: null });
  });
});

describe('the widget', () => {
  it('writes the figure, both values and the reason', () => {
    const html = figureRowHtml({ published: publishedOf(CIVIC, 'zeroTo100')!, model: 6.87 });
    expect(html).toContain('<dt>Розгін 0–100 км/год</dt>');
    expect(html).toContain('<small>завод</small> <b>5,7 с</b>');
    expect(html).toContain('<small>модель</small> <b>6,9 с</b>');
    expect(html).toContain('class="fm-why">Модель повільніша на 1,2 с. Водій моделі рушає обережно');
  });

  it('calls a road test’s stops measured, as a range, and a figure nobody checked unverified', () => {
    expect(publishedText(publishedOf(GT4, 'stop')!)).toBe('виміряно 32,2–34,4 м');
    expect(figureRowHtml({ published: { ...publishedOf(GT4, 'vmax')!, checked: false }, model: 303.9 })).toContain('302 км/год (не звірено)');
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
    expect(figuresHtml(headlineFigures(evaluateBuild(factoryBuild(CIVIC.id)), []))).toContain('(завод 5,7 с)');
    expect(figuresHtml(headlineFigures(evaluateBuild(resolveBuild({ donor: CIVIC.id, tyre: { id: 'semi', size: CIVIC.tyre.size } })), []))).not.toContain('завод');
  });
});
