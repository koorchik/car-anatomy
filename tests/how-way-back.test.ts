// The ways deeper into the site from a step of «How a car works» and back to it (stage H2 of
// docs/superpowers/plans/2026-12-23-how-a-car-works.md): the row «Other ways» of each card, the address ret=how-<step>
// on every page a visitor goes on to, and what the shell's way back says and where it leads.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENGINES } from '../src/data/engines.ts';
import { catalogueSummary } from '../src/home/home-cards.ts';
import { allLabel } from '../src/shell/catalogue-table.ts';
import { HOW_STEP_IDS, HOW_STEP_TITLES, howReturn, stepOfReturn } from '../src/shell/how-steps.ts';
import { backForms, backLabel, backToCar } from '../src/shell/menu-model.ts';
import { ShellNav, type NavElements } from '../src/shell/nav.ts';
import { SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { Router, type RouterWindow } from '../src/shell/router.ts';
import { formatRoute, parseRoute, QUERY_KEYS } from '../src/shell/routes.ts';
import { howCardHtml } from '../src/ui/how/page.ts';
import { addAll, addressOpen, allHref, allSection, fromStep, othersHtml, shownOthers } from '../src/ui/how/others.ts';
import { onward } from '../src/ui/how/onward.ts';
import { HOW_CAR, HOW_STEPS, howHref } from '../src/ui/how/steps.ts';
import { WHOLE_CARS } from '../src/ui/how/whole.ts';
import { carById } from '../src/data/cars.ts';
import { carMode } from '../src/ui/car/modes.ts';
import { menuItems } from '../src/shell/menu-model.ts';

/** A browser with a history: a link or push() adds an entry, back() leaves it. */
function browser(hash: string) {
  const entries = [hash];
  const win: RouterWindow = {
    location: {
      get hash() {
        return entries.at(-1)!;
      },
      set hash(next: string) {
        entries.push(next);
      },
      origin: 'https://example.org',
      pathname: '/',
      search: '',
      replace: (url) => void (entries[entries.length - 1] = url),
    },
    history: { replaceState: (_data, _unused, url) => void (entries[entries.length - 1] = url!) },
  };
  return { win, router: new Router(() => win), back: () => void entries.pop() };
}

/** The menu's pages of every section, and deeper ones. */
const PAGES = [...SECTIONS.flatMap((s) => s.pages!.map((p) => p.href)), '#/engines/i4/civic-type-r-k20c1', '#/gearboxes/manual-rwd?m=drive', '#/suspensions/macpherson?s=tyre', '#/car/bmw-m3-e30?focus=gearbox'];
const AWAY = PAGES.filter((hash) => parseRoute(hash).page !== 'how');
const hrefs = (html: string): string[] => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));

describe.each(HOW_STEP_IDS.map((id, at) => [id, at] as const))('from step %s', (id, at) => {
  const ret = howReturn(id);

  it('a link into every section keeps the way back, the car’s own pages included', () => {
    for (const hash of AWAY) {
      const { router, win } = browser(`#/engines/i4?ret=${ret}`);
      const link = router.link(hash);
      expect(parseRoute(link).query, hash).toEqual({ ...parseRoute(hash).query, ret });
      expect(router.link(link), hash).toBe(link);
      router.follow(hash);
      expect(win.location.hash).toBe(link);
      expect(backToCar(router.current), hash).toBe(howHref(id));
      expect(backLabel(router.current), hash).toBe(`← Крок ${at + 1}: ${HOW_STEP_TITLES[id]()}`);
      // From there on too: a page's own rewriting of its address, and the next page.
      router.replace({ query: { m: null } });
      expect(router.current.query.ret, hash).toBe(ret);
      for (const next of AWAY) expect(parseRoute(router.link(next)).query.ret, `${hash} then ${next}`).toBe(ret);
    }
  });

  it('there and back lands on the same step, and the context ends there', () => {
    for (const hash of hrefs(othersHtml(HOW_STEPS[at]!, 'All: 1'))) {
      const { router, win } = browser(howHref(id));
      // On the route itself the link says the way back; the shell follows it as it is written.
      expect(router.link(hash)).toBe(hash);
      router.follow(hash);
      router.follow('#/car/bmw-m3-e30');
      router.follow('#/gearboxes/manual-rwd');
      const back = backToCar(router.current)!;
      expect(router.link(back)).toBe(back);
      router.follow(back);
      expect(win.location.hash).toBe(howHref(id));
      expect(backToCar(router.current)).toBeNull();
    }
  });
});

describe('the way back', () => {
  it('leaves car= and ret=car as they were', () => {
    const { router } = browser('#/designer?car=civic-type-r-fk8&ret=car');
    expect(router.link('#/car/civic-type-r-fk8')).toBe('#/car/civic-type-r-fk8');
    expect(router.link('#/car/designer')).toBe('#/car/designer');
    expect(router.link('#/how')).toBe('#/how');
    expect(router.link('#/sump')).toBe('#/sump?car=civic-type-r-fk8&ret=car');
    expect(backToCar(parseRoute('#/car/designer?ret=car'))).toBeNull();
    expect(backToCar(parseRoute('#/car/bmw-m3-e30?car=civic-type-r-fk8'))).toBeNull();
    expect(backToCar(router.current)).toBe('#/car/designer');
    expect(backLabel(router.current)).toBe('← До конструктора авто');
  });

  it('leads to the step rather than to the car seen on the way, whose page does not take the car along', () => {
    const { router } = browser('#/gearboxes/manual-rwd?car=bmw-m3-e30&ret=how-gears');
    expect(backToCar(router.current)).toBe('#/how/gears');
    expect(router.link('#/car/civic-type-r-fk8')).toBe('#/car/civic-type-r-fk8?ret=how-gears');
    router.follow('#/car/civic-type-r-fk8');
    expect(router.current.query).toEqual({ ret: 'how-gears' });
  });

  it('takes a builder’s own way back over the route’s', () => {
    const { router } = browser('#/car/designer?ret=how-whole');
    router.push({ section: 'engines', page: 'designer', path: ['from', 'i4'], query: { car: 'civic-type-r-fk8', ret: 'car' } });
    expect(backToCar(router.current)).toBe('#/car/designer');
  });

  it('is not made of a word nobody knows, and starts afresh on the home page and the route', () => {
    for (const ret of ['how-', 'how-gearbox', 'how', 'gears']) {
      expect(stepOfReturn(ret), ret).toBeNull();
      expect(backToCar(parseRoute(`#/engines/i4?ret=${ret}`)), ret).toBeNull();
      expect(browser(`#/engines/i4?ret=${ret}`).router.link('#/car/bmw-m3-e30'), ret).toBe('#/car/bmw-m3-e30');
    }
    const { router } = browser('#/engines/i4?ret=how-gears');
    for (const hash of ['#/', '#/how', '#/how/fuel']) expect(router.link(hash)).toBe(hash);
    expect(backToCar(parseRoute('#/how/gears?ret=how-fuel'))).toBeNull();
    expect(backToCar(parseRoute('#/?ret=how-fuel'))).toBeNull();
  });

  it('ends in the menu, whose links keep the car and the builder', () => {
    const inMenu = (hash: string) => {
      const { router } = browser(hash);
      const items = menuItems(SECTIONS, router.current, (h) => router.link(h, 'menu'));
      // Followed as they are written: the shell adds nothing the menu left out.
      const links = items.flatMap((item) => [item.href!, ...item.tabs.map((tab) => tab.href)]);
      for (const link of links) expect(router.link(link, 'menu'), `${hash}: ${link}`).toBe(link);
      return { router, links };
    };
    for (const here of ['#/engines/i4?ret=how-gears', '#/car/bmw-m3-e30?m=drive&ret=how-whole']) {
      const { router, links } = inMenu(here);
      for (const link of links) expect(link, here).not.toContain('ret=');
      router.follow('#/gearboxes/manual-rwd', 'menu');
      expect(backToCar(router.current)).toBeNull();
    }
    const both = inMenu('#/gearboxes/manual-rwd?car=bmw-m3-e30&ret=how-gears').links.filter((link) => parseRoute(link).section !== 'car');
    for (const link of both) expect(parseRoute(link).query).toEqual({ car: 'bmw-m3-e30' });
    const builder = inMenu('#/designer?car=civic-type-r-fk8&ret=car').links.filter((link) => parseRoute(link).section !== 'car');
    for (const link of builder) expect(parseRoute(link).query).toMatchObject({ car: 'civic-type-r-fk8', ret: 'car' });
  });

  it('says less where the tabs need its room, and still which step', () => {
    expect(backForms(parseRoute('#/car/bmw-m3-e30?ret=how-whole'))).toEqual(['← Крок 10: Одне авто з багатьох', '← Крок 10', '← 10']);
    expect(backForms(parseRoute('#/engines/i4?car=bmw-m3-e30&ret=car'))).toEqual(['← До конструктора авто', '← Авто', '←']);
  });

  it('is in the table of query keys for every section', () => {
    const key = QUERY_KEYS.find((k) => k.key === 'ret')!;
    for (const { id } of SECTIONS) {
      expect(key.sections).toContain(id);
      for (const step of HOW_STEP_IDS) expect(key.values![id], id).toContain(howReturn(step));
    }
    expect(key.values!.car).not.toContain('car');
  });
});

describe('«Other ways» on the cards', () => {
  const all = HOW_STEPS.flatMap((step) => step.others.flatMap((other) => [other, ...(other.until ? [other.until] : [])].map((o) => [step.id, o.href, o.label()] as const)));

  it.each(all)('%s: %s leads to a page that exists, or to one the registry does not have yet', async (_id, href, label) => {
    expect(label.length).toBeGreaterThan(3);
    const route = parseRoute(href);
    const entry = SECTIONS.find((s) => s.id === route.section);
    if (!addressOpen(href)) {
      expect(entry?.pages?.some((p) => parseRoute(p.href).page === route.page) ?? false).toBe(false);
      return;
    }
    expect(formatRoute(route)).toBe(href);
    if (route.page === 'catalogue' && route.path.length) {
      const catalogue = await entry!.catalogue();
      expect(catalogue.items().map((i) => i.id)).toContain(route.path[0]);
      if (route.section === 'engines') expect(ENGINES.map((e) => e.id)).toContain(route.path[0]);
    }
    if (route.query.s) expect(QUERY_KEYS.find((k) => k.key === 's')!.values![route.section as 'suspensions']).toContain(route.query.s);
  });

  it('are two or three of the plan’s for each part; the last step waits for its doors', () => {
    const count = Object.fromEntries(HOW_STEPS.map((s) => [s.id, s.others.length]));
    expect(count).toEqual({ fuel: 2, piston: 2, crank: 3, clutch: 2, gears: 3, differential: 2, tyre: 2, spring: 3, brakes: 1, whole: 0 });
    for (const step of HOW_STEPS) if (step.id !== 'whole') expect(shownOthers(step).length, step.id).toBeGreaterThan(0);
  });

  it('take the brakes’ and the cylinder’s pages as soon as they are open, in place of what stood in', () => {
    const step = (id: string) => HOW_STEPS.find((s) => s.id === id)!;
    const shown = (id: string, open: (hash: string) => boolean) => shownOthers(step(id), open).map((o) => o.href);
    const without = (hash: string): boolean => hash !== '#/brakes' && hash !== '#/cylinder';
    expect(shown('fuel', without)).toEqual(['#/engines/i4d']);
    expect(shown('fuel', () => true)).toEqual(['#/engines/i4d', '#/cylinder']);
    expect(shown('brakes', without)).toEqual(['#/suspensions/macpherson?s=pitch']);
    expect(shown('brakes', () => true)).toEqual(['#/brakes']);
    expect(shown('brakes', () => false)).toEqual([]);
    // The link to the whole catalogue goes over to the brakes' with the chip.
    expect(allSection(step('brakes'), without)).toBe('suspensions');
    expect(allSection(step('brakes'), () => true)).toBe(parseRoute('#/brakes').section);
  });

  it('go by the registry: a page it does not list, or a catalogue’s item not open yet, has no chip', () => {
    const gearboxes = SECTIONS.find((s) => s.id === 'gearboxes')!;
    const other = (change: Partial<SectionEntry>): SectionEntry[] => [{ ...gearboxes, ...change }];
    expect(addressOpen('#/gearboxes/dct', other({}))).toBe(true);
    expect(addressOpen('#/gearboxes/dct', other({ openPages: ['cvt'] }))).toBe(false);
    expect(addressOpen('#/gearboxes/designer', other({ pages: gearboxes.pages!.slice(0, 1) }))).toBe(false);
    expect(addressOpen('#/gearboxes/dct', other({ pages: [] }))).toBe(false);
    expect(addressOpen('#/gearboxes/dct', [])).toBe(false);
    expect(addressOpen('#/no-such-page')).toBe(false);
  });

  it('end with the catalogue of the section their chips lead to', () => {
    expect(Object.fromEntries(HOW_STEPS.map((s) => [s.id, allSection(s)]))).toEqual({
      fuel: 'engines',
      piston: 'engines',
      crank: 'engines',
      clutch: 'gearboxes',
      gears: 'gearboxes',
      differential: 'drivetrains',
      tyre: 'drivetrains',
      spring: 'suspensions',
      // The suspensions' until the brakes have a section of their own.
      brakes: SECTIONS.some((s) => (s.id as string) === 'brakes' && s.pages?.length) ? 'brakes' : 'suspensions',
      whole: 'car',
    });
  });

  it('end with the section’s whole catalogue, counted as on the home page, once it has come', async () => {
    for (const [at, step] of HOW_STEPS.entries()) {
      // The last step has the doors to every catalogue instead (how-whole.test.ts).
      if (step.id === 'whole') {
        expect(howCardHtml(at, 'x')).not.toContain('how-all');
        continue;
      }
      const entry = SECTIONS.find((s) => s.id === allSection(step))!;
      const catalogue = await entry.catalogue();
      const label = allLabel(catalogue.words, catalogue.count());
      expect(label).toBe(catalogueSummary(entry, catalogue).all);
      const before = howCardHtml(at);
      expect(before).not.toContain('how-all');
      const html = howCardHtml(at, label);
      expect(html).toContain(`data-table>${label}</a>`);
      const row = hrefs(html.slice(0, html.indexOf('demo-card-foot')));
      expect(row.at(-1)).toBe(allHref(allSection(step), step.id));
      expect(row.at(-1)).toBe(fromStep(entry.pages![0]!.href, step.id));
      for (const href of hrefs(html)) expect(parseRoute(href).query.ret).toBe(howReturn(step.id));
      // The row stands between what the step brings to try and the buttons.
      expect(html.indexOf('how-others')).toBeGreaterThan(html.indexOf('demo-card-extra'));
      expect(html.indexOf('how-others')).toBeLessThan(html.indexOf('demo-card-foot'));
    }
  });
});

describe('the ways on from the last step', () => {
  it('are the car to drive, the builder and the engine to start, the first the main one, each with the way back', () => {
    expect(onward().map((o) => o.label)).toEqual(['Проїхатися цим авто', 'Зібрати своє авто', 'Завести двигун']);
    const [drive, build, engine] = onward().map((o) => parseRoute(o.href));
    expect(drive).toMatchObject({ section: 'car', path: [HOW_CAR] });
    expect(carMode(drive!)).toBe('drive');
    expect(build).toMatchObject({ section: 'car', page: 'designer' });
    expect(engine!.path.join('/')).toBe(carById(HOW_CAR)!.engine);
    for (const { href } of onward()) {
      expect(addressOpen(href), href).toBe(true);
      expect(backToCar(parseRoute(href)), href).toBe(howHref('whole'));
    }
    // Each car the last step can put on the stage has all three, of its own.
    for (const { id } of WHOLE_CARS) {
      for (const { href } of onward(id)) expect(addressOpen(href), href).toBe(true);
      expect(howCardHtml(9, undefined, id)).toContain(`#/car/${id}?m=drive`);
    }
    const foot = (at: number): string => howCardHtml(at).split('<footer class="demo-card-foot')[1]!;
    expect(foot(9)).toMatch(/btn primary" href="[^"]*m=drive/);
    expect(foot(9).match(/ primary"/g)).toHaveLength(1);
    for (let at = 0; at < 9; at++) expect(foot(at)).not.toContain('<a');
  });
});

describe('the words a section gives the shell', () => {
  afterEach(() => vi.unstubAllGlobals());

  // The brakes left their «About the brakes» over the engine's panel: the navigation goes to the coming section before
  // the one shown leaves, which then took the new name for its own and brought it back with it.
  it('name the panel of their own section only, whichever the address has gone on to', async () => {
    vi.stubGlobal('document', { activeElement: null });
    const el = (): unknown => ({ hidden: false, innerHTML: '', textContent: '', addEventListener: () => undefined, querySelector: el, ownerDocument: { addEventListener: () => undefined } });
    const nav = new ShellNav({ topButton: el(), title: el(), tableHead: el(), table: { show: () => undefined } } as unknown as NavElements, browser('#/how/gears').router);
    const [engines, gearboxes] = ['engines', 'gearboxes'].map((id) => SECTIONS.find((s) => s.id === id)!) as [(typeof SECTIONS)[number], (typeof SECTIONS)[number]];
    nav.update(engines, parseRoute('#/engines/i4'));
    await vi.waitFor(() => expect(nav.wordsOf('engines')).not.toBeNull());
    nav.update(gearboxes, parseRoute('#/gearboxes/manual-rwd'));
    await vi.waitFor(() => expect(nav.wordsOf('gearboxes')).not.toBeNull());
    expect(nav.wordsOf('engines')).toBeNull();
  });
});

describe('the link «All …: N» and its table', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The shell's navigation on elements that only take what it writes; `shown` lists the tables it opens. */
  function shellNav() {
    vi.stubGlobal('document', { activeElement: null });
    const el = (): unknown => ({ hidden: false, innerHTML: '', textContent: '', addEventListener: () => undefined, querySelector: el, ownerDocument: { addEventListener: () => undefined } });
    const shown: string[] = [];
    const elements = { topButton: el(), title: el(), tableHead: el(), table: { show: (label: string) => void shown.push(label) } } as unknown as NavElements;
    const nav = new ShellNav(elements, browser('#/how/gears').router);
    const entry = SECTIONS.find((s) => s.id === 'gearboxes')!;
    return { shown, open: (hash: string) => nav.update(entry, parseRoute(hash)), nav };
  }
  const all = allHref('gearboxes', 'gears')!;
  /** Longer than the catalogue, already imported here, and its cards take. */
  const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 50));

  it('opens over the page the link leads to, once', async () => {
    const entry = SECTIONS.find((s) => s.id === 'gearboxes')!;
    const catalogue = await entry.catalogue();
    await catalogue.table();
    const { nav, open, shown } = shellNav();
    nav.tableOn(all);
    open(all);
    await vi.waitFor(() => expect(shown).toEqual([allLabel(catalogue.words, catalogue.count())]));
    open(all);
    await settle();
    expect(shown).toHaveLength(1);
  });

  it('stays closed when the visitor has gone on before it was ready, or gone elsewhere', async () => {
    await (await SECTIONS.find((s) => s.id === 'gearboxes')!.catalogue()).table();
    const { nav, open, shown } = shellNav();
    nav.tableOn(all);
    open(all);
    open('#/gearboxes/cvt');
    await settle();
    nav.tableOn(all);
    open('#/gearboxes/dct');
    await settle();
    // The catalogue is here now, so only the cards are waited for.
    nav.tableOn(all);
    open(all);
    open('#/gearboxes/cvt');
    await settle();
    expect(shown).toEqual([]);
  });

  it('gets its link at the end of a row that is already there, whose chips stay as they are', () => {
    const row = (childElementCount: number) => {
      const added: string[] = [];
      addAll({ childElementCount, insertAdjacentHTML: (_where: string, html: string) => void added.push(html) } as unknown as Element, HOW_STEPS[0]!, 'All: 1');
      return added.join('');
    };
    expect(row(3)).toMatch(/^<a class="how-all"/);
    // A row that had nothing to show gets its name with it.
    expect(row(0)).toMatch(/^<span class="how-others-name">/);
    expect(othersHtml(HOW_STEPS[0]!).replace('</nav>', `${row(3)}</nav>`)).toBe(othersHtml(HOW_STEPS[0]!, 'All: 1'));
  });
});
