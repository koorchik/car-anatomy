// The tables "All …" of the gearbox, suspension and car sections, as the engines have "All engines": each lists every
// page and variant its registry has, so a new one joins by itself, the count on the button is the table's own, and a
// click on a card's link opens the address that shows that very item. The shell draws every table the same way
// (src/shell/catalogue-table.ts) from the cards each section's catalogue gives.

import { describe, expect, it } from 'vitest';
import { engineHref } from '../src/data/design-engines.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS } from '../src/data/brake-links.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { CAR_LIST } from '../src/data/cars.ts';
import { GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { SUSPENSION_CAR_LINKS, SUSPENSION_PAGE_IDS } from '../src/data/suspension-links.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import type { CatalogueTableData } from '../src/shell/catalogue.ts';
import { catalogueBodyHtml } from '../src/shell/catalogue-table.ts';
import { pageHasCar, pageShown, SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';
import { TYRE_CATALOGUE } from '../src/ui/tyres/catalogue.ts';
import { BRAKE_CATALOGUE } from '../src/ui/brakes/catalogue.ts';
import { CAR_CATALOGUE } from '../src/ui/car/catalogue.ts';
import { OVERVIEW_CARS, overviewCarId } from '../src/ui/car/overview-cars.ts';
import { DRIVETRAIN_CATALOGUE } from '../src/ui/drivetrains/catalogue.ts';
import { gearboxCount, gearboxRows } from '../src/ui/gearboxes/all-gearboxes.ts';
import { GEARBOX_CATALOGUE } from '../src/ui/gearboxes/catalogue.ts';
import { GEARBOX_PAGES_SHOWN } from '../src/ui/gearboxes/load.ts';
import { suspensionCount } from '../src/ui/suspensions/all-table.ts';
import { SUSPENSION_CATALOGUE } from '../src/ui/suspensions/catalogue.ts';
import { choiceOf } from '../src/ui/suspensions/pages.ts';

/** Every link of a table's cards, in order. */
const links = (data: CatalogueTableData) => data.cards.flatMap((card) => card.links ?? []);
/** What the table marks as shown on an address: the links with aria-current. */
const marked = (html: string): string[] => [...html.matchAll(/<a class="cat-card-link active" href="([^"]*)" aria-current="page">/g)].map((m) => m[1]!);

describe('the table of all the gearboxes', async () => {
  const data = await GEARBOX_CATALOGUE.table();

  it('has a row for every page shown and every gearbox of it, and no other', () => {
    const paths = gearboxRows().map((r) => r.path);
    for (const id of GEARBOX_PAGES_SHOWN) expect(paths.some((p) => p === id || p.startsWith(`${id}/`)), id).toBe(true);
    for (const page of GEARBOX_PAGES.filter((p) => GEARBOX_PAGES_SHOWN.includes(p.id))) {
      for (const record of [page.base, ...page.variants]) expect(paths, record.id).toContain(record.id);
    }
    expect(new Set(paths).size).toBe(paths.length);
    expect(gearboxCount()).toBe(paths.length);
  });

  it('gives each page a card and opens from each row the gearbox page of that row', () => {
    // One card more than the pages: the way to the four-wheel drives, which have a section of their own.
    expect(data.cards.map((c) => c.id)).toEqual([...GEARBOX_PAGES_SHOWN, 'drivetrains']);
    const moved = data.cards.at(-1)!;
    expect(moved.links!.map((l) => l.href)).toEqual(['#/drivetrains/part-time', '#/drivetrains/full-time', '#/drivetrains/centre-lsd', '#/drivetrains/hang-on', '#/drivetrains/hang-on-rear', '#/drivetrains/vectoring', '#/drivetrains/centre-lsd/audi-q5-8r', '#/drivetrains/hang-on/audi-q5-fy', '#/drivetrains/hang-on-rear/porsche-macan-95b']);
    for (const link of moved.links!) expect(pageShown('drivetrains', parseRoute(link.href!).path[0]!), link.title).toBe(true);
    const all = links(data).slice(0, -moved.links!.length);
    expect(all).toHaveLength(gearboxCount());
    gearboxRows().forEach((row, i) => {
      const href = all[i]!.href!;
      expect(href).toBe(`#/gearboxes/${row.path}`);
      const route = parseRoute(href);
      expect(route.section).toBe('gearboxes');
      expect(route.page).toBe('catalogue');
      expect(route.path.join('/')).toBe(row.path);
      expect(pageShown('gearboxes', route.path[0]!), href).toBe(true);
    });
    expect(data.banner?.href).toBe('#/gearboxes/designer');
  });

  it('puts what stands after the gearbox into the last group, the differential without a gearbox’s numbers', () => {
    const after = data.cards.filter((c) => c.group !== undefined);
    expect(after.map((c) => [c.id, c.group])).toEqual([['differential', 'Після коробки'], ['drivetrains', 'Після коробки']]);
    expect(data.cards.slice(-after.length)).toEqual(after);
    expect(after[0]!.numbers).toBeUndefined();
    expect([...catalogueBodyHtml(data, null).matchAll(/<h3 class="cat-group">([^<]*)</g)].map((m) => m[1])).toEqual(['Після коробки']);
  });

  it('marks the gearbox shown, and a page’s first row for the page’s own address', () => {
    const at = (hash: string) => marked(catalogueBodyHtml(data, GEARBOX_CATALOGUE.locate(parseRoute(hash))));
    expect(at('#/gearboxes/dct/porsche-718-cayman-gt4')).toEqual(['#/gearboxes/dct/porsche-718-cayman-gt4']);
    expect(at('#/gearboxes/manual-transaxle')).toEqual([gearboxRows().find((r) => r.path.startsWith('manual-transaxle'))!].map((r) => `#/gearboxes/${r.path}`));
  });

  it('gives each row a type, and speeds and a spread where the box has fixed ratios', () => {
    for (const row of gearboxRows()) {
      expect(row.type, row.path).not.toBe('');
      if (row.speeds !== null) expect(row.spread, row.path).toBeGreaterThan(1.5);
    }
    const pdk = gearboxRows().find((r) => r.path === 'dct/porsche-718-cayman-gt4')!;
    expect(pdk.speeds).toBe(7);
    expect(pdk.cars.join()).toContain('718 Cayman GT4');
  });
});

describe('the table of all the suspensions', async () => {
  const data = await SUSPENSION_CATALOGUE.table();
  const hrefs = links(data).map((l) => l.href!);

  it('lists every page and every car of it, and the count on the button is theirs', () => {
    expect(data.cards.map((c) => c.href)).toEqual(SUSPENSION_PAGE_IDS.map((id) => `#/suspensions/${id}`));
    for (const id of SUSPENSION_PAGE_IDS) expect(hrefs, id).toContain(`#/suspensions/${id}`);
    for (const car of SUSPENSION_CAR_LINKS) expect(hrefs, `${car.page}/${car.car}`).toContain(`#/suspensions/${car.page}/${car.car}`);
    expect(suspensionCount()).toBe(SUSPENSION_PAGES.length + SUSPENSION_CAR_LINKS.length);
    expect(hrefs).toHaveLength(suspensionCount());
  });

  it('opens each car on its page with that car chosen', () => {
    for (const link of SUSPENSION_CAR_LINKS) {
      const route = parseRoute(`#/suspensions/${link.page}/${link.car}`);
      const choice = choiceOf(route.path);
      expect(choice.page.id).toBe(link.page);
      expect(choice.car?.link.car).toBe(link.car);
    }
  });

  it('shows the 718 Cayman GT4 and the ZAZ-1102 with their axles and years', () => {
    const line = (name: string) => links(data).find((l) => l.title === name);
    expect(line('Porsche 718 Cayman GT4 (982)')?.sub).toBe('Передня й задня підвіска · 2020–2024');
    expect(line('ЗАЗ-1102 «Таврія»')?.sub).toBe('Задня підвіска · 1987–1997');
  });
});

describe('the table of all the tyres', async () => {
  const data = await TYRE_CATALOGUE.table();

  it('has every type of tyre with its tread and its friction on three roads, and opens each on its page', () => {
    expect(data.cards.map((c) => c.id)).toEqual([...TYRE_IDS]);
    expect(TYRE_CATALOGUE.count()).toBe(TYRE_IDS.length);
    for (const card of data.cards) {
      expect(card.numbers).toHaveLength(3);
      expect(card.href).toBe(`#/tyres/${card.id}`);
      expect(TYRE_CATALOGUE.locate(parseRoute(card.href!))).toEqual({ item: card.id });
    }
    // Eleven treads, each its own.
    for (const card of data.cards) expect(card.glyph, card.id).toMatch(/^<svg .*<path class="ty-g-block"/);
    expect(new Set(data.cards.map((c) => c.glyph)).size).toBe(TYRE_IDS.length);
  });
});

describe('the table of all the brakes', async () => {
  const data = await BRAKE_CATALOGUE.table();

  it('has a card with a drawing and its car for every type, and opens each', () => {
    expect(data.cards.map((c) => c.id)).toEqual([...BRAKE_PAGE_IDS]);
    expect(BRAKE_CATALOGUE.count()).toBe(data.cards.length);
    expect(BRAKE_CATALOGUE.items().map((i) => i.id)).toEqual([...BRAKE_PAGE_IDS]);
    for (const card of data.cards) {
      expect(card.glyph, card.id).toContain('<svg');
      expect(card.sub).toContain(carBodyById(BRAKE_PAGE_CAR[card.id as keyof typeof BRAKE_PAGE_CAR])!.name);
      const route = parseRoute(card.href!);
      expect(pageShown('brakes', route.path[0]!), card.href!).toBe(true);
      expect(BRAKE_CATALOGUE.locate(route)).toEqual({ item: card.id });
    }
  });
});

describe('the table of all the cars', async () => {
  const data = await CAR_CATALOGUE.table();
  const cardOf = (id: string) => data.cards.find((card) => card.id === id)!;

  it('has a card for every car record, as many as the button says', () => {
    expect(data.cards).toHaveLength(CAR_LIST.length);
    expect(CAR_CATALOGUE.count()).toBe(CAR_LIST.length);
    for (const car of CAR_LIST) {
      expect(cardOf(car.id).title, car.id).toBe(car.name);
      expect(cardOf(car.id).sub, `${car.id}: years with a dash, as on the home page`).toMatch(/^\d{4}–(\d{4})?$/);
    }
    expect(new Set(data.cards.map((card) => card.id)).size).toBe(CAR_LIST.length);
  });

  it('opens a car of the overview whole, and leads any other one to its sections', () => {
    CAR_LIST.forEach((car) => {
      const card = cardOf(car.id);
      if (OVERVIEW_CARS.includes(car.id)) {
        expect(card.href).toBe(`#/car/${car.id}`);
        expect(overviewCarId(parseRoute(card.href!).path)).toBe(car.id);
      } else {
        expect(card.href, car.id).toBeNull();
        expect((card.links ?? []).map((l) => l.href), car.id).toContain(engineHref(car.engine));
      }
    });
    const html = catalogueBodyHtml(data, CAR_CATALOGUE.locate(parseRoute(`#/car/${OVERVIEW_CARS[0]}`)));
    expect([...html.matchAll(/class="cat-card current"><a class="cat-card-head" href="([^"]*)"/g)].map((m) => m[1])).toEqual([`#/car/${OVERVIEW_CARS[0]}`]);
  });

  it('puts the cars that open whole first, in the overview’s order and with the home page’s picture, and counts both groups', () => {
    const whole = data.cards.slice(0, OVERVIEW_CARS.length);
    const parts = data.cards.slice(OVERVIEW_CARS.length);
    expect(whole.map((card) => card.id)).toEqual([...OVERVIEW_CARS]);
    expect(new Set(whole.map((card) => card.group))).toEqual(new Set(['Відкриваються цілком']));
    expect(new Set(parts.map((card) => card.group))).toEqual(new Set(['Є окремі вузли']));
    for (const card of whole) expect(card.glyph, `${card.id}: its outline in CAR_BODY_SHAPE`).toContain('<svg class="art art-car"');
    for (const card of parts) expect(card.glyph, card.id).toBeUndefined();
    expect(data.intro).toContain(`Цілком можна відкрити ${whole.length} авто, ще для ${parts.length} є окремі вузли.`);
    expect([...catalogueBodyHtml(data, null).matchAll(/<h3 class="cat-group">([^<]*)</g)].map((m) => m[1])).toEqual(['Відкриваються цілком', 'Є окремі вузли']);
  });

  it('leads from the LuAZ-969M to its engine in the engine designer, said to be the model, to its gearbox and to its drivetrain', () => {
    const luaz = CAR_LIST.find((c) => c.id === 'luaz-969m')!;
    expect(cardOf(luaz.id).links).toEqual([
      { href: engineHref(luaz.engine), title: 'МеМЗ-969А, 40 к. с.', sub: 'Двигун, модель конструктора' },
      { href: '#/gearboxes/manual-transaxle/luaz-969m', title: 'LuAZ 4MT', sub: 'Коробка' },
      { href: '#/drivetrains/part-time', title: 'Повний привід', sub: 'Привід' },
    ]);
  });

  it('leads from the 718 Cayman GT4 to its engine, its oil and both its suspensions', () => {
    const hrefs = (cardOf('porsche-718-cayman-gt4').links ?? []).map((l) => l.href);
    expect(hrefs).toContain('#/engines/b6/porsche-718-gt4-4-0-pdk');
    expect(hrefs).toContain('#/sump/b6/porsche-718-gt4-4-0-pdk');
    // One page has both axles: each link opens its own.
    for (const axle of ['front', 'rear']) expect(hrefs).toContain(`#/suspensions/macpherson/porsche-718-cayman-gt4?axle=${axle}`);
    const gearbox = CAR_LIST.find((c) => c.id === 'porsche-718-cayman-gt4')!.gearbox;
    if (gearbox) expect(hrefs).toContain(`#/gearboxes/${gearbox}`);
  });

  it('leads from every car of an open layout’s page to that page, by the name of its drive', () => {
    const led = CAR_LIST.flatMap((car) => (cardOf(car.id).links ?? []).filter((l) => l.href?.startsWith('#/drivetrains/')).map((l) => ({ car: car.id, page: parseRoute(l.href!).path[0]!, title: l.title, drive: car.drive })));
    expect(led.length).toBeGreaterThanOrEqual(OVERVIEW_CARS.length);
    for (const id of OVERVIEW_CARS) expect(led.filter((l) => l.car === id), id).toHaveLength(1);
    for (const { car, page, title, drive } of led) {
      expect(pageShown('drivetrains', page) && pageHasCar('drivetrains', page, car), `${car} → ${page}`).toBe(true);
      expect(title).toBe({ fwd: 'Передній привід', rwd: 'Задній привід', awd: 'Повний привід' }[drive]);
    }
  });

  it('leads from the Focus RS to its gearbox, which its record leaves to its driveline', () => {
    const card = cardOf('ford-focus-rs-mk3');
    expect((card.links ?? []).map((l) => l.href)).toContain('#/gearboxes/manual-transaxle/ford-focus-rs-mk3');
  });
});

describe('the table of all the drivetrains', async () => {
  const data = await DRIVETRAIN_CATALOGUE.table();

  it('leads to the comparison and to the differential, which is a page of the gearboxes', () => {
    expect(data.more?.map((l) => l.href)).toEqual(['#/drivetrains', '#/gearboxes/differential']);
    const route = parseRoute(data.more![1]!.href);
    expect(pageShown('gearboxes', route.path[0]!)).toBe(true);
    expect(GEARBOX_CATALOGUE.items().find((i) => i.id === route.path[0])!.title()).toBe(data.more![1]!.title);
  });
});

describe('the table of every section with a designer', () => {
  it.each(SECTIONS.map((entry) => [entry.id, entry] as const))('%s: says that one can construct one’s own, and leads there', async (_id, entry) => {
    const designer = entry.pages?.find((page) => page.key === 'designer');
    const { banner } = await (await entry.catalogue()).table();
    expect(banner?.href).toBe(designer?.href);
    if (designer) expect(banner!.title && banner!.text).not.toBe('');
  });
});

describe('a card of any table whose item has no page of its own', () => {
  const card = { id: 'x', title: 'X', links: [{ href: '#/engines/i4', title: 'I4' }] };
  const html = (href: string | null, links: { href: string | null; title: string }[] = card.links): string => catalogueBodyHtml({ intro: '', cards: [{ ...card, href, links }] }, null);

  it('is drawn quieter, its name no link, and sends to the links under it', () => {
    expect(html(null)).toContain('<section class="cat-card cat-card-parts"><div class="cat-card-head">');
    expect(html(null)).toContain('Відкрий вузол нижче');
    expect(html('#/engines/i4')).not.toMatch(/cat-card-parts|Відкрий вузол нижче/);
  });

  it('sends nowhere when nothing under it leads anywhere', () => {
    expect(html(null, [{ href: null, title: 'I4' }])).not.toContain('Відкрий вузол нижче');
  });
});
