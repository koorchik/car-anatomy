// The tables "All …" of the gearbox, suspension and car sections, as the engines have "All engines": each lists every
// page and variant its registry has, so a new one joins by itself, the count on the button is the table's own, and a
// click on a row opens the address that shows that very item.

import { describe, expect, it } from 'vitest';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { CAR_LIST } from '../src/data/cars.ts';
import { GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { SUSPENSION_CAR_LINKS, SUSPENSION_PAGE_IDS } from '../src/data/suspension-links.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { pageHasCar, pageShown } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { allCarsHtml, carCount } from '../src/ui/car/all-cars.ts';
import { OVERVIEW_CARS, overviewCarId } from '../src/ui/car/overview-cars.ts';
import { allGearboxesHtml, gearboxCount, gearboxRows } from '../src/ui/gearboxes/all-gearboxes.ts';
import { GEARBOX_PAGES_SHOWN } from '../src/ui/gearboxes/load.ts';
import { allTableHtml, suspensionCount } from '../src/ui/suspensions/all-table.ts';
import { choiceOf } from '../src/ui/suspensions/pages.ts';
import { pageIndex } from '../src/vehicle/links.ts';

/** Every `href` of a piece of markup, in order. */
const hrefs = (html: string): string[] => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
/** The rows of a table: each `<tr>` of its body. */
const rows = (html: string): string[] => html.split('<tbody>')[1]!.split('</tbody>')[0]!.split('<tr').slice(1);
/** What a click on a row opens: its first link, the one that covers the row. */
const rowLink = (row: string): string | undefined => row.match(/class="cat-row-link" href="([^"]*)"/)?.[1];

describe('the table of all the gearboxes', () => {
  it('has a row for every page shown and every gearbox of it, and no other', () => {
    const paths = gearboxRows().map((r) => r.path);
    for (const id of GEARBOX_PAGES_SHOWN) expect(paths.some((p) => p === id || p.startsWith(`${id}/`)), id).toBe(true);
    for (const page of GEARBOX_PAGES.filter((p) => GEARBOX_PAGES_SHOWN.includes(p.id))) {
      for (const record of [page.base, ...page.variants]) expect(paths, record.id).toContain(record.id);
    }
    for (const awd of AWD_CARS) expect(paths).toContain(`awd/${awd.car}`);
    expect(new Set(paths).size).toBe(paths.length);
    expect(gearboxCount()).toBe(paths.length);
  });

  it('opens from each row the gearbox page of that row', () => {
    const html = allGearboxesHtml('');
    const table = rows(html);
    expect(table).toHaveLength(gearboxCount());
    gearboxRows().forEach((row, i) => {
      const href = rowLink(table[i]!)!;
      expect(href).toBe(`#/gearboxes/${row.path}`);
      const route = parseRoute(href);
      expect(route.section).toBe('gearboxes');
      expect(route.page).toBe('catalogue');
      expect(route.path.join('/')).toBe(row.path);
      expect(pageShown('gearboxes', route.path[0]!), href).toBe(true);
    });
    expect(hrefs(html)[0]).toBe('#/gearboxes/designer');
  });

  it('marks the gearbox shown, and a page’s first row for the page’s own address', () => {
    expect(rows(allGearboxesHtml('dct/porsche-718-cayman-gt4')).filter((r) => r.includes('class="current"')).map(rowLink)).toEqual(['#/gearboxes/dct/porsche-718-cayman-gt4']);
    expect(rows(allGearboxesHtml('awd')).filter((r) => r.includes('class="current"')).map(rowLink)).toEqual([`#/gearboxes/awd/${AWD_CARS[0]!.car}`]);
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

describe('the table of all the suspensions', () => {
  const html = allTableHtml(choiceOf([]));

  it('lists every page and every car of it, and the count on the button is theirs', () => {
    const links = hrefs(html);
    for (const id of SUSPENSION_PAGE_IDS) expect(links, id).toContain(`#/suspensions/${id}`);
    for (const car of SUSPENSION_CAR_LINKS) expect(links, `${car.page}/${car.car}`).toContain(`#/suspensions/${car.page}/${car.car}`);
    expect(suspensionCount()).toBe(SUSPENSION_PAGES.length + SUSPENSION_CAR_LINKS.length);
    expect(links.filter((l) => l.startsWith('#/suspensions/') && l !== '#/suspensions/designer')).toHaveLength(suspensionCount() + SUSPENSION_PAGES.length);
  });

  it('opens each car on its page with that car chosen', () => {
    for (const link of SUSPENSION_CAR_LINKS) {
      const route = parseRoute(`#/suspensions/${link.page}/${link.car}`);
      const choice = choiceOf(route.path);
      expect(choice.page.id).toBe(link.page);
      expect(choice.car?.link.car).toBe(link.car);
    }
  });

  it('shows the 718 Cayman GT4 and the ZAZ-1102 with their axle and years', () => {
    expect(html).toMatch(/Porsche 718 Cayman GT4 \(982\)<\/span><small>Задня підвіска · 2020–2023/);
    expect(html).toMatch(/ЗАЗ-1102 «Таврія»<\/span><small>Задня підвіска · 1987–1997/);
  });
});

describe('the table of all the cars', () => {
  const pages = pageIndex(
    {
      engines: () => true,
      sump: () => true,
      gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!),
      suspensions: (target) => pageShown('suspensions', target),
    },
    { suspensions: (target, carId) => pageHasCar('suspensions', target, carId) },
  );
  const html = allCarsHtml(OVERVIEW_CARS[0]!, pages);
  const table = rows(html);

  it('has a row for every car record, as many as the button says', () => {
    expect(table).toHaveLength(CAR_LIST.length);
    expect(carCount()).toBe(CAR_LIST.length);
    CAR_LIST.forEach((car, i) => expect(table[i], car.id).toContain(car.name));
  });

  it('opens a car of the overview whole, and leads any other one to its sections', () => {
    CAR_LIST.forEach((car, i) => {
      const href = rowLink(table[i]!);
      if (OVERVIEW_CARS.includes(car.id)) {
        expect(href).toBe(`#/car/${car.id}`);
        expect(overviewCarId(parseRoute(href!).path)).toBe(car.id);
      } else {
        expect(href, car.id).toBeUndefined();
        expect(table[i]).not.toContain(`#/car/${car.id}"`);
        expect(hrefs(table[i]!), car.id).toContain(`#/engines/${car.engine}`);
      }
    });
    expect(table.filter((r) => r.includes('class="current"')).map(rowLink)).toEqual([`#/car/${OVERVIEW_CARS[0]}`]);
  });

  it('leads from the 718 Cayman GT4 to its engine, its oil and both its suspensions', () => {
    const i = CAR_LIST.findIndex((c) => c.id === 'porsche-718-cayman-gt4');
    const links = hrefs(table[i]!);
    expect(links).toContain('#/engines/b6/porsche-718-gt4-4-0');
    expect(links).toContain('#/sump/b6/porsche-718-gt4-4-0');
    expect(links.filter((l) => l === '#/suspensions/macpherson/porsche-718-cayman-gt4')).toHaveLength(2);
    const gearbox = CAR_LIST[i]!.gearbox;
    if (gearbox) expect(links).toContain(`#/gearboxes/${gearbox}`);
  });
});
