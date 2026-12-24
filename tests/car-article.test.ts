// The overview's words about a car (stage C1d): the article's «Як ще буває» leads from each overview car to every other
// one with another layout, the «Не звірено» line names every unverified field in words instead of printing the
// record's path, a system card marks a figure the record could not verify as an estimate, and the oil card says where
// the pump draws from in the car's own sump.

import { describe, expect, it, vi } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { pageHasCar, pageShown } from '../src/shell/registry.ts';
import { pageIndex } from '../src/vehicle/links.ts';
import { carArticleHtml, sectionLinks } from '../src/ui/car/article.ts';
import { systemsOf } from '../src/engine/systems-spec.ts';
import { summaryLine } from '../src/ui/car/markup.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { linksIn } from './source-links-in.ts';
import type { CarId } from '../src/data/ids.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { systemCards } = await import('../src/ui/car/cards.ts');

const NO_PAGES = pageIndex({});

describe('the way to the drivetrains (stage V11a)', () => {
  const pages = pageIndex({ engines: () => true, sump: () => true, gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!), drivetrains: (target) => pageShown('drivetrains', target), suspensions: () => true });

  it.each(OVERVIEW_CARS)('%s: a link «Привід» leads to the page that has this car, right behind its gearbox', (id) => {
    const car = carById(id)!;
    const links = sectionLinks(car, pages);
    const at = links.findIndex((l) => l.includes('>Привід: '));
    const page = links[at]?.match(/href="#\/drivetrains\/([^"]+)"/)?.[1] ?? '';
    expect(pageHasCar('drivetrains', page, id), page).toBe(true);
    expect(links[at]).toContain({ fwd: 'передній', rwd: 'задній', awd: 'повний' }[car.drive]);
    // The WRX STI's gearbox has no page: its layout's page follows the engine and the oil.
    expect(links[at - 1]).toContain(car.gearbox && pages.has('gearboxes', car.gearbox) ? `#/gearboxes/${car.gearbox}` : '#/sump/');
  });

  it.each(OVERVIEW_CARS)('%s: every row of «Як ще буває» leads to that car and to the page of its layout', (id) => {
    const others = carArticleHtml(carById(id)!, pages).split('Як ще буває')[1]!;
    const rows = [...others.matchAll(/<li><a class="sibling" href="#\/car\/([^"]+)">[^<]*<\/a>: <a class="sibling" href="#\/drivetrains\/([^"]+)">([^<]*)<\/a>([^<]*)<\/li>/g)];
    expect(rows.length).toBeGreaterThan(0);
    // Links of one list that lead to different pages do not share their words.
    expect(new Set(rows.map(([, , page, words]) => `${page} ${words}`)).size).toBe(new Set(rows.map(([, , , words]) => words)).size);
    for (const [, car, page, words, rest] of rows) {
      expect(pageHasCar('drivetrains', page!, car!), `${car} → ${page}`).toBe(true);
      // The line reads as it does without the link.
      expect(`${words}${rest}`).toBe(summaryLine(carById(car!)!));
    }
  });
});

describe('the way to the brakes (stage B7c)', () => {
  const pages = pageIndex({ engines: () => true, brakes: (target) => pageShown('brakes', target) });

  it('is a link last in the list, on the cars a page of the brakes stands on alone', () => {
    const last = (id: CarId): string => sectionLinks(carById(id)!, pages).at(-1)!;
    expect(last('porsche-718-cayman-gt4')).toBe('<a class="sibling" href="#/brakes/fixed">Гальма: нерухома скоба</a>');
    expect(last('bmw-m3-e30')).toBe('<a class="sibling" href="#/brakes/floating">Гальма: плаваюча скоба</a>');
    for (const id of OVERVIEW_CARS) expect(sectionLinks(carById(id)!, pages).some((l) => l.includes('#/brakes/')), id).toBe(['porsche-718-cayman-gt4', 'bmw-m3-e30'].includes(id));
  });
});

describe('the article beside the overview', () => {
  it('has at least two layouts to compare: the brief puts a row of «Як ще буває» in every car’s article', () => {
    expect(new Set(OVERVIEW_CARS.map((id) => summaryLine(carById(id)!))).size).toBeGreaterThanOrEqual(2);
  });

  it.each(OVERVIEW_CARS)('%s: «Як ще буває» leads to every other overview car with another layout, and not to itself', (id) => {
    const car = carById(id)!;
    const html = carArticleHtml(car, NO_PAGES);
    const others = html.split('Як ще буває')[1] ?? '';
    expect(others, id).not.toBe('');
    for (const other of OVERVIEW_CARS.filter((o) => o !== id).map((o) => carById(o)!)) {
      const linked = others.includes(`href="#/car/${other.id}"`);
      expect(linked, `${id} → ${other.id}`).toBe(summaryLine(other) !== summaryLine(car));
    }
    expect(others.includes(`href="#/car/${id}"`)).toBe(false);
  });

  it.each(OVERVIEW_CARS)('%s: names every unverified field in words', (id) => {
    const car = carById(id)!;
    const verify = carArticleHtml(car, NO_PAGES).match(/<p class="verify">([^<]*)<\/p>/)?.[1] ?? '';
    expect(verify).not.toBe('');
    for (const path of car.unverified) expect(verify, path).not.toContain(path);
  });

  it.each(OVERVIEW_CARS)('%s: tells the sources apart when several come from one site', (id) => {
    const car = carById(id)!;
    const [strong, weak] = (carArticleHtml(car, NO_PAGES).split('Джерела: ')[1] ?? '').split('Преса, каталоги й енциклопедії: ');
    for (const [line, sources] of [[strong ?? '', car.sources], [weak ?? '', car.secondary]] as const) {
      const names = [...line.matchAll(/rel="noopener">([^<]*)<\/a>/g)].map((m) => m[1]);
      expect(names.length, id).toBe(linksIn(sources).length);
      expect(new Set(names).size, id).toBe(names.length);
    }
  });
});

describe('the suspension links of the article', () => {
  const pages = pageIndex({ suspensions: () => true });
  const texts = (id: CarId): string[] => sectionLinks(carById(id)!, pages).filter((l) => l.includes('#/suspensions/')).map((l) => l.replace(/<[^>]*>/g, ''));

  it('names both axles in one link where both lead to the page of their type, which has no axle of the car', () => {
    const none = pageIndex({ suspensions: () => true }, { suspensions: () => false });
    const links = sectionLinks(carById('porsche-718-cayman-gt4')!, none).filter((l) => l.includes('#/suspensions/'));
    expect(links).toEqual([expect.stringContaining('>Підвіска спереду й ззаду: ')]);
  });

  it.each(OVERVIEW_CARS)('%s: gives each axle its own link', (id) => {
    expect(texts(id)).toEqual([expect.stringMatching(/^Підвіска спереду: /), expect.stringMatching(/^Підвіска ззаду: /)]);
  });
});

describe('the body card', () => {
  it.each(OVERVIEW_CARS)('%s: marks the ground clearance as an estimate exactly when the record could not verify it', (id) => {
    const car = carById(id)!;
    const cards = systemCards(car, new CarAssembly(carInputs(id)));
    const row = cards.body.rows.find(([k]) => k === 'Дорожній просвіт')!;
    expect(row, id).toBeDefined();
    expect(row[1].includes('(оцінка)'), id).toBe(car.unverified.includes('dimensions.groundClearanceM'));
  });
});

describe('the final drive card of a plate differential', () => {
  const final = (id: CarId) => systemCards(carById(id)!, new CarAssembly(carInputs(id)))['final-drive'];

  it('shows both locking values Porsche publishes for the GT4 and calls only the preload unpublished', () => {
    const { rows, note } = final('porsche-718-cayman-gt4');
    expect(Object.fromEntries(rows)).toMatchObject({ 'Блокування під тягою': '30 %', 'Блокування під час гальмування двигуном': '37 %' });
    expect(note).toBe('Попереднє стиснення самоблока виробник не публікує.');
  });

  it('shows of the others only what their records could verify', () => {
    const e30 = final('bmw-m3-e30');
    expect(e30.rows.map(([k]) => k)).not.toContain('Блокування під час гальмування двигуном');
    expect(e30.note).toContain('Блокування під час гальмування двигуном');
    const carrera = final('porsche-911-carrera-t-992');
    expect(carrera.rows.map(([k]) => k).filter((k) => k.startsWith('Блокування'))).toEqual([]);
    expect(carrera.note).toContain('Коефіцієнт блокування');
  });
});

describe('the M3 E30 behind its propshaft (stage C8a)', () => {
  const car = carById('bmw-m3-e30')!;
  const assembly = new CarAssembly(carInputs(car.id));
  const cards = systemCards(car, assembly);

  it('names its halfshafts card for the propshaft too, with the shaft as drawn', () => {
    expect(cards.halfshafts.name).toBe('Кардан і піввісі');
    const length = cards.halfshafts.rows.find(([k]) => k.startsWith('Кардан'))!;
    expect(length[1]).toContain('(оцінка)');
    const angle = cards.halfshafts.rows.find(([k]) => k.startsWith('Кут'))!;
    expect(angle[1]).toContain(`${(assembly.axleModel!.layout.angles[0] * 180 / Math.PI).toFixed(1).replace('.', ',')}°`);
  });

  it('gives its final drive the catalogue’s teeth and locking value, and its gearbox no final drive of its own', () => {
    const rows = Object.fromEntries(cards['final-drive'].rows);
    expect(rows['Головна передача']).toBe('3,25');
    expect(rows['Зубці головної передачі']).toBe('39 : 12');
    expect(rows['Блокування під тягою']).toBe('25 %');
    expect(cards.gearbox.text).toContain('кардан');
  });

  it('says its split, centre of mass and inertias are a 325i’s, in the body card and the article', () => {
    expect(cards.body.note).toContain('BMW 325i (E30), 1986');
    expect(cards.body.rows.find(([k]) => k.startsWith('Моменти інерції'))![1]).toContain('(оцінка)');
    expect(carArticleHtml(car, NO_PAGES)).toContain('BMW 325i (E30), 1986');
    expect(cards['rear-suspension'].kind).toBe('косі важелі');
  });
});

describe('the oil card', () => {
  // A dry sump's pressure pump draws from a tank or a deaeration chamber, not through a pickup in the pan under the crank.
  it.each(OVERVIEW_CARS)('%s: says where the pump takes the oil from for its own sump', (id) => {
    const car = carById(id)!;
    const assembly = new CarAssembly(carInputs(id));
    const text = systemCards(car, assembly).oil.text;
    const sump = systemsOf(assembly.engine.spec).sump;
    if (sump === 'wet' || sump === 'baffled') expect(text, id).toContain('забірник');
    else expect(text, id).toContain('насос тиску');
  });
});

describe('the final drive’s card of a plate limited-slip', () => {
  const card = (id: CarId) => systemCards(carById(id)!, new CarAssembly(carInputs(id)))['final-drive'];

  it('gives both lockings of the GT4, as its drive’s page does, and calls only the preload unpublished', () => {
    const { rows, note } = card('porsche-718-cayman-gt4');
    expect(rows).toContainEqual(['Блокування під тягою', '30 %']);
    expect(rows).toContainEqual(['Блокування під час гальмування двигуном', '37 %']);
    expect(note).toBe('Попереднє стиснення самоблока виробник не публікує.');
  });

  it('leaves the overrun locking out where the record could not verify it: the M3 E30', () => {
    const { rows, note } = card('bmw-m3-e30');
    expect(rows.map(([k]) => k)).not.toContain('Блокування під час гальмування двигуном');
    expect(note).toContain('під час гальмування двигуном');
  });
});

describe('the WRX STI with its four-wheel drive (stage C8b)', () => {
  const car = carById('subaru-wrx-sti-va')!;
  const assembly = new CarAssembly(carInputs(car.id));
  const cards = systemCards(car, assembly);

  it('tells its three differentials and the centre split in the final drive’s card', () => {
    const final = cards['final-drive'];
    expect(final.kind).toBe('три диференціали');
    const rows = Object.fromEntries(final.rows);
    expect(rows['Розподіл моменту між осями']).toBe('41 : 59');
    expect(rows['Головна передача']).toBe('3,90 спереду, 1,103 × 3,545 ззаду');
    expect(rows['Передній диференціал']).toBe('гвинтовий самоблок');
    expect(rows['Міжосьовий диференціал']).toBe('планетарний, з блокуванням');
    expect(rows['Задній диференціал']).toBe('самоблок Torsen');
    expect(final.text).toContain('41 %');
    expect(final.note).not.toBeNull();
  });

  it('names its propshaft with the halfshafts, gives both axles’ shafts, and its gearbox the front final drive', () => {
    expect(cards.halfshafts.name).toBe('Кардан і піввісі');
    const keys = cards.halfshafts.rows.map(([k]) => k);
    expect(keys.some((k) => k.startsWith('Кардан'))).toBe(true);
    expect(keys.some((k) => k.startsWith('Передні'))).toBe(true);
    expect(keys.some((k) => k.startsWith('Задні'))).toBe(true);
    for (const [, v] of cards.halfshafts.rows) expect(v).toContain('(оцінка)');
    expect(cards.gearbox.text).toContain('міжосьовий');
    expect(cards.gearbox.kind).toBe('механічна, 6-ступенева');
    expect(cards['rear-suspension'].kind).toBe('подвійні поперечні важелі');
    expect(cards.air.text).toContain('повітрозабірником');
  });

  it('leads from the article to the page of its layout, after the engine and the oil', () => {
    const pages = pageIndex({ engines: () => true, sump: () => true, gearboxes: () => false, drivetrains: () => true, suspensions: () => true });
    const links = sectionLinks(car, pages);
    const awd = links.findIndex((l) => l.includes('#/drivetrains/centre-lsd'));
    expect(awd).toBeGreaterThan(0);
    expect(links.slice(0, awd).every((l) => l.includes('#/engines/') || l.includes('#/sump/'))).toBe(true);
  });
});
