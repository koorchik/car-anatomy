// The page on its way (src/shell/boot-frame.ts, boot-progress.ts): what a visitor on a slow connection sees until the
// shell and the section are here. It must know the page's name without the section's records, keep the places the page
// will take, say how much has come without guessing, bring no styles of a section early, and be gone in the end.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootFrameHtml, framePlace, frameName, type FirstText } from '../src/shell/boot-frame.ts';
import { LoadCount, SMALL_CHUNK_KB } from '../src/shell/boot-progress.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { Metres } from '../src/shared/units.ts';
import { dashHeight } from '../src/ui/widgets/dash-size.ts';
import { FIRST_PAGES } from '../scripts/chunk-sizes.ts';
import { chain, filesUnder, importsOf, reachable, referencesOf, ROOT } from './import-graph.ts';

const link = (hash: string): string => hash;
const html = (hash: string, small = false, text: FirstText | null = null): string => bootFrameHtml(parseRoute(hash), SECTIONS, link, small, text);
const h1 = (page: string): string => page.match(/<h1>(.*?)<\/h1>/)![1]!;

/** An address of every section and page the menu leads to, and a few of their scenes. */
const ADDRESSES = [
  '#/engines/v8-cross', '#/designer', '#/sump', '#/cylinder', '#/gearboxes/manual-rwd', '#/gearboxes/designer', '#/drivetrains', '#/drivetrains/mr', '#/drivetrains/designer', '#/suspensions',
  '#/suspensions/designer', '#/tyres', '#/tyres/attack', '#/brakes', '#/brakes/stop', '#/brakes/designer', '#/car/bmw-m3-e30', '#/car/bmw-m3-e30?m=drive', '#/car/designer', '#/how',
];

describe('the frame of a page on its way', () => {
  it.each(ADDRESSES)('%s has the menu, one name and the line of progress', (hash) => {
    for (const small of [false, true]) {
      const page = html(hash, small);
      expect(page.match(/<h1>/g)).toHaveLength(1);
      expect(h1(page)).not.toBe('');
      expect(page).toContain('class="brand"');
      expect(page.match(/<nav class="sections".*?<\/nav>/)![0]).toContain('aria-current="page"');
      // One status that a screen reader says, and a bar that has the number without saying every step of it.
      expect(page.match(/role="status"/g)).toHaveLength(1);
      expect(page).toContain('role="progressbar"');
      expect(page).not.toMatch(/undefined|\[object/);
      // Nothing of the frame may be found by an id of the page's own: they stand in one document for a moment.
      expect(page).not.toMatch(/\sid="/);
    }
  });

  it('names a page by the menu, before any record is here', () => {
    expect(frameName(parseRoute('#/engines/v8-cross'), SECTIONS)).toBe('Двигуни');
    expect(frameName(parseRoute('#/how'), SECTIONS)).toBe('Як працює авто');
    expect(frameName(parseRoute('#/nowhere'), SECTIONS)).toBe('Анатомія авто');
    // No engine, car or article comes with the loader for it.
    const loader = reachable('src/main.ts');
    const records = [...loader.keys()].filter((f) => /^src\/data\/(engines|engine-variants|cars|gearboxes|suspensions)\.ts$|^src\/data\/cars\//.test(f));
    expect(records.map((f) => chain(loader, f))).toEqual([]);
  });

  it('puts the article where the page has it: in the panel on a desktop, in the sheet on a phone', () => {
    const text: FirstText = { title: 'V8 <1>', sub: 'LS3 &amp; <a href="#/x">co</a>', panel: { heading: 'Про двигун', tabs: true, note: '<p class="model-note"></p>', html: '<p class="lead">Стаття</p>' } };
    const desktop = html('#/engines/v8-cross', false, text);
    expect(h1(desktop)).toBe('V8 &lt;1&gt;');
    expect(desktop).toContain('LS3 &amp; <a href="#/x">co</a>');
    expect(desktop.match(/<aside class="panel">.*<\/aside>/)![0]).toContain('<p class="lead">Стаття</p>');
    expect(desktop).not.toContain('boot-article');
    const phone = html('#/engines/v8-cross', true, text);
    expect(phone).not.toContain('<aside');
    expect(phone.match(/boot-article.*<\/section>/)![0]).toContain('<p class="lead">Стаття</p>');
  });

  it('keeps the visitor’s way back to the car', () => {
    expect(html('#/engines/i4?car=bmw-m3-e30')).toContain('class="back-to-car"');
    expect(html('#/engines/i4')).not.toContain('class="back-to-car"');
  });

  it('shows the home page’s own lead on the empty address, in the words the page has', () => {
    const page = html('');
    const home = readFileSync(join(ROOT, 'src/home/home.ts'), 'utf8');
    for (const words of [h1(page), page.match(/class="hero-kicker">(.*?)</)![1]!, page.match(/class="hero-lead">(.*?)</)![1]!]) expect(home).toContain(`t('${words}')`);
    expect(page).not.toContain('class="engine-name"');
  });
});

describe('the places of a page on its way', () => {
  // Measured on the pages themselves at 1440 × 900; what a section's layout() asks for.
  it.each([
    ['#/engines/v8-cross', 380, 0, 212],
    ['#/designer', 380, 320, 212],
    ['#/cylinder', 380, 0, 300],
    ['#/engines/v8-cross?m=dyno', 380, 0, 300],
    ['#/gearboxes/manual-rwd', 380, 320, 212],
    ['#/drivetrains', 380, 320, 168],
    ['#/drivetrains/mr', 380, 320, 212],
    ['#/suspensions', 380, 0, 168],
    ['#/suspensions/live-axle', 380, 0, 212],
    ['#/suspensions/designer', 380, 320, 0],
    ['#/tyres', 380, 320, 212],
    ['#/brakes/stop', 380, 320, 168],
    ['#/car/bmw-m3-e30', 380, 0, 0],
    ['#/car/bmw-m3-e30?m=lift', 380, 0, 168],
    ['#/car/bmw-m3-e30?m=drive', 0, 0, 168],
    ['#/car/designer', 380, 320, 0],
    ['#/how', 0, 0, 0],
  ])('%s', (hash, right, left, dash) => {
    expect(framePlace(parseRoute(hash))).toEqual({ right, left, dash });
  });

  // Measured at 1024 × 720: which of the two the page keeps where there is room for one.
  it.each([
    ['#/designer', 380, 0],
    ['#/gearboxes/manual-rwd', 380, 0],
    ['#/gearboxes/automatic', 0, 320],
    ['#/gearboxes/power-split', 0, 320],
    ['#/gearboxes/differential', 0, 320],
    ['#/drivetrains', 380, 0],
    ['#/drivetrains/pair', 0, 320],
    ['#/drivetrains/fwd', 0, 320],
    ['#/tyres/street', 380, 0],
    ['#/brakes/fixed', 0, 320],
    ['#/brakes/stop', 380, 0],
    ['#/brakes/designer', 380, 0],
  ])('%s, one panel', (hash, right, left) => {
    expect(framePlace(parseRoute(hash), false, true)).toMatchObject({ right, left });
  });

  it('are one panel at most where the shell folds the other', () => {
    for (const hash of ADDRESSES) {
      const route = parseRoute(hash);
      const place = framePlace(route);
      const one = framePlace(route, false, true);
      expect(Math.min(one.left, one.right), hash).toBe(0);
      expect(Math.max(one.left, one.right) > 0, hash).toBe(Math.max(place.left, place.right) > 0);
      expect(html(hash)).toBe(bootFrameHtml(route, SECTIONS, link, false, null, false));
    }
    expect(bootFrameHtml(parseRoute('#/gearboxes/manual-rwd'), SECTIONS, link, false, null, true)).not.toContain('boot-left');
    // The name is as large there as the page will have it.
    const size = (file: string, rule: RegExp): string => readFileSync(join(ROOT, 'src/shell', file), 'utf8').match(rule)![1]!.replace(/\s+/g, ' ').trim();
    expect(size('frame.css', /\.boot\.stage-tight h1 \{([^}]*)\}/)).toBe(size('regions.css', /\.stage-tight \.title-shared h1 \{([^}]*)\}/));
  });

  it('are the shared dash’s on every page, and on a phone the page is one column', () => {
    for (const hash of ADDRESSES) {
      const route = parseRoute(hash);
      const { dash } = framePlace(route);
      expect(framePlace(route, true)).toEqual({ right: 0, left: 0, dash: dash === 0 ? 0 : dashHeight(212, true) });
      expect([0, 168, 212, 300]).toContain(dash);
    }
  });
});

describe('the text that comes before the 3D', () => {
  const texts = filesUnder('src/ui').filter((f) => f.endsWith('first-text.ts'));

  // The article's widget «factory · model»: nothing else speaks of its class, so its place in the cascade is all one.
  const WIDGET = 'src/ui/widgets/factory-model.css';

  it('brings no styles early: they would stand before the shell’s in the cascade, and lose', () => {
    expect(texts.length).toBeGreaterThan(10);
    for (const file of texts) {
      const from = reachable(file);
      const styled = [...from.keys()].flatMap((f) => referencesOf(f).filter((r) => r.kind === 'value' && r.to.endsWith('.css') && r.to !== WIDGET).map(() => chain(from, f)));
      expect(styled, file).toEqual([]);
      expect([...from.keys()].filter((f) => referencesOf(f).some((r) => r.kind === 'value' && r.to.startsWith('three'))).map((f) => chain(from, f)), file).toEqual([]);
    }
  });

  it('may bring the styles of a widget whose classes no other sheet touches', () => {
    const selectors = (file: string): string[] => [...readFileSync(join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim()));
    expect(selectors(WIDGET).filter((s) => !/\.fm\b/.test(s))).toEqual([]);
    for (const file of filesUnder('src', '.css').filter((f) => f !== WIDGET)) expect(selectors(file).filter((s) => /\.fm\b/.test(s)), file).toEqual([]);
  });

  it('comes from its section’s entry, which names every one of them', () => {
    // The entries stand in the registry, the loads of the sections and the list of the gearbox pages: all of them in the loader.
    const named = [...reachable('src/main.ts').keys()].flatMap((f) => importsOf(f).filter((e) => e.dynamic && e.to.endsWith('first-text.ts')).map((e) => e.to));
    expect([...new Set(named)].sort()).toEqual([...texts].sort());
    expect(SECTIONS.filter((s) => !s.text).map((s) => s.id)).toEqual([]);
  });

  it('is the page’s own, word for word', async () => {
    const engines = SECTIONS.find((s) => s.id === 'engines')!;
    const v8 = await engines.text!(parseRoute('#/engines/v8-cross'));
    const { engineById } = await import('../src/data/engines.ts');
    expect(v8!.title).toBe(engineById('v8-cross')!.title);
    expect(v8!.panel!.html).toContain('class="lead"');
    // A designer keeps the menu's name.
    expect(await engines.text!(parseRoute('#/designer'))).toBeNull();
    const car = SECTIONS.find((s) => s.id === 'car')!;
    const { carById } = await import('../src/data/cars.ts');
    expect((await car.text!(parseRoute('#/car/bmw-m3-e30')))!.title).toBe(carById('bmw-m3-e30')!.name);
    const { HOW_STEPS } = await import('../src/ui/how/steps.ts');
    expect((await car.text!(parseRoute('#/how')))!.card!.title).toBe(HOW_STEPS[0]!.title());
    expect(await car.text!(parseRoute('#/car/designer'))).toBeNull();
    const suspensions = SECTIONS.find((s) => s.id === 'suspensions')!;
    expect((await suspensions.text!(parseRoute('#/suspensions')))!.panel!.html).toContain('<p');
  }, 60_000);

  // Every page with an article: whoever adds one adds it here.
  it.each([
    ['#/sump', 'Олива на треку'],
    ['#/cylinder', 'Усередині циліндра'],
    ['#/gearboxes/manual-rwd', 'BMW M3'],
    ['#/gearboxes/automatic', 'Supra'],
    ['#/gearboxes/cvt', 'авто'],
    ['#/gearboxes/dct', 'двома зчепленнями'],
    ['#/gearboxes/power-split', 'Prius'],
    ['#/gearboxes/sequential', 'Honda'],
    ['#/gearboxes/differential', 'BMW'],
    ['#/drivetrains', 'Porsche'],
    ['#/drivetrains/mr', 'Porsche'],
    ['#/drivetrains/part-time', ''],
    ['#/tyres', 'км/год'],
    ['#/tyres/street', 'колесо'],
    ['#/tyres/attack', 'дорога'],
    ['#/brakes', ''],
    ['#/brakes/drum', ''],
    ['#/brakes/stop', 'км/год'],
  ])('%s says its name and its article', async (hash, words) => {
    const route = parseRoute(hash);
    const text = (await SECTIONS.find((s) => s.id === route.section)!.text!(route))!;
    expect(`${text.title} ${text.sub ?? ''}`).toContain(words);
    expect(`${text.title}${text.sub}${text.panel!.html}`).not.toMatch(/\[object|NaN|undefined</);
    expect(text.panel!.html.replace(/<[^>]+>/g, '').length).toBeGreaterThan(600);
  }, 60_000);

  it('is the beginning of a layout’s article, which its page goes on from', async () => {
    const { articleOpening } = await import('../src/ui/drivetrains/layout/article-opening.ts');
    const { layoutArticleHtml } = await import('../src/ui/drivetrains/layout/article.ts');
    const { LAYOUT_ROWS } = await import('../src/ui/drivetrains/pages.ts');
    const { layoutRecords } = await import('../src/data/electric-records.ts');
    const { stockOf } = await import('../src/drive-layout/flow-rig.ts');
    const records = layoutRecords('porsche-718-cayman-gt4');
    const article = await LAYOUT_ROWS.mr.article();
    const whole = layoutArticleHtml({ article, records, stock: stockOf(records as Parameters<typeof stockOf>[0], Metres(0.5)), links: [], compareHref: null });
    expect(whole.startsWith(articleOpening(article, records.car))).toBe(true);
  }, 60_000);
});

describe('the share of a page that has come', () => {
  const sizes = { files: { 'three-abc.js': 70, 'section-abc.js': 25 }, paths: { engines: 100 } };
  const url = (file: string): string => `https://site.example/assets/${file}`;

  it('is counted by weight, against the whole path from the start', () => {
    const count = new LoadCount(sizes);
    expect(count.share('engines')).toBe(0);
    for (const file of ['three-abc.js', 'section-abc.js', 'tiny.js']) count.ask(url(file));
    count.come(url('three-abc.js'));
    expect(count.share('engines')).toBeCloseTo(0.7);
    // The stylesheet and the preload of one file are one file.
    count.ask(url('three-abc.js'));
    count.come(url('three-abc.js'));
    expect(count.share('engines')).toBeCloseTo(0.7);
    count.come(url('tiny.js'));
    expect(count.share('engines')).toBeCloseTo(0.7 + SMALL_CHUNK_KB / 100);
  });

  it('never goes back when more is asked for, and never says that all is here', () => {
    const count = new LoadCount(sizes);
    count.ask(url('three-abc.js'));
    count.come(url('three-abc.js'));
    const before = count.share('engines')!;
    for (let i = 0; i < 40; i++) count.ask(url(`dictionary-${i}.js`));
    expect(count.share('engines')).toBe(before);
    for (let i = 0; i < 40; i++) count.come(url(`dictionary-${i}.js`));
    expect(count.share('engines')).toBe(0.99);
  });

  it('is nothing where nobody can tell: the dev server has no sizes', () => {
    expect(new LoadCount({ files: {}, paths: {} }).share('engines')).toBeNull();
  });

  it('is weighed for every section, by modules that exist', () => {
    expect(Object.keys(FIRST_PAGES).sort()).toEqual(['home', ...SECTIONS.map((s) => s.id)].sort());
    for (const modules of Object.values(FIRST_PAGES)) for (const file of modules) expect(() => readFileSync(join(ROOT, file)), file).not.toThrow();
  });
});

describe('the wait for a free line', () => {
  afterEach(() => void vi.useRealTimers());

  it('ends when everything asked for has come, and not in the gap between a dictionary and its chunk', async () => {
    vi.useFakeTimers();
    const count = new LoadCount({ files: {}, paths: {} });
    let free = false;
    void count.quiet().then(() => (free = true));
    await vi.advanceTimersByTimeAsync(1000);
    expect(free).toBe(false);
    count.ask('a/dictionary.js');
    count.come('a/dictionary.js');
    await vi.advanceTimersByTimeAsync(5);
    count.ask('a/first-text.js');
    await vi.advanceTimersByTimeAsync(1000);
    expect(free).toBe(false);
    count.come('a/first-text.js');
    await vi.advanceTimersByTimeAsync(100);
    expect(free).toBe(true);
  });
});

describe('the frame’s way out', () => {
  const main = readFileSync(join(ROOT, 'src/main.ts'), 'utf8');

  it('is right behind the shell’s first picture, so that no two pages stand in the document', () => {
    expect(main).toMatch(/shell\.start\(first, catalogue, frame\.reading\);\nframe\.remove\(\);/);
  });

  it('leaves nothing the shell could find: it stands beside #app, not in it', () => {
    expect(readFileSync(join(ROOT, 'src/shell/boot-frame.ts'), 'utf8')).toContain('ownerDocument.body.append(el)');
  });
});
